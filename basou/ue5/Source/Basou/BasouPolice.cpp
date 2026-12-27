#include "BasouPolice.h"
#include "Basou.h"
#include "BasouData.h"
#include "BasouHUD.h"
#include "BasouNpc.h"
#include "BasouPlayer.h"
#include "BasouVehicle.h"
#include "CollisionQueryParams.h"
#include "Components/SceneComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"

namespace BasouWanted
{
	constexpr float Thresh[6] = { 0.f, 8.f, 30.f, 64.f, 110.f, 165.f };
	constexpr float HeatOf[6] = { 0.f, 9.f, 17.f, 28.f, 44.f, 64.f };
	constexpr float SearchNeed[6] = { 0.f, 11.f, 17.f, 25.f, 34.f, 44.f };
	constexpr float SearchRadius[6] = { 0.f, 4500.f, 7000.f, 10000.f, 13000.f, 16500.f };
	constexpr float MaxHeat = 210.f;
	// ★ごとの人数と車の台数
	constexpr int32 Foot[6] = { 0, 1, 2, 3, 5, 6 };
	constexpr int32 CarNum[6] = { 0, 0, 1, 2, 3, 4 };
}

ABasouPolice::ABasouPolice()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void ABasouPolice::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(110);
}

int32 ABasouPolice::LevelOf(float InHeat)
{
	int32 L = 0;
	for (int32 I = 1; I <= 5; ++I) { if (InHeat >= BasouWanted::Thresh[I]) { L = I; } }
	return L;
}

float ABasouPolice::SearchProgress() const { return Level > 0 ? FMath::Min(1.f, SearchTime / BasouWanted::SearchNeed[Level]) : 0.f; }

void ABasouPolice::AddHeat(float Amount, const FVector& At)
{
	const int32 Before = Level;
	const int32 Cap = FMath::Min(5, Before + 2);   // 一度に上がる★は最大2
	float H = FMath::Min(BasouWanted::MaxHeat, Heat + Amount);
	if (LevelOf(H) > Cap) { H = BasouWanted::Thresh[Cap + 1] - 1.f; }
	Heat = H;
	Level = FMath::Max(Level, LevelOf(H));
	Last = At;
	SearchTime = 0.f;
	if (Level > Before)
	{
		DispatchTime = FMath::Min(DispatchTime, 1.5f);
		if (ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>()) { G->PlayUi(TEXT("wanted"), 0.8f); }
		Shout();
	}
}

void ABasouPolice::Report(int32 Severity, const FVector& At) { AddHeat(BasouWanted::HeatOf[FMath::Clamp(Severity, 1, 5)], At); }

void ABasouPolice::SetLevel(int32 NewLevel)
{
	NewLevel = FMath::Clamp(NewLevel, 0, 5);
	if (NewLevel == 0) { Clear(); return; }
	Level = NewLevel;
	Heat = FMath::Max(BasouWanted::Thresh[NewLevel], FMath::Min(Heat, NewLevel < 5 ? BasouWanted::Thresh[NewLevel + 1] - 1.f : BasouWanted::MaxHeat));
	SearchTime = 0.f;
	if (const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>()) { if (G->GetUme()) { Last = G->GetUme()->BodyLocation(); } }
	DispatchTime = 0.5f;
}

void ABasouPolice::Clear()
{
	Level = 0;
	Heat = 0.f;
	bSeen = false;
	SearchTime = 0.f;
	ArrestTime = 0.f;
	for (ABasouNpc* C : Cops)
	{
		if (IsValid(C)) { C->SetTarget(nullptr); C->SetMode(EBasouNpcMode::Wander); C->SetLifeSpan(25.f); }
	}
	for (ABasouVehicle* V : Cars)
	{
		if (IsValid(V)) { V->SetSiren(false); V->DriveTraffic(9.f); V->bPersistent = false; }
	}
	Cops.Reset();
	Cars.Reset();
}

void ABasouPolice::OnCrime(const FBasouCrime& Crime)
{
	// 警官がその場で見ていれば通報を待たない
	for (const ABasouNpc* C : Cops)
	{
		if (IsValid(C) && !C->IsDown() && CanSee(C)) { Report(Crime.Severity, Crime.Pos); return; }
	}
}

bool ABasouPolice::CanSee(const AActor* Eye) const
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !Eye) { return false; }
	const FVector From = Eye->GetActorLocation() + FVector(0.0, 0.0, 60.0);
	const FVector To = U->BodyLocation() + FVector(0.0, 0.0, 30.0);
	const double Range = U->IsHiding() ? 700.0 : (G->IsNight() ? 3200.0 : 5500.0);
	if (FVector::Dist(From, To) > Range) { return false; }
	FHitResult Hit;
	FCollisionQueryParams Params(FName(TEXT("BasouSight")), false);
	Params.AddIgnoredActor(Eye);
	Params.AddIgnoredActor(U);
	if (U->GetVehicle()) { Params.AddIgnoredActor(U->GetVehicle()); }
	return !GetWorld()->LineTraceSingleByObjectType(Hit, From, To, FCollisionObjectQueryParams(ECC_WorldStatic), Params);
}

void ABasouPolice::Shout()
{
	const UBasouData* D = UBasouData::Get(this);
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	if (!D || !G || Level < 1) { return; }
	const FString Key = FString::Printf(TEXT("l%d"), Level);
	const FString L = D->RandomLine(D->Npcs.Get(TEXT("police")), *Key, Rng);
	if (!L.IsEmpty()) { G->Say(Level >= 5 ? TEXT("警察無線") : TEXT("駐在"), L); }
	ShoutTime = Rng.FRandRange(14.f, 24.f);
}

void ABasouPolice::Dispatch()
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !D) { return; }
	Cops.RemoveAll([](const TObjectPtr<ABasouNpc>& C) { return !IsValid(C); });
	Cars.RemoveAll([](const TObjectPtr<ABasouVehicle>& V) { return !IsValid(V) || V->IsWrecked(); });   // 水没した車も台数に数える（次々に飛び込ませない）
	const FVector Center = U->BodyLocation();

	if (Cars.Num() < BasouWanted::CarNum[Level])
	{
		FVector P;
		if (D->FindSpawnNear(Center, 9000.0, 15000.0, Rng, P))
		{
			const FBasouRoadPoint R = D->Roads.Nearest(P);
			const FVector ToU = (Center - R.Pos).GetSafeNormal2D();
			const FVector Dir = FVector::DotProduct(ToU, R.Dir) >= 0.0 ? R.Dir : -R.Dir;
			const FVector At = D->SnapToGround(R.Pos);
			if (ABasouVehicle* V = G->SpawnVehicle(TEXT("patrol"), At, BasouMath::YawOf(Dir)))
			{
				V->bPersistent = true;
				V->bIsPolice = true;
				V->SetSiren(true);
				const int32 Seats = FMath::Min(2, V->SeatCount());
				for (int32 I = 0; I < Seats; ++I)
				{
					if (ABasouNpc* C = G->SpawnNpc(Level >= 4 ? TEXT("riot") : TEXT("police"), At + FVector(0.0, 0.0, 150.0), 0.0, TEXT("駐在")))
					{
						C->SetTarget(U);
						C->SetMode(EBasouNpcMode::Pursue);
						V->Enter(C, I);
						Cops.Add(C);
					}
				}
				V->bRam = Level >= 4;
				V->DriveChase(U, 15.f + Level * 2.f);
				Cars.Add(V);
			}
		}
	}
	int32 OnFoot = 0;
	for (const ABasouNpc* C : Cops) { if (IsValid(C) && !C->GetVehicle()) { ++OnFoot; } }
	if (OnFoot < BasouWanted::Foot[Level])
	{
		FVector P;
		if (D->FindSpawnNear(Center, 3500.0, 6500.0, Rng, P))
		{
			if (ABasouNpc* C = G->SpawnNpc(Level >= 4 ? TEXT("riot") : TEXT("police"), P, 0.0, TEXT("駐在")))
			{
				C->SetTarget(U);
				if (Level >= 3) { C->FightWeapon = TEXT("cane"); }
				C->SetMode(EBasouNpcMode::Pursue);
				Cops.Add(C);
			}
		}
	}
}

void ABasouPolice::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || Level == 0) { return; }

	const FVector At = U->BodyLocation();
	LookTime -= DeltaSeconds;
	if (LookTime <= 0.f)
	{
		LookTime = 0.25f;
		bSeen = false;
		for (const ABasouNpc* C : Cops)
		{
			if (IsValid(C) && !C->IsDown() && CanSee(C->GetVehicle() ? static_cast<const AActor*>(C->GetVehicle()) : static_cast<const AActor*>(C))) { bSeen = true; break; }
		}
	}
	if (bSeen)
	{
		SearchTime = FMath::Max(0.f, SearchTime - DeltaSeconds * 4.f);
		Last = At;
	}
	else
	{
		const bool bOut = FVector::Dist2D(At, Last) > BasouWanted::SearchRadius[Level];
		SearchTime += DeltaSeconds * (1.f + (U->IsHiding() ? 1.4f : 0.f) + (bOut ? 0.8f : 0.f));
		if (SearchTime >= BasouWanted::SearchNeed[Level])
		{
			if (const UBasouData* D = UBasouData::Get(this)) { G->Say(TEXT("警察無線"), D->RandomLine(D->Npcs.Get(TEXT("police")), TEXT("lost"), Rng)); }
			Clear();
			return;
		}
	}

	// 逮捕: 徒歩の警官が近くにいて、抵抗していなければゲージがたまる
	int32 Near = 0;
	for (ABasouNpc* C : Cops)
	{
		if (!IsValid(C) || C->IsDown()) { continue; }
		ABasouVehicle* V = C->GetVehicle();
		if (V)
		{
			// 水没したか、岸で止まって先へ進めないなら、降りて足で追う
			if (V->IsFlooded() || (V->IsHeldByWater() && !U->GetVehicle() && FVector::Dist2D(V->GetActorLocation(), At) < 4000.0)) { V->Exit(C, true); C->SetMode(EBasouNpcMode::Pursue); continue; }
			// 近くまで来たら車を降りて追いかける
			if (FVector::Dist2D(V->GetActorLocation(), At) < 1100.0 && !U->GetVehicle() && FMath::Abs(V->ForwardSpeed()) < 350.f) { V->Exit(C, true); C->SetMode(EBasouNpcMode::Pursue); }
			continue;
		}
		if (FVector::Dist2D(C->GetActorLocation(), At) < 230.0) { ++Near; }
	}
	const float Speed = static_cast<float>(U->GetVehicle() ? U->GetVehicle()->GetVelocity().Size() : U->GetVelocity().Size());
	const bool bResist = U->IsAttacking() || (U->GetVehicle() && Speed > 250.f);
	if (Near > 0 && !bResist && !U->IsRespawning())
	{
		ArrestTime += DeltaSeconds * (0.55f + 0.25f * FMath::Min(3, Near)) * (Speed > 300.f ? 0.35f : Speed > 100.f ? 0.7f : 1.f);
	}
	else { ArrestTime = FMath::Max(0.f, ArrestTime - DeltaSeconds * 1.6f); }
	if (ArrestTime >= 1.7f)
	{
		ArrestTime = 0.f;
		U->BeArrested();
		return;
	}

	DispatchTime -= DeltaSeconds;
	if (DispatchTime <= 0.f) { DispatchTime = Level >= 4 ? 5.f : 8.f; Dispatch(); }
	ShoutTime -= DeltaSeconds;
	if (ShoutTime <= 0.f) { Shout(); }
}
