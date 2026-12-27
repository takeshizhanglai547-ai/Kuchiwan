#include "BasouGameMode.h"
#include "Basou.h"
#include "BasouActivities.h"
#include "BasouData.h"
#include "BasouFx.h"
#include "BasouGameInstance.h"
#include "BasouHUD.h"
#include "BasouInteract.h"
#include "BasouMissionRunner.h"
#include "BasouNpc.h"
#include "BasouPlayer.h"
#include "BasouPlayerController.h"
#include "BasouPolice.h"
#include "BasouPopulation.h"
#include "BasouSky.h"
#include "BasouVehicle.h"
#include "BasouWater.h"
#include "BasouWorldActors.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Sound/SoundBase.h"

ABasouGameMode::ABasouGameMode()
{
	PrimaryActorTick.bCanEverTick = true;
	DefaultPawnClass = ABasouPlayer::StaticClass();
	PlayerControllerClass = ABasouPlayerController::StaticClass();
	HUDClass = ABasouHUD::StaticClass();
}

void ABasouGameMode::RestartPlayer(AController* NewPlayer)
{
	// PlayerStart には頼らず、pois.json の開始位置（または前回のセーブ位置）から始める
	const UBasouData* D = UBasouData::Get(this);
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (!D || !NewPlayer) { Super::RestartPlayer(NewPlayer); return; }
	EnsureGround();
	FVector P = D->SpawnPos;
	double Yaw = BasouMath::HeadingToYaw(D->SpawnHeading);
	if (GI && GI->bLoaded && !GI->State->Pos.IsNearlyZero()) { P = GI->State->Pos; }
	P = D->SnapToGround(P);
	RestartPlayerAtTransform(NewPlayer, FTransform(FRotator(0.0, Yaw, 0.0), P + FVector(0.0, 0.0, 95.0)));
}

void ABasouGameMode::EnsureGround()
{
	// 村のマップが未作成でも落下せずに遊べるよう、仮の床を敷く
	for (TActorIterator<ABasouInstanceGroup> It(GetWorld()); It; ++It) { return; }
	for (TActorIterator<AStaticMeshActor> It(GetWorld()); It; ++It) { return; }
	UE_LOG(LogBasou, Error, TEXT("村がまだ作られていません。仮の平らな床で始めます。SETUP_WINDOWS.bat を最後まで実行してください。"));
	const UBasouData* D = UBasouData::Get(this);
	const FVector At = D ? D->SpawnPos : FVector::ZeroVector;
	if (AStaticMeshActor* A = GetWorld()->SpawnActor<AStaticMeshActor>(AStaticMeshActor::StaticClass(), FTransform(FRotator::ZeroRotator, At - FVector(0.0, 0.0, 50.0), FVector(1000.0, 1000.0, 1.0))))
	{
		A->GetStaticMeshComponent()->SetMobility(EComponentMobility::Movable);
		A->GetStaticMeshComponent()->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")));
	}
}

void ABasouGameMode::BeginPlay()
{
	Super::BeginPlay();
	UWorld* W = GetWorld();
	FActorSpawnParameters Sp;
	Sp.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
	for (TActorIterator<ABasouInstanceGroup> It(W); It; ++It)
	{
		if (It->IsBreakable()) { Breakables.Add(*It); }
	}
	Fx = W->SpawnActor<ABasouFx>(Sp);
	Sky = W->SpawnActor<ABasouSky>(Sp);
	if (const UBasouGameInstance* GI = UBasouGameInstance::Get(this)) { Sky->SetTime(GI->State->Hour, GI->State->Day); }
	Water = W->SpawnActor<ABasouWater>(Sp);
	Police = W->SpawnActor<ABasouPolice>(Sp);
	Population = W->SpawnActor<ABasouPopulation>(Sp);
	Interactions = W->SpawnActor<ABasouInteractions>(Sp);
	Missions = W->SpawnActor<ABasouMissionRunner>(Sp);
	Activities = W->SpawnActor<ABasouActivities>(Sp);
	W->SpawnActor<ABasouTrain>(Sp);
}

ABasouPlayer* ABasouGameMode::GetUme() const { return Cast<ABasouPlayer>(UGameplayStatics::GetPlayerPawn(this, 0)); }
bool ABasouGameMode::IsNight() const { return Sky && Sky->IsNight(); }

ABasouVehicle* ABasouGameMode::NearestVehicle(const FVector& P, double MaxDist, bool bIncludeOccupied) const
{
	ABasouVehicle* Best = nullptr;
	double BestD = MaxDist;
	for (ABasouVehicle* V : Vehicles)
	{
		if (!IsValid(V) || V->IsWrecked() || V->IsFlooded()) { continue; }
		if (!bIncludeOccupied && V->GetDriver()) { continue; }
		// 長い車でも乗りやすいよう、車体までの距離で比べる
		const double D = FMath::Max(0.0, FVector::Dist(P, V->GetActorLocation()) - V->GetDef().Dims.Z * 30.0);
		if (D < BestD) { BestD = D; Best = V; }
	}
	return Best;
}

ABasouVehicle* ABasouGameMode::SpawnVehicle(FName Type, const FVector& GroundPos, double Yaw)
{
	const FTransform T(FRotator(0.0, Yaw, 0.0), GroundPos);
	ABasouVehicle* V = GetWorld()->SpawnActorDeferred<ABasouVehicle>(ABasouVehicle::StaticClass(), T, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn);
	if (V)
	{
		V->SetType(Type);
		UGameplayStatics::FinishSpawningActor(V, T);
	}
	return V;
}

void ABasouGameMode::RemoveParked(FName Type)
{
	const TArray<TObjectPtr<ABasouVehicle>> Vs = Vehicles;
	for (ABasouVehicle* V : Vs)
	{
		if (!IsValid(V) || V->GetDef().Id != Type) { continue; }
		bool bUsed = false;
		for (int32 S = 0; S < V->SeatCount(); ++S) { bUsed |= V->GetOccupant(S) != nullptr; }
		if (!bUsed) { V->Destroy(); }
	}
}

ABasouNpc* ABasouGameMode::SpawnNpc(FName Archetype, const FVector& GroundPos, double Yaw, const FString& Name)
{
	const FTransform T(FRotator(0.0, Yaw, 0.0), GroundPos + FVector(0.0, 0.0, 90.0));
	ABasouNpc* N = GetWorld()->SpawnActorDeferred<ABasouNpc>(ABasouNpc::StaticClass(), T, nullptr, nullptr, ESpawnActorCollisionHandlingMethod::AlwaysSpawn);
	if (N)
	{
		N->Archetype = Archetype;
		N->DisplayName = Name;
		UGameplayStatics::FinishSpawningActor(N, T);
		RegisterCharacter(N);
	}
	return N;
}

void ABasouGameMode::ApplyHit(AActor* Target, const FBasouHit& Hit)
{
	if (ABasouCharacter* C = Cast<ABasouCharacter>(Target)) { C->ReceiveHit(Hit); }
	else if (ABasouVehicle* V = Cast<ABasouVehicle>(Target)) { V->ReceiveHit(Hit); }
	else if (ABasouTarget* T = Cast<ABasouTarget>(Target)) { T->ReceiveHit(Hit); }
}

void ABasouGameMode::Explode(const FVector& At, float RadiusCm, float Damage, float Force, AActor* From)
{
	if (ExplosionDepth > 3) { return; }   // 連鎖しすぎを防ぐ
	++ExplosionDepth;
	if (Fx)
	{
		Fx->Burst(EBasouFx::Fire, At, 2.6f);
		Fx->Burst(EBasouFx::Smoke, At, 2.4f);
		Fx->Burst(EBasouFx::Spark, At, 2.f);
	}
	PlaySfx(TEXT("explosion"), At, 1.f);
	Shake(0.7f);
	const TArray<TObjectPtr<ABasouCharacter>> Cs = Characters;
	for (ABasouCharacter* C : Cs)
	{
		if (!IsValid(C)) { continue; }
		const FVector D = C->BodyLocation() - At;
		const double L = D.Size();
		if (L > RadiusCm) { continue; }
		const double K = 1.0 - 0.7 * L / RadiusCm;
		FBasouHit H;
		H.Damage = static_cast<float>(Damage * K) * (C == GetUme() && From == GetUme() ? 0.35f : 1.f);
		H.Dir = D.GetSafeNormal();
		H.Force = static_cast<float>(Force * K);
		H.Point = C->BodyLocation();
		H.From = From;
		H.Type = EBasouHitType::Blast;
		C->ReceiveHit(H);
	}
	const TArray<TObjectPtr<ABasouVehicle>> Vs = Vehicles;
	for (ABasouVehicle* V : Vs)
	{
		if (!IsValid(V) || V->IsWrecked()) { continue; }
		const FVector D = V->GetActorLocation() - At;
		if (D.Size() > RadiusCm + 150.0) { continue; }
		FBasouHit H;
		H.Damage = Damage * 2.2f;
		H.Dir = (D.GetSafeNormal() + FVector(0.0, 0.0, 0.5)).GetSafeNormal();
		H.Force = Force * 0.6f;
		H.From = From;
		H.Type = EBasouHitType::Blast;
		V->ReceiveHit(H);
	}
	const TArray<TObjectPtr<ABasouTarget>> Ts = Targets;
	for (ABasouTarget* T : Ts)
	{
		if (!IsValid(T) || FVector::Dist(T->GetActorLocation(), At) > RadiusCm + 80.0) { continue; }
		FBasouHit H;
		H.Damage = Damage * 1.5f;
		H.From = From;
		H.Type = EBasouHitType::Blast;
		T->ReceiveHit(H);
	}
	for (ABasouInstanceGroup* B : Breakables) { if (IsValid(B)) { B->BreakAround(At, RadiusCm * 0.85, FVector::ZeroVector); } }
	if (From && From == GetUme()) { ReportCrime(TEXT("shoot"), At, 4); }
	--ExplosionDepth;
}

void ABasouGameMode::ReportCrime(FName Type, const FVector& At, int32 Severity)
{
	FBasouCrime C;
	C.Type = Type;
	C.Pos = At;
	C.Severity = FMath::Clamp(Severity, 1, 5);
	C.Time = GetWorld()->GetTimeSeconds();
	if (UBasouGameInstance* GI = UBasouGameInstance::Get(this)) { GI->AddReputation(-0.35f * C.Severity); }
	if (Police) { Police->OnCrime(C); }
	if (Population) { Population->OnCrime(C); }
}

void ABasouGameMode::PlaySfx(FName Id, const FVector& At, float Volume, float Pitch)
{
	UBasouData* D = UBasouData::Get(this);
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const float V = Volume * (GI ? GI->State->MasterVolume : 1.f);
	// 遠い音は鳴らさない（減衰アセットを使わず、距離で音量を決める）
	const APlayerCameraManager* Cam = UGameplayStatics::GetPlayerCameraManager(this, 0);
	const double Dist = Cam ? FVector::Dist(Cam->GetCameraLocation(), At) : 0.0;
	const float K = static_cast<float>(FMath::Clamp(1.0 - Dist / 7000.0, 0.0, 1.0));
	if (K <= 0.02f) { return; }
	if (USoundBase* S = D ? D->LoadSfx(Id) : nullptr) { UGameplayStatics::PlaySoundAtLocation(this, S, At, V * K * K, Pitch); }
}

void ABasouGameMode::PlayUi(FName Id, float Volume)
{
	UBasouData* D = UBasouData::Get(this);
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (USoundBase* S = D ? D->LoadSfx(Id) : nullptr) { UGameplayStatics::PlaySound2D(this, S, Volume * (GI ? GI->State->MasterVolume : 1.f)); }
}

void ABasouGameMode::Shake(float Amount) { if (ABasouPlayer* P = GetUme()) { P->AddShake(Amount); } }

void ABasouGameMode::OnVehicleCrash(ABasouVehicle* V, float DeltaV)
{
	if (Missions) { Missions->NotifyCrash(V, DeltaV); }
	if (Population) { Population->Alarm(V->GetActorLocation(), 1200.0, 1); }
}

void ABasouGameMode::OnVehicleDestroyed(ABasouVehicle* V) { if (Missions) { Missions->NotifyDestroyed(V); } }

void ABasouGameMode::OnCharacterDown(ABasouCharacter* Who, const FBasouHit& Hit)
{
	if (Fx) { Fx->Burst(EBasouFx::Star, Who->GetActorLocation() + FVector(0.0, 0.0, 70.0), 1.f); }
	if (Missions) { Missions->NotifyDown(Who); }
}

void ABasouGameMode::OnPropBroken(FName ModelId, FName Kind, const FVector& At)
{
	if (Population) { Population->Alarm(At, 900.0, 1); }
}

void ABasouGameMode::OnChime()
{
	PlayUi(TEXT("chime"), 0.7f);
	Say(TEXT("防災無線"), TEXT("[[五時]]になりました。よい子も、八十過ぎの子も、おうちへ帰りましょう。"));
}

void ABasouGameMode::PlayerKnockedOut()
{
	Respawn(TEXT("clinic"), 0.08f, TEXT("気絶"), TEXT("昨日も来ましたね。[[お大事に]]。"));
}

void ABasouGameMode::PlayerArrested()
{
	Respawn(TEXT("koban"), 0.2f, TEXT("逮捕"), TEXT("はい、ウメさん。お疲れさまでした。足元、段差ありますからね。"));
}

void ABasouGameMode::Respawn(FName Poi, float Fee, const FString& Big, const FString& Line)
{
	if (RespawnTime > 0.f) { return; }
	RespawnPoi = Poi;
	RespawnFee = Fee;
	RespawnBig = Big;
	RespawnLine = Line;
	RespawnTime = 3.2f;
	if (ABasouHUD* H = ABasouHUD::Get(this)) { H->BigText(Big, 3.f); H->FadeTo(1.f, 2.6f); }
	if (Missions) { Missions->FailActive(Big == TEXT("逮捕") ? TEXT("[[逮捕]]された") : TEXT("ウメが[[気絶]]した")); }
}

void ABasouGameMode::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (RespawnTime > 0.f)
	{
		RespawnTime -= DeltaSeconds;
		if (RespawnTime <= 0.f)
		{
			ABasouPlayer* P = GetUme();
			const UBasouData* D = UBasouData::Get(this);
			const FBasouPoi* Poi = D ? D->FindPoi(RespawnPoi) : nullptr;
			if (P && D)
			{
				FVector At = D->SpawnPos;
				double H = D->SpawnHeading;
				if (Poi) { H = Poi->Heading; At = Poi->Pos + FVector(FMath::Sin(H), FMath::Cos(H), 0.0) * 1100.0; }
				P->Revive(D->SnapToGround(At), BasouMath::HeadingToYaw(H));
			}
			if (UBasouGameInstance* GI = UBasouGameInstance::Get(this))
			{
				const int64 Lost = FMath::Min<int64>(GI->GetYen(), FMath::RoundToInt64(GI->GetYen() * static_cast<double>(RespawnFee)));
				GI->AddYen(-Lost);
				Toast(FString::Printf(TEXT("%s　−%lld円"), RespawnBig == TEXT("逮捕") ? TEXT("没収") : TEXT("診察代"), Lost));
			}
			if (Police) { Police->Clear(); }
			if (ABasouHUD* Hud = ABasouHUD::Get(this)) { Hud->FadeTo(0.f, 1.f); }
			Say(RespawnPoi == TEXT("koban") ? TEXT("駐在") : TEXT("当直の先生"), RespawnLine);
		}
	}
	CleanTime -= DeltaSeconds;
	if (CleanTime <= 0.f)
	{
		CleanTime = 1.f;
		if (ABasouPlayer* P = GetUme()) { RegisterCharacter(P); }
		Characters.RemoveAll([](const TObjectPtr<ABasouCharacter>& C) { return !IsValid(C); });
		Targets.RemoveAll([](const TObjectPtr<ABasouTarget>& T) { return !IsValid(T); });
		Vehicles.RemoveAll([](const TObjectPtr<ABasouVehicle>& V) { return !IsValid(V); });
	}
}

void ABasouGameMode::Say(const FString& Who, const FString& Text, float Seconds)
{
	if (ABasouHUD* H = ABasouHUD::Get(this)) { H->Subtitle(Who, Text, Seconds); }
}

void ABasouGameMode::Toast(const FString& Text)
{
	if (ABasouHUD* H = ABasouHUD::Get(this)) { H->Toast(Text); }
}

void ABasouGameMode::SaveNow()
{
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const ABasouPlayer* U = GetUme();
	if (!GI || !U) { return; }
	GI->State->Pos = U->FeetLocation();
	GI->State->Hp = U->Hp;
	if (Sky) { GI->State->Hour = Sky->GetHour(); GI->State->Day = Sky->GetDay(); }
	Toast(GI->SaveGame() ? TEXT("記録しました") : TEXT("記録に失敗しました（空き容量を確認してください）"));
}
