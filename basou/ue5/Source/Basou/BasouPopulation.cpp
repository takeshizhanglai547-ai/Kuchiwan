#include "BasouPopulation.h"
#include "Basou.h"
#include "BasouData.h"
#include "BasouGameMode.h"
#include "BasouNpc.h"
#include "BasouPlayer.h"
#include "BasouSky.h"
#include "BasouTypes.h"
#include "BasouVehicle.h"
#include "Components/SceneComponent.h"
#include "Engine/World.h"

ABasouPopulation::ABasouPopulation()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void ABasouPopulation::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(82);
	const UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	for (const FBasouJson& P : D->World.Arr(TEXT("parking")))
	{
		FParkingSpot S;
		double H = 0.0;
		if (!D->ResolvePlace(P, S.Pos, H)) { continue; }
		S.Yaw = BasouMath::HeadingToYaw(P.Num(TEXT("heading")));
		for (const FBasouJson& T : P.Arr(TEXT("types"))) { S.Types.Add(FName(*T.AsStr())); }
		if (S.Types.Num() > 0) { Parking.Add(S); }
	}
}

double ABasouPopulation::Curve(const TCHAR* Group, const TCHAR* Key, float Hour, double Default) const
{
	const UBasouData* D = UBasouData::Get(this);
	const TArray<FBasouJson> C = D ? D->Npcs.Get(Group).Arr(Key) : TArray<FBasouJson>();
	if (C.Num() == 0) { return Default; }
	double Out = 0.0;
	for (const FBasouJson& E : C)
	{
		const TArray<FBasouJson> P = E.AsArray();
		if (P.Num() >= 2 && Hour >= P[0].AsNum()) { Out = P[1].AsNum(); }
	}
	return Out;
}

ABasouNpc* ABasouPopulation::FindOrSpawnVillager(FName VillagerId, const FVector& At, double Yaw)
{
	if (const TObjectPtr<ABasouNpc>* Found = Villagers.Find(VillagerId))
	{
		if (IsValid(*Found)) { return *Found; }
	}
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	if (!G || !D) { return nullptr; }
	FBasouJson Def;
	if (VillagerId == TEXT("kiyo")) { Def = D->Npcs.Get(TEXT("kiyo")); }
	else
	{
		for (const FBasouJson& V : D->Npcs.Arr(TEXT("villagers"))) { if (FName(*V.Str(TEXT("id"))) == VillagerId) { Def = V; break; } }
	}
	if (!Def.IsObject()) { return nullptr; }
	ABasouNpc* N = G->SpawnNpc(FName(*Def.Str(TEXT("archetype"), TEXT("jiji"))), At, Yaw, Def.Str(TEXT("name")));
	if (N)
	{
		N->SetupVillager(Def);
		N->bPersistent = true;
		Villagers.Add(VillagerId, N);
	}
	return N;
}

void ABasouPopulation::UpdateVillagers()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !D || !G->GetSky()) { return; }
	const FVector Me = U->BodyLocation();
	const float Hour = G->GetSky()->GetHour();
	for (const FBasouJson& V : D->Npcs.Arr(TEXT("villagers")))
	{
		const FName Id(*V.Str(TEXT("id")));
		ABasouNpc* N = nullptr;
		if (const TObjectPtr<ABasouNpc>* Found = Villagers.Find(Id)) { N = Found->Get(); }
		// いま居るはずの場所
		FVector P = FVector::ZeroVector;
		double H = 0.0;
		bool bHave = D->ResolvePlace(V.Get(TEXT("home")), P, H);
		bool bIndoorNow = false;
		for (const FBasouJson& E : V.Arr(TEXT("routine")))
		{
			const TArray<FBasouJson> A = E.AsArray();
			if (A.Num() >= 3 && Hour >= A[0].AsNum())
			{
				bHave = D->ResolvePlace(A[2], P, H) || bHave;
				bIndoorNow = A[1].AsStr() == TEXT("indoor") || A[1].AsStr() == TEXT("sleep");
			}
		}
		if (!bHave) { continue; }
		const double Dist = FVector::Dist2D(Me, IsValid(N) ? N->GetActorLocation() : P);
		if (IsValid(N))
		{
			if (Dist > 19000.0 && !N->bMissionActor && !N->IsDown() && !N->GetVehicle()) { N->Destroy(); Villagers.Remove(Id); }
		}
		else if (Dist < 14000.0 && Dist > 2500.0 && !bIndoorNow && Villagers.Num() < 18)
		{
			FindOrSpawnVillager(Id, P, BasouMath::HeadingToYaw(H));
		}
	}
}

void ABasouPopulation::UpdateAmbient()
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !D || !G->GetSky()) { return; }
	const FVector Me = U->BodyLocation();
	for (int32 I = Ambient.Num() - 1; I >= 0; --I)
	{
		ABasouNpc* N = Ambient[I];
		if (!IsValid(N)) { Ambient.RemoveAt(I); continue; }
		if (!N->bMissionActor && FVector::Dist2D(N->GetActorLocation(), Me) > 13000.0) { N->Destroy(); Ambient.RemoveAt(I); }
	}
	const FBasouJson A = D->Npcs.Get(TEXT("ambient"));
	const int32 Want = FMath::Min(static_cast<int32>(A.Num(TEXT("max"), 12.0)), FMath::RoundToInt(static_cast<float>(Curve(TEXT("ambient"), TEXT("base"), G->GetSky()->GetHour(), 8.0))));
	if (Ambient.Num() >= Want) { return; }
	FVector P;
	if (!D->FindSpawnNear(Me, 4000.0, 9500.0, Rng, P)) { return; }
	static const TCHAR* Fallback[] = { TEXT("jiji"), TEXT("baba"), TEXT("oyaji"), TEXT("okami"), TEXT("wakamono"), TEXT("musume") };
	const TArray<FBasouJson> Types = A.Arr(TEXT("archetypes"));
	const FString Arch = Types.Num() > 0 ? Types[Rng.RandRange(0, Types.Num() - 1)].AsStr() : FString(Fallback[Rng.RandRange(0, 5)]);
	FString Name;
	const FBasouJson Names = D->Npcs.Get(TEXT("names"));
	const TArray<FBasouJson> Sei = Names.Arr(TEXT("sei"));
	if (Sei.Num() > 0) { Name = Sei[Rng.RandRange(0, Sei.Num() - 1)].AsStr() + TEXT("さん"); }
	if (ABasouNpc* N = G->SpawnNpc(FName(*Arch), P, Rng.FRandRange(0.f, 360.f), Name))
	{
		N->SetMode(EBasouNpcMode::Wander);
		Ambient.Add(N);
	}
}

void ABasouPopulation::UpdateTraffic()
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !D || !G->GetSky() || D->Roads.IsEmpty()) { return; }
	const FVector Me = U->BodyLocation();
	for (int32 I = Traffic.Num() - 1; I >= 0; --I)
	{
		ABasouVehicle* V = Traffic[I];
		if (!IsValid(V)) { Traffic.RemoveAt(I); continue; }
		const double Dist = FVector::Dist2D(V->GetActorLocation(), Me);
		if (V->bUsedByPlayer || V->bPersistent) { Traffic.RemoveAt(I); continue; }
		if (Dist > 21000.0 || (V->StuckSeconds() > 14.f && Dist > 4000.0))
		{
			for (int32 S = 0; S < V->SeatCount(); ++S) { if (ABasouCharacter* C = V->GetOccupant(S)) { C->Destroy(); } }
			V->Destroy();
			Traffic.RemoveAt(I);
		}
	}
	const FBasouJson T = D->Npcs.Get(TEXT("traffic"));
	const double Max = T.Num(TEXT("max"), 9.0);
	double Density = Curve(TEXT("traffic"), TEXT("density"), G->GetSky()->GetHour(), 6.0);
	const int32 Want = FMath::RoundToInt(static_cast<float>(FMath::Min(Max, Density)));
	if (Traffic.Num() >= Want) { return; }
	FVector P;
	if (!D->FindSpawnNear(Me, 9000.0, 17000.0, Rng, P)) { return; }
	const FBasouRoadPoint R = D->Roads.Nearest(P);
	if (R.Edge < 0 || R.Width < 380.0) { return; }
	const bool bForward = Rng.FRand() < 0.5f;
	const FVector Dir = bForward ? R.Dir : -R.Dir;
	const FVector Left(Dir.Y, -Dir.X, 0.0);
	const FVector At = D->SnapToGround(R.Pos + Left * (R.Width >= 450.0 ? R.Width * 0.24 : 25.0));
	for (const ABasouVehicle* V : G->GetVehicles()) { if (IsValid(V) && FVector::Dist2D(V->GetActorLocation(), At) < 1200.0) { return; } }

	// 車種は重みつきの抽選
	const FBasouJson Mix = T.Get(TEXT("mix"));
	FName Type = TEXT("keitora");
	double Sum = 0.0;
	const TArray<FString> Keys = Mix.Keys();
	for (const FString& K : Keys) { Sum += Mix.Num(*K); }
	double Pick = Rng.FRand() * Sum;
	for (const FString& K : Keys) { Pick -= Mix.Num(*K); if (Pick <= 0.0) { Type = FName(*K); break; } }

	ABasouVehicle* V = G->SpawnVehicle(Type, At, BasouMath::YawOf(Dir));
	if (!V) { return; }
	static const TCHAR* Drivers[] = { TEXT("oyaji"), TEXT("okami"), TEXT("jiji"), TEXT("wakamono") };
	if (ABasouNpc* N = G->SpawnNpc(Drivers[Rng.RandRange(0, 3)], At + FVector(0.0, 0.0, 200.0), 0.0, TEXT("運転手")))
	{
		N->SetMode(EBasouNpcMode::Wander);
		V->Enter(N, 0);
		const FBasouJson Sp = T.Get(TEXT("speed"));
		const FString Road = D->Roads.Edges[R.Edge].RoadId.ToString();
		double Ms = Sp.Num(*Road, Sp.Num(TEXT("default"), 7.0));
		if (Type == TEXT("bicycle")) { Ms = 4.0; }
		V->DriveTraffic(static_cast<float>(Ms));
	}
	Traffic.Add(V);
}

void ABasouPopulation::UpdateParking()
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U) { return; }
	const FVector Me = U->BodyLocation();
	int32 Budget = 2;
	for (FParkingSpot& S : Parking)
	{
		const double Dist = FVector::Dist2D(S.Pos, Me);
		ABasouVehicle* V = S.Vehicle.Get();
		if (V && V->bUsedByPlayer) { S.Vehicle = nullptr; S.bTaken = true; continue; }
		if (V && Dist > 16000.0 && !V->GetDriver()) { V->Destroy(); S.Vehicle = nullptr; }
		if (Dist > 20000.0) { S.bTaken = false; }
		if (!V && !S.bTaken && Dist < 12000.0 && Budget > 0)
		{
			--Budget;
			const FName Type = S.Types[Rng.RandRange(0, S.Types.Num() - 1)];
			if (UBasouData::Get(this) && UBasouData::Get(this)->FindVehicle(Type)) { S.Vehicle = G->SpawnVehicle(Type, S.Pos, S.Yaw); }
			else { S.bTaken = true; }
		}
	}
}

void ABasouPopulation::UpdateAnimals()
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !D) { return; }
	const FVector Me = U->BodyLocation();
	TMap<FName, int32> Count;
	for (int32 I = Animals.Num() - 1; I >= 0; --I)
	{
		ABasouNpc* N = Animals[I];
		if (!IsValid(N)) { Animals.RemoveAt(I); continue; }
		if (FVector::Dist2D(N->GetActorLocation(), Me) > 14000.0) { N->Destroy(); Animals.RemoveAt(I); continue; }
		++Count.FindOrAdd(N->Archetype);
	}
	if (Animals.Num() >= 14) { return; }
	const FBasouJson A = D->Npcs.Get(TEXT("animals"));
	for (const FString& Key : A.Keys())
	{
		// 空の鳥と馬は別の仕組みなので、ここでは地面の動物だけ
		if (Key == TEXT("crow") || Key == TEXT("horse")) { continue; }
		const FBasouJson S = A.Get(*Key);
		if (Count.FindRef(FName(*Key)) >= static_cast<int32>(S.Num(TEXT("n"), 3.0))) { continue; }
		const TArray<FBasouJson> Areas = S.Arr(TEXT("areas"));
		if (Areas.Num() == 0) { continue; }
		const TArray<FBasouJson> C = Areas[Rng.RandRange(0, Areas.Num() - 1)].AsArray();
		if (C.Num() < 3) { continue; }
		const double R = C[2].AsNum() * 100.0;
		const FVector P = BasouMath::ToUE(C[0].AsNum(), 0.0, C[1].AsNum()) + FVector(Rng.FRandRange(-0.7f, 0.7f) * R, Rng.FRandRange(-0.7f, 0.7f) * R, 0.0);
		const double Dist = FVector::Dist2D(P, Me);
		if (Dist < 2500.0 || Dist > 11000.0 || D->WaterDepth(P) > 5.0) { continue; }
		if (ABasouNpc* N = G->SpawnNpc(FName(*Key), D->SnapToGround(P), Rng.FRandRange(0.f, 360.f), FString()))
		{
			N->SetMode(EBasouNpcMode::Wander);
			Animals.Add(N);
		}
		return;
	}
}

void ABasouPopulation::OnCrime(const FBasouCrime& Crime)
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	if (!G) { return; }
	const double Range = Crime.Severity >= 4 ? 4500.0 : 2600.0;
	const TArray<TObjectPtr<ABasouCharacter>> Cs = G->GetCharacters();
	for (ABasouCharacter* C : Cs)
	{
		ABasouNpc* N = Cast<ABasouNpc>(C);
		if (!IsValid(N) || N->IsHidden()) { continue; }
		const double D = FVector::Dist2D(N->GetActorLocation(), Crime.Pos);
		if (D < Range) { N->Witness(Crime, D); }
	}
}

void ABasouPopulation::Alarm(const FVector& At, double Radius, int32 Severity)
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	if (!G) { return; }
	for (ABasouCharacter* C : G->GetCharacters())
	{
		ABasouNpc* N = Cast<ABasouNpc>(C);
		if (!IsValid(N) || N->IsHidden() || N->IsDown() || N->GetVehicle() || N->IsSpeaking()) { continue; }
		if (FVector::Dist2D(N->GetActorLocation(), At) < Radius && Rng.FRand() < 0.35f) { N->SpeakFrom(Severity > 1 ? TEXT("flee") : TEXT("nearMiss")); }
	}
}

void ABasouPopulation::ToggleKiyo()
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !D) { return; }
	if (IsValid(Kiyo) && Kiyo->GetMode() == EBasouNpcMode::Follow)
	{
		if (Kiyo->GetVehicle()) { Kiyo->GetVehicle()->Exit(Kiyo, true); }
		Kiyo->SetTarget(nullptr);
		Kiyo->SetMode(EBasouNpcMode::Wander);
		G->Say(TEXT("キヨ"), D->RandomLine(D->Npcs.Get(TEXT("kiyo")).Get(TEXT("lines")), TEXT("dismiss"), Rng));
		return;
	}
	if (!IsValid(Kiyo))
	{
		FVector P;
		if (!D->FindSpawnNear(U->BodyLocation(), 1200.0, 2600.0, Rng, P)) { P = U->BodyLocation() + FVector(300.0, 0.0, 0.0); }
		Kiyo = FindOrSpawnVillager(TEXT("kiyo"), P, 0.0);
	}
	if (Kiyo)
	{
		Kiyo->Faction = TEXT("ally");
		Kiyo->SetTarget(U);
		Kiyo->SetMode(EBasouNpcMode::Follow);
		G->Say(TEXT("キヨ"), D->RandomLine(D->Npcs.Get(TEXT("kiyo")).Get(TEXT("lines")), TEXT("call"), Rng));
	}
}

void ABasouPopulation::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	SlowTime -= DeltaSeconds;
	if (SlowTime > 0.f) { return; }
	SlowTime = 0.3f;
	// 1回に1種類ずつ処理して、引っかかりを防ぐ
	switch (Phase++ % 5)
	{
	case 0: UpdateVillagers(); break;
	case 1: UpdateAmbient(); break;
	case 2: UpdateTraffic(); break;
	case 3: UpdateAnimals(); break;
	default: UpdateParking(); break;
	}
}
