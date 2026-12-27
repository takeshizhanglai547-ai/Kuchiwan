#include "BasouWater.h"
#include "Basou.h"
#include "BasouData.h"
#include "BasouFx.h"
#include "BasouGameInstance.h"
#include "BasouGameMode.h"
#include "BasouPlayer.h"
#include "BasouSky.h"
#include "BasouWorldActors.h"
#include "Camera/PlayerCameraManager.h"
#include "CollisionQueryParams.h"
#include "Components/AudioComponent.h"
#include "Components/PrimitiveComponent.h"
#include "Components/SceneComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetMaterialLibrary.h"
#include "Materials/MaterialParameterCollection.h"

/** 音の並び */
namespace BasouWaterSound { enum { Calm, Fast, Fall, Wave }; }

ABasouWater::ABasouWater()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

ABasouGameMode* ABasouWater::Mode() const { return GetWorld() ? GetWorld()->GetAuthGameMode<ABasouGameMode>() : nullptr; }

void ABasouWater::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(41);
	UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	D->SetWaterTime(Clock);

	Params = D->LoadParameters(TEXT("MPC_Water"));
	if (Params)
	{
		bHasParams = Params->GetVectorParameterIndexByName(TEXT("Ph0")) >= 0 && Params->GetVectorParameterIndexByName(TEXT("Ph1")) >= 0
			&& Params->GetScalarParameterIndexByName(TEXT("Rain")) >= 0 && Params->GetScalarParameterIndexByName(TEXT("Night")) >= 0;
		bHasPrevious = Params->GetVectorParameterIndexByName(TEXT("Pp0")) >= 0 && Params->GetVectorParameterIndexByName(TEXT("Pp1")) >= 0;
		if (!bHasParams) { UE_LOG(LogBasou, Warning, TEXT("MPC_Water に必要な項目がありません。水面の模様は動きません。村づくりをやり直してください。")); }
	}

	for (TActorIterator<ABasouInstanceGroup> It(GetWorld()); It; ++It)
	{
		if (It->StartFloating()) { Boats.Add(*It); }
	}

	CollectSources(*D);
	const FName Ids[SoundNum] = { TEXT("river"), TEXT("rapids"), TEXT("falls"), TEXT("waves") };
	for (int32 I = 0; I < SoundNum; ++I)
	{
		SoundAt[I] = FVector::ZeroVector;
		UAudioComponent* A = NewObject<UAudioComponent>(this);
		A->SetupAttachment(RootComponent);
		A->bAutoActivate = false;
		A->RegisterComponent();
		if (Sources[I].Num() > 0) { A->SetSound(D->LoadSfx(Ids[I])); }
		Audio.Add(A);
	}
}

void ABasouWater::CollectSources(const UBasouData& D)
{
	const BasouWaves::FWater& H = D.GetHydro();
	auto Dir2 = [](double X, double Z) { return FVector(X, Z, 0.0); };
	for (const BasouWaves::FRiver& R : H.GetRivers())
	{
		const int32 Mid = R.Cols / 2;
		for (int32 I = 0; I < R.Rows; I += 5)
		{
			double Wild = 0.0;
			for (int32 J = 0; J < R.Cols; ++J) { Wild = FMath::Max(Wild, R.Foam[I * R.Cols + J] * R.Turb[I * R.Cols + J] / 65025.0); }
			const int32 K = I * R.Cols + Mid;
			const FVector P = BasouMath::ToUE(R.X[K], R.Y[K], R.Z[K]);
			if (Wild > 0.35) { Sources[BasouWaterSound::Fast].Add({ P, Wild }); } else { Sources[BasouWaterSound::Calm].Add({ P, 0.5 }); }
		}
		for (const BasouWaves::FFall& F : R.Falls)
		{
			const double Drop = F.Top - F.Bottom;
			const FVector P = BasouMath::ToUE(F.X, F.Bottom, F.Z);
			Sources[Drop > 6.0 ? BasouWaterSound::Fall : BasouWaterSound::Fast].Add({ P, FMath::Min(1.0, 0.4 + Drop * 0.14) });
			Plunges.Add({ P, Dir2(F.Dx, F.Dz), F.Width, Drop });
		}
		for (const BasouWaves::FChute& C : R.Chutes)
		{
			const double Drop = C.Top - C.Bottom;
			const FVector P = BasouMath::ToUE(C.X, C.Bottom, C.Z);
			Sources[BasouWaterSound::Fast].Add({ P, FMath::Min(1.0, 0.35 + Drop * 0.16) });
			// 斜めに下る水なので、同じ高さの滝よりしぶきは小さい
			Plunges.Add({ P, Dir2(C.Dx, C.Dz), C.Width, Drop * 0.62 });
		}
		for (int32 I = 2; I < R.Rows - 2; ++I)
		{
			for (int32 J = 1; J < R.Cols - 1; J += 2)
			{
				const int32 K = I * R.Cols + J;
				const FVector Flow = Dir2(R.U[K], R.V[K]) * 100.0;
				if (R.Turb[K] > 170 && R.Foam[K] > 170 && Flow.Size2D() > 170.0) { Rapids.Add({ BasouMath::ToUE(R.X[K], R.Y[K], R.Z[K]), Flow }); }
			}
		}
	}
	if (!H.HasSea()) { return; }
	const double Level = H.SeaHead().Level;
	for (const FBasouJson& Q : D.World.Get(TEXT("sea")).Arr(TEXT("coast")))
	{
		const TArray<FBasouJson> C = Q.AsArray();
		if (C.Num() >= 2) { Sources[BasouWaterSound::Wave].Add({ BasouMath::ToUE(C[0].AsNum(), Level, C[1].AsNum()), 1.0 }); }
	}
	for (const BasouWaves::FSpray& S : H.GetSprays()) { Reefs.Add({ S.X, S.Z, S.T, S.Shelter, 0.0 }); }
	for (const FBasouJson& Q : D.World.Arr(TEXT("waterRocks")))
	{
		const TArray<FBasouJson> C = Q.AsArray();
		if (C.Num() < 4) { continue; }
		const double X = C[0].AsNum();
		const double Z = C[2].AsNum();
		const double Radius = C[3].AsNum();
		BasouWaves::FSeaState S;
		if (Radius > 0.6 && FMath::Abs(C[1].AsNum() - Level) < 1.2 && H.SeaStateAt(X, Z, S) && S.Shelter > 0.35 && S.Depth > 0.1) { Reefs.Add({ X, Z, S.T, S.Shelter, Radius }); }
	}
}

void ABasouWater::PushParameters(const UBasouData& D)
{
	if (!Params || !bHasParams) { return; }
	const double* P = D.GetHydro().Phases();
	auto Four = [](const double* V) { return FLinearColor(static_cast<float>(V[0]), static_cast<float>(V[1]), static_cast<float>(V[2]), static_cast<float>(V[3])); };
	UKismetMaterialLibrary::SetVectorParameterValue(this, Params, TEXT("Ph0"), Four(P));
	UKismetMaterialLibrary::SetVectorParameterValue(this, Params, TEXT("Ph1"), Four(P + 4));
	const ABasouGameMode* G = Mode();
	const ABasouSky* Sky = G ? G->GetSky() : nullptr;
	UKismetMaterialLibrary::SetScalarParameterValue(this, Params, TEXT("Rain"), Sky ? Sky->GetRain() : 0.f);
	UKismetMaterialLibrary::SetScalarParameterValue(this, Params, TEXT("Night"), Sky ? 1.f - Sky->Daylight() : 0.f);
}

void ABasouWater::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	if (Params && bHasPrevious)
	{
		const double* P = D->GetHydro().Phases();
		UKismetMaterialLibrary::SetVectorParameterValue(this, Params, TEXT("Pp0"), FLinearColor(static_cast<float>(P[0]), static_cast<float>(P[1]), static_cast<float>(P[2]), static_cast<float>(P[3])));
		UKismetMaterialLibrary::SetVectorParameterValue(this, Params, TEXT("Pp1"), FLinearColor(static_cast<float>(P[4]), static_cast<float>(P[5]), static_cast<float>(P[6]), static_cast<float>(P[7])));
	}
	Clock += DeltaSeconds;
	D->SetWaterTime(Clock);
	PushParameters(*D);
	if (const APlayerCameraManager* Cam = UGameplayStatics::GetPlayerCameraManager(this, 0)) { Eye = Cam->GetCameraLocation(); }
	for (ABasouInstanceGroup* B : Boats) { if (IsValid(B)) { B->TickFloating(Eye); } }
	TickDebris(*D, DeltaSeconds);
	TickSounds(*D, DeltaSeconds);
	TickSpray(*D, DeltaSeconds);
}

// ───────────────────────── 落ちた小物 ─────────────────────────

void ABasouWater::AddFloating(UPrimitiveComponent* Body, FName ModelId)
{
	if (!Body) { return; }
	static const TCHAR* Heavy[] = { TEXT("jizo"), TEXT("lantern"), TEXT("rock"), TEXT("boulder"), TEXT("tetrapod"), TEXT("bollard"), TEXT("safe"), TEXT("goldbar"), TEXT("lpgas"), TEXT("jihanki"),
		TEXT("bell"), TEXT("tire"), TEXT("barricade"), TEXT("guardrail"), TEXT("drum"), TEXT("weir"), TEXT("curve_mirror"), TEXT("blockwall"), TEXT("saisen") };
	const FString N = ModelId.ToString();
	FDebris B;
	B.Body = Body;
	B.bSinks = N.EndsWith(TEXT("post"));
	for (const TCHAR* H : Heavy) { B.bSinks |= N.Contains(H); }
	Debris.Add(B);
}

void ABasouWater::TickDebris(const UBasouData& D, float DeltaSeconds)
{
	ABasouGameMode* G = Mode();
	for (int32 I = Debris.Num() - 1; I >= 0; --I)
	{
		FDebris& B = Debris[I];
		UPrimitiveComponent* C = B.Body.Get();
		if (!C) { Debris.RemoveAt(I); continue; }
		B.SplashWait -= DeltaSeconds;
		const FVector P = C->GetCenterOfMass(NAME_None);
		const FBasouWaterPoint W = D.WaterAt(P);
		if (!W.IsWet() || W.Kind == EBasouWater::Paddy || W.Kind == EBasouWater::Ditch) { continue; }
		constexpr double Half = 14.0;
		const double Sub = FMath::Clamp((W.Z - P.Z + Half) / (2.0 * Half), 0.0, 1.0);
		if (Sub <= 0.0) { continue; }
		const FVector V = C->GetPhysicsLinearVelocity(NAME_None);
		if (V.Z < -250.0 && Sub < 0.8 && B.SplashWait <= 0.f && G)
		{
			B.SplashWait = 0.12f;
			if (ABasouFx* Fx = G->GetFx()) { Fx->Burst(EBasouFx::Water, FVector(P.X, P.Y, W.Z), static_cast<float>(FMath::Clamp(-V.Z / 700.0, 0.4, 1.4))); }
			G->PlaySfx(TEXT("splash"), P, 0.35f);
		}
		const double Follow = 1.0 - FMath::Exp(-3.0 * Sub * DeltaSeconds);
		FVector Next = V + (W.Flow - V) * Follow;
		Next.Z = V.Z * FMath::Exp(-2.4 * Sub * DeltaSeconds) + 980.0 * DeltaSeconds * Sub * (B.bSinks ? 0.45 : 1.9);
		C->SetPhysicsLinearVelocity(Next, false, NAME_None);
		C->SetPhysicsAngularVelocityInRadians(C->GetPhysicsAngularVelocityInRadians(NAME_None) * FMath::Exp(-1.6 * Sub * DeltaSeconds), false, NAME_None);
	}
}

// ───────────────────────── 音 ─────────────────────────

bool ABasouWater::IsIndoors(const UBasouData& D) const
{
	const ABasouGameMode* G = Mode();
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || U->GetVehicle()) { return false; }
	// 足もとが床で、頭の上に屋根がある
	const FVector P = U->FeetLocation();
	if (D.SurfaceAt(P).Id != TEXT("floor")) { return false; }
	FHitResult Hit;
	FCollisionQueryParams Q(FName(TEXT("BasouRoof")), false);
	Q.AddIgnoredActor(U);
	return GetWorld()->LineTraceSingleByChannel(Hit, P + FVector(0.0, 0.0, 170.0), P + FVector(0.0, 0.0, 900.0), ECC_Visibility, Q);
}

void ABasouWater::TickSounds(const UBasouData& D, float DeltaSeconds)
{
	if (Audio.Num() < SoundNum) { return; }
	SoundWait -= DeltaSeconds;
	if (SoundWait <= 0.f)
	{
		SoundWait = 0.25f;
		// 近さの目安(cm)・大きさ・差し引き・上限。Web版 src/audio/audio.js と同じ聞こえ方
		static constexpr double Ref[SoundNum] = { 1500.0, 1700.0, 4200.0, 6200.0 };
		static constexpr double Gain[SoundNum] = { 1.7, 1.5, 1.3, 1.25 };
		static constexpr double Less[SoundNum] = { 0.0, 0.0, 0.0, 0.05 };
		static constexpr double Top[SoundNum] = { 0.8, 1.0, 1.0, 1.0 };
		const double Muffle = IsIndoors(D) ? 0.35 : 1.0;
		for (int32 I = 0; I < SoundNum; ++I)
		{
			double Best = 0.0;
			for (const FSource& S : Sources[I])
			{
				const double V = S.Weight / (1.0 + FVector::DistSquared(S.Pos, Eye) / (Ref[I] * Ref[I]));
				if (V > Best) { Best = V; SoundAt[I] = S.Pos; }
			}
			WantVolume[I] = static_cast<float>(FMath::Clamp(Best * Gain[I] - Less[I], 0.0, Top[I]) * Muffle);
		}
	}
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const float Master = GI ? GI->State->MasterVolume : 1.f;
	for (int32 I = 0; I < SoundNum; ++I)
	{
		UAudioComponent* A = Audio[I];
		if (!A || !A->GetSound()) { continue; }
		Volume[I] = FMath::FInterpTo(Volume[I], WantVolume[I], DeltaSeconds, 3.f);
		const bool bOn = Volume[I] > 0.012f;
		if (bOn && !A->IsPlaying()) { A->Play(); }
		else if (!bOn && A->IsPlaying()) { A->Stop(); }
		if (!bOn) { continue; }
		// 音は聞く人のすぐそば、音の元の方角に置く。大きさは上の式で決めてあるので、距離で二重に小さくしない
		A->SetWorldLocation(Eye + (SoundAt[I] - Eye).GetSafeNormal() * 200.0);
		A->SetVolumeMultiplier(Volume[I] * Master * 0.7f);
	}
}

// ───────────────────────── しぶき ─────────────────────────

void ABasouWater::TickSpray(const UBasouData& D, float DeltaSeconds)
{
	const ABasouGameMode* G = Mode();
	ABasouFx* Fx = G ? G->GetFx() : nullptr;
	if (!Fx || DeltaSeconds <= 0.f) { return; }
	const double Dt = DeltaSeconds;

	for (FPlunge& P : Plunges)
	{
		const double Far = FVector::Dist2D(P.Pos, Eye);
		if (Far > 11000.0) { continue; }
		const double K = FMath::Min(1.6, 0.35 + P.Height * 0.11) * (Far > 4000.0 ? 0.5 : 1.0);
		const FVector Side(-P.Dir.Y, P.Dir.X, 0.0);
		P.SprayDue -= Dt * K * (2.2 + P.Width * 0.55);
		if (P.SprayDue < 0.0)
		{
			P.SprayDue = FMath::Max(P.SprayDue + 1.0, 0.0);
			const double Along = Rng.FRandRange(-0.1f, static_cast<float>(0.5 + P.Height * 0.06)) * 100.0;
			const FVector At = P.Pos + Side * (Rng.FRandRange(-0.5f, 0.5f) * P.Width * 100.0) + P.Dir * Along + FVector(0.0, 0.0, 8.0);
			Fx->Burst(EBasouFx::Spray, At, static_cast<float>(FMath::Min(1.5, 0.35 + P.Height * 0.1)), P.Dir * 110.0);
		}
		if (P.Height <= 1.4) { continue; }
		P.MistDue -= Dt * K * (P.Height > 6.0 ? 7.0 : 1.6);
		if (P.MistDue < 0.0)
		{
			P.MistDue = FMath::Max(P.MistDue + 1.0, 0.0);
			const FVector At = P.Pos + Side * (Rng.FRandRange(-0.6f, 0.6f) * P.Width * 100.0) + P.Dir * 60.0 + FVector(0.0, 0.0, 40.0);
			Fx->Burst(EBasouFx::Mist, At, static_cast<float>(FMath::Min(2.2, 0.5 + P.Height * 0.13)), P.Dir * 60.0);
		}
	}

	if (FVector::Dist2D(RapidsAt, Eye) > 600.0)
	{
		RapidsAt = Eye;
		NearRapids.Reset();
		for (int32 I = 0; I < Rapids.Num(); ++I) { if (FVector::Dist2D(Rapids[I].Pos, Eye) < 3200.0) { NearRapids.Add(I); } }
	}
	if (NearRapids.Num() > 0 && Rng.FRand() < Dt * FMath::Min(26.0, NearRapids.Num() * 0.12))
	{
		const FRapid& R = Rapids[NearRapids[Rng.RandRange(0, NearRapids.Num() - 1)]];
		Fx->Burst(EBasouFx::Spray, R.Pos + FVector(0.0, 0.0, 3.0), Rng.FRandRange(0.16f, 0.42f), R.Flow * 0.35);
	}

	const BasouWaves::FWater& H = D.GetHydro();
	const BasouWaves::FSeaHead& Sea = H.SeaHead();
	for (FReef& Q : Reefs)
	{
		const FVector At = BasouMath::ToUE(Q.X, Sea.Level + 0.25, Q.Z);
		if (FVector::Dist2D(At, Eye) > 17000.0) { continue; }
		// うねりの波頭が当たった瞬間だけ
		const double Turn = H.SwellTurn(Q.X, Q.Z, Q.T);
		const bool bHit = Turn < Q.Turn && Q.Turn - Turn > 0.5;
		Q.Turn = Turn;
		if (!bHit) { continue; }
		const double Power = Q.Strength * (0.55 + 0.75 * Rng.FRand());
		if (Power <= 0.32 || Rng.FRand() > 0.85f) { continue; }
		const FVector Off(Rng.FRandRange(-80.f, 80.f), Rng.FRandRange(-80.f, 80.f) + Q.Radius * 70.0, 0.0);
		const FVector Push = FVector(Sea.Kx, Sea.Kz, 0.0) * 90.0 + FVector(0.0, 0.0, 120.0);
		Fx->Burst(EBasouFx::Surf, At + Off, static_cast<float>(Power * 1.5), Push);
		Fx->Burst(EBasouFx::Mist, At + Off + FVector(0.0, 0.0, 60.0), static_cast<float>(Power), Push * 0.6);
	}
}
