#include "BasouNpc.h"
#include "Basou.h"
#include "BasouAnimInstance.h"
#include "BasouData.h"
#include "BasouGameMode.h"
#include "BasouPlayer.h"
#include "BasouPolice.h"
#include "BasouSky.h"
#include "BasouVehicle.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"

ABasouNpc::ABasouNpc()
{
	AutoPossessAI = EAutoPossessAI::Disabled;
	// つかえたときの小さな跳び。1段で 0.6m を超える所へは上がらせない（塀や壁に登らないように。Web版の npc.js と同じ高さ）
	GetCharacterMovement()->JumpZVelocity = 320.f;
}

void ABasouNpc::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(GetUniqueID() * 7919);
	Home = GetActorLocation();
	Goal = Home;
	Brave = Rng.FRandRange(0.1f, 0.6f);
	Phone = Rng.FRandRange(0.3f, 0.8f);
	Nosy = Rng.FRandRange(0.1f, 0.8f);
	if (Archetype == TEXT("wakamono") || Archetype == TEXT("worker") || Archetype == TEXT("oyaji")) { bStrong = Rng.FRand() < 0.5f; }
	if (bAnimal)
	{
		Faction = TEXT("animal");
		RunSpeed = Archetype == TEXT("boar") ? 640.f : 520.f;
		Power = Archetype == TEXT("boar") ? 2.2f : 0.8f;
		if (Archetype == TEXT("boar")) { MaxHp = Hp = 60.f; } else { MaxHp = Hp = 25.f; }
	}
	if (IsPolice())
	{
		Faction = TEXT("police");
		MaxHp = Hp = Archetype == TEXT("riot") ? 170.f : 110.f;
		Toughness = Archetype == TEXT("riot") ? 0.45f : 0.1f;
		DownScale = 0.7f;
		RunSpeed = Archetype == TEXT("riot") ? 520.f : 560.f;
	}
}

void ABasouNpc::SetupVillager(const FBasouJson& InDef)
{
	Villager = InDef;
	VillagerId = FName(*InDef.Str(TEXT("id")));
	DisplayName = InDef.Str(TEXT("name"), DisplayName);
	const FBasouJson T = InDef.Get(TEXT("trait"));
	Brave = static_cast<float>(T.Num(TEXT("brave"), Brave));
	Phone = static_cast<float>(T.Num(TEXT("phone"), Phone));
	Nosy = static_cast<float>(T.Num(TEXT("nosy"), Nosy));
	bStrong = T.Bool(TEXT("strong"), bStrong);
	MaxHp = Hp = static_cast<float>(T.Num(TEXT("hp"), 100.0));
	Power = static_cast<float>(T.Num(TEXT("power"), 1.0));
	FightWeapon = FName(*T.Str(TEXT("weapon"), TEXT("None")));
	NpcMode = InDef.Has(TEXT("routine")) ? EBasouNpcMode::Routine : EBasouNpcMode::Wander;
	ResumeMode = NpcMode;
	RoutineIndex = INDEX_NONE;
}

void ABasouNpc::SetMode(EBasouNpcMode InMode)
{
	if (NpcMode == InMode) { return; }
	NpcMode = InMode;
	ModeTime = 0.f;
	StandClip = NAME_None;
	PathPoints.Reset();
	SwingTime = -1.f;
	if (!bDown && !Vehicle) { StopClip(0.2f); }
	if (InMode == EBasouNpcMode::Attack || InMode == EBasouNpcMode::Pursue)
	{
		if (UBasouData* D = Data()) { if (const FBasouWeaponDef* W = D->FindWeapon(FightWeapon)) { HoldModel(W->Model); } }
	}
	else if (InMode == EBasouNpcMode::Idle || InMode == EBasouNpcMode::Wander || InMode == EBasouNpcMode::Routine || InMode == EBasouNpcMode::Follow || InMode == EBasouNpcMode::Guard)
	{
		ResumeMode = InMode;
		if (InMode != EBasouNpcMode::Guard) { HoldModel(NAME_None); }
	}
}

void ABasouNpc::GoTo(const FVector& P, bool bRun)
{
	Goal = P;
	bRunGoal = bRun;
	bArrived = false;
	SetMode(EBasouNpcMode::GoTo);
}

void ABasouNpc::Speak(const FString& Text, float Seconds)
{
	if (Text.IsEmpty()) { return; }
	Speech = Text;
	SpeechTime = Seconds > 0.f ? Seconds : FMath::Clamp(1.2f + Text.Len() * 0.11f, 1.8f, 6.f);
}

void ABasouNpc::SpeakFrom(const TCHAR* Key)
{
	if (bAnimal) { return; }
	const UBasouData* D = Data();
	if (!D) { return; }
	// 本人だけの台詞があればそれを優先
	FString L = D->RandomLine(Villager.Get(TEXT("lines")), Key, Rng);
	if (L.IsEmpty()) { L = D->RandomLine(D->Npcs.Get(TEXT("lines")), Key, Rng); }
	Speak(L);
}

void ABasouNpc::Talk(ABasouCharacter* With)
{
	if (bDown || TalkCool > 0.f || !With) { return; }
	TalkCool = 3.f;
	const ABasouGameMode* G = Mode();
	const float H = G && G->GetSky() ? G->GetSky()->GetHour() : 12.f;
	const float R = Rng.FRand();
	if (R < 0.45f && Villager.Get(TEXT("lines")).IsObject()) { SpeakFrom(R < 0.25f ? TEXT("greet") : TEXT("gossip")); }
	else if (R < 0.7f) { SpeakFrom(TEXT("gossip")); }
	else { SpeakFrom(H < 10.f ? TEXT("greetMorning") : H < 15.f ? TEXT("greetNoon") : H < 19.f ? TEXT("greetEvening") : TEXT("greetNight")); }
	FaceTo(With->GetActorLocation(), 1.f, 720.f);
	PlayClip(Rng.FRand() < 0.5f ? TEXT("talk") : TEXT("talk2"), 0.2f, false, 1.f, true);
}

void ABasouNpc::Witness(const FBasouCrime& Crime, double Dist)
{
	if (bAnimal || bDown || Vehicle || bMissionActor || IsPolice() || Faction == TEXT("ally")) { return; }
	if (NpcMode == EBasouNpcMode::Call || NpcMode == EBasouNpcMode::Attack) { CallSeverity = FMath::Max(CallSeverity, Crime.Severity); return; }
	Threat = Crime.Pos;
	const float Roll = Rng.FRand();
	const int32 Sev = Crime.Severity;
	const double M = Dist / 100.0;
	ABasouGameMode* G = Mode();
	auto Run = [this, Roll]()
	{
		SpeakFrom(Roll > 0.85f ? TEXT("cower") : TEXT("flee"));
		SetMode(Roll > 0.85f ? EBasouNpcMode::Cower : EBasouNpcMode::Flee);
	};
	if (bStrong && Brave > 0.6f && M < 14.0 && Sev <= 3 && Roll < Brave * 0.55f && G && G->GetUme())
	{
		Target = G->GetUme();
		SpeakFrom(TEXT("fight"));
		SetMode(EBasouNpcMode::Attack);
	}
	else if (Sev == 1 && Roll > Phone * 0.9f) { if (Nosy > 0.5f) { SpeakFrom(TEXT("witness")); FaceTo(Crime.Pos, 1.f, 720.f); } }
	else if (Sev >= 4 && M < 12.0 && Roll > 0.35f + Brave * 0.4f) { Run(); }
	else if (Roll < Phone * (0.55f + Sev * 0.1f))
	{
		CallSeverity = Sev;
		CallPos = Crime.Pos;
		CallNeed = 6.4f - Sev * 0.55f;
		SpeakFrom(TEXT("phone"));
		SetMode(EBasouNpcMode::Call);
	}
	else if (M < 10.0 || Sev >= 3) { Run(); }
}

bool ABasouNpc::CancelCall()
{
	if (NpcMode != EBasouNpcMode::Call) { return false; }
	SpeakFrom(TEXT("phoneStopped"));
	SetMode(EBasouNpcMode::Flee);
	return true;
}

void ABasouNpc::ReceiveHit(const FBasouHit& Hit)
{
	const bool bWasDown = bDown;
	Super::ReceiveHit(Hit);
	if (bWasDown || bDown) { return; }
	if (Hit.From) { Threat = Hit.From->GetActorLocation(); }
	if (NpcMode == EBasouNpcMode::Pursue || NpcMode == EBasouNpcMode::Attack) { return; }
	SpeakFrom(TEXT("hurt"));
	if (Cast<ABasouCharacter>(Hit.From) && Hit.From != this && ((bMissionActor || bAnimal) ? (Faction == TEXT("enemy") || Archetype == TEXT("boar")) : (bStrong || Brave > 0.7f)))
	{
		Target = Hit.From;
		SetMode(EBasouNpcMode::Attack);
	}
	else if (Faction != TEXT("ally") && NpcMode != EBasouNpcMode::Follow) { SetMode(EBasouNpcMode::Flee); }
}

void ABasouNpc::OnDowned(const FBasouHit& Hit)
{
	bBeaten = true;
	if (ABasouGameMode* G = Mode())
	{
		G->OnCharacterDown(this, Hit);
		if (Hit.From && Hit.From == G->GetUme() && Faction != TEXT("enemy") && !bAnimal) { G->ReportCrime(IsPolice() ? TEXT("police") : TEXT("assault"), GetActorLocation(), IsPolice() ? 4 : 3); }
	}
}

void ABasouNpc::GetUp()
{
	if (bStayDown && bBeaten) { DownTime = 5.f; return; }
	Super::GetUp();
	bBeaten = false;
	SpeakFrom(TEXT("getup"));
	if (!IsPolice() && Faction == TEXT("villager")) { SetMode(EBasouNpcMode::Flee); }
}

void ABasouNpc::NewPathTo(const FVector& P)
{
	PathGoal = P;
	PathIndex = 0;
	PathPoints.Reset();
	const UBasouData* D = Data();
	if (D && FVector::Dist2D(GetActorLocation(), P) > 2600.0 && !D->Roads.IsEmpty())
	{
		PathPoints = D->Roads.Path(GetActorLocation(), P);
		// 道の真ん中ではなく端を歩く
		for (int32 I = 1; I + 1 < PathPoints.Num(); ++I)
		{
			const FVector Dir = (PathPoints[I + 1] - PathPoints[I]).GetSafeNormal2D();
			PathPoints[I] += FVector(-Dir.Y, Dir.X, 0.0) * 170.0;
		}
	}
	else { PathPoints.Add(P); }
}

bool ABasouNpc::MoveTo(const FVector& P, float Speed, double StopDist, float DeltaSeconds)
{
	const FVector Here = GetActorLocation();
	if (FVector::Dist2D(Here, P) <= StopDist) { return true; }
	if (PathPoints.Num() == 0 || FVector::Dist2D(P, PathGoal) > 400.0) { NewPathTo(P); }
	if (PathIndex == PathPoints.Num() - 1) { PathPoints.Last() = P; }
	while (PathIndex < PathPoints.Num() - 1 && FVector::Dist2D(Here, PathPoints[PathIndex]) < 200.0) { ++PathIndex; }
	FVector Dir = (PathPoints[FMath::Min(PathIndex, PathPoints.Num() - 1)] - Here).GetSafeNormal2D();

	// 目の前の障害物をよける
	AvoidTime -= DeltaSeconds;
	if (AvoidTime <= 0.f)
	{
		AvoidTime = Rng.FRandRange(0.22f, 0.34f);
		AvoidYaw = 0.f;
		FCollisionQueryParams Params(FName(TEXT("BasouWalk")), false);
		Params.AddIgnoredActor(this);
		if (Target) { Params.AddIgnoredActor(Target.Get()); }
		const double Reach = FMath::Clamp(Speed * 0.5, 110.0, 260.0);
		const FVector From = Here + FVector(0.0, 0.0, -20.0);
		static const float Angles[] = { 0.f, 35.f, -35.f, 70.f, -70.f, 110.f, -110.f };
		for (const float A : Angles)
		{
			FHitResult Hit;
			const FVector Try = FRotator(0.f, A, 0.f).RotateVector(Dir);
			if (!GetWorld()->SweepSingleByChannel(Hit, From, From + Try * Reach, FQuat::Identity, ECC_Pawn, FCollisionShape::MakeSphere(26.f), Params)
				|| Hit.ImpactNormal.Z > 0.6) { AvoidYaw = A; break; }
		}
	}
	if (AvoidYaw != 0.f) { Dir = FRotator(0.f, AvoidYaw, 0.f).RotateVector(Dir); }
	GetCharacterMovement()->MaxWalkSpeed = Speed * WadeSlow();
	AddMovementInput(Dir, 1.f);

	if (GetVelocity().Size2D() < Speed * 0.15) { StuckTime += DeltaSeconds; } else { StuckTime = 0.f; }
	if (StuckTime > 1.2f && GetCharacterMovement()->IsMovingOnGround()) { StuckTime = 0.f; Super::Jump(); }
	return false;
}

void ABasouNpc::Stand(FName Clip)
{
	if (StandClip == Clip) { return; }
	StandClip = Clip;
	if (Clip.IsNone()) { StopClip(0.25f); }
	else { PlayClip(Clip, 0.25f, true); }
}

void ABasouNpc::TickRoutine(float DeltaSeconds)
{
	ABasouGameMode* G = Mode();
	const UBasouData* D = Data();
	if (!G || !G->GetSky() || !D) { return; }
	const float H = G->GetSky()->GetHour();
	const TArray<FBasouJson> R = Villager.Arr(TEXT("routine"));
	if (R.Num() == 0) { SetMode(EBasouNpcMode::Wander); return; }
	ThinkTime -= DeltaSeconds;
	if (ThinkTime <= 0.f)
	{
		ThinkTime = 1.5f;
		int32 Now = R.Num() - 1;
		for (int32 I = 0; I < R.Num(); ++I)
		{
			const TArray<FBasouJson> E = R[I].AsArray();
			if (E.Num() > 0 && H >= E[0].AsNum()) { Now = I; }
		}
		if (Now != RoutineIndex)
		{
			RoutineIndex = Now;
			const TArray<FBasouJson> E = R[Now].AsArray();
			RoutineAct = E.Num() > 1 ? FName(*E[1].AsStr()) : FName(TEXT("walk"));
			double Heading = 0.0;
			if (E.Num() < 3 || !D->ResolvePlace(E[2], Goal, Heading)) { Goal = Home; }
			StandClip = NAME_None;
			StopClip(0.2f);
		}
	}
	const float Pace = (Archetype == TEXT("jiji") || Archetype == TEXT("baba") || Archetype == TEXT("kiyo")) ? 105.f : 145.f;
	const bool bIndoorNow = RoutineAct == TEXT("indoor") || RoutineAct == TEXT("sleep");
	if (MoveTo(Goal, Pace, 130.0, DeltaSeconds))
	{
		if (bIndoorNow) { SetActorHiddenInGame(true); SetActorEnableCollision(false); return; }
		Stand(RoutineAct == TEXT("farm") ? TEXT("farm") : RoutineAct == TEXT("taiso") ? TEXT("taiso") : RoutineAct == TEXT("sit") ? TEXT("sit")
			: RoutineAct == TEXT("gossip") ? FName(TEXT("talk")) : FName(NAME_None));      // 何もしていなければ、その人の立ち姿
	}
	else { Stand(NAME_None); }
	if (IsHidden() && !bIndoorNow) { SetActorHiddenInGame(false); SetActorEnableCollision(true); }
}

void ABasouNpc::TickWander(float DeltaSeconds)
{
	ThinkTime -= DeltaSeconds;
	if (bArrived)
	{
		if (ThinkTime <= 0.f)
		{
			const UBasouData* D = Data();
			FVector P;
			if (D && D->FindSpawnNear(Home, 500.0, 5000.0, Rng, P)) { Goal = P; bArrived = false; Stand(NAME_None); }
			ThinkTime = 5.f;
		}
	}
	else if (MoveTo(Goal, 130.f, 160.0, DeltaSeconds))
	{
		bArrived = true;
		ThinkTime = Rng.FRandRange(4.f, 14.f);
		Stand(Rng.FRand() < 0.3f ? FName(TEXT("phone")) : FName(NAME_None));
	}
}

void ABasouNpc::TickFlee(float DeltaSeconds)
{
	const FVector Away = (GetActorLocation() - Threat).GetSafeNormal2D();
	const FVector Dir = Away.IsNearlyZero() ? GetActorForwardVector() : Away;
	MoveTo(GetActorLocation() + Dir * 900.0, RunSpeed, 10.0, DeltaSeconds);
	PathGoal = FVector(1.0e9);   // 毎回向きを決め直す
	const double Far = FVector::Dist2D(GetActorLocation(), Threat);
	if (!bMissionActor && ((ModeTime > 9.f && Far > 2500.0) || ModeTime > 20.f)) { bArrived = true; SetMode(ResumeMode == EBasouNpcMode::Flee ? EBasouNpcMode::Wander : ResumeMode); }
	if (bMissionActor) { if (const ABasouGameMode* G = Mode()) { if (G->GetUme()) { Threat = G->GetUme()->BodyLocation(); } } }
}

void ABasouNpc::TickFight(float DeltaSeconds)
{
	ABasouCharacter* T = Cast<ABasouCharacter>(Target);
	ABasouGameMode* G = Mode();
	if (!T || !G || T->IsDown())
	{
		if (T && T->IsDown() && ModeTime > 1.f && NpcMode == EBasouNpcMode::Attack && !bMissionActor) { SpeakFrom(TEXT("win")); SetMode(ResumeMode); }
		return;
	}
	const FVector At = T->BodyLocation();
	const double Dist = FVector::Dist2D(GetActorLocation(), At);
	AttackCool -= DeltaSeconds;
	if (SwingTime >= 0.f)
	{
		SwingTime -= DeltaSeconds;
		FaceTo(At, DeltaSeconds);
		if (SwingTime < 0.f && Dist < 210.0)
		{
			FBasouHit H;
			H.Damage = 7.f * Power * (FightWeapon.IsNone() ? 1.f : 1.5f);
			H.Dir = (At - GetActorLocation()).GetSafeNormal2D();
			H.Force = 260.f * Power;
			H.Point = At + FVector(0.0, 0.0, 30.0);
			H.From = this;
			G->ApplyHit(T->GetVehicle() ? static_cast<AActor*>(T->GetVehicle()) : static_cast<AActor*>(T), H);
			G->PlaySfx(TEXT("hit"), At, 0.6f);
		}
		return;
	}
	const double Reach = T->GetVehicle() ? 260.0 : 150.0;
	if (Dist > Reach) { MoveTo(At, RunSpeed, Reach * 0.9, DeltaSeconds); return; }
	FaceTo(At, DeltaSeconds);
	// 警官は★3までは殴らず、逮捕しようとする（逮捕の判定は BasouPolice）
	const bool bMayHit = !IsPolice() || (G->GetPolice() && G->GetPolice()->GetLevel() >= 3);
	if (AttackCool <= 0.f && bMayHit)
	{
		AttackCool = Rng.FRandRange(1.1f, 2.1f);
		SwingTime = 0.34f;
		PlayClip(FightWeapon.IsNone() ? (Rng.FRand() < 0.5f ? TEXT("punch1") : TEXT("punch2")) : TEXT("swing"), 0.08f);
	}
}

void ABasouNpc::TickFollow(float DeltaSeconds)
{
	ABasouCharacter* L = Cast<ABasouCharacter>(Target);
	if (!L) { return; }
	ABasouVehicle* V = L->GetVehicle();
	const double D = FVector::Dist2D(GetActorLocation(), L->BodyLocation());
	if (V && D < 700.0)
	{
		const int32 S = V->FreeSeat(false);
		if (S != INDEX_NONE && FMath::Abs(V->ForwardSpeed()) < 250.f) { V->Enter(this, S); return; }
	}
	const float Sp = D > 700.0 ? 620.f : D > 350.0 ? 360.f : 150.f;
	if (!MoveTo(L->BodyLocation(), Sp, 260.0, DeltaSeconds)) { Stand(NAME_None); }
	// 大きく離されたら近くの道に追いつく
	if (D > 9000.0)
	{
		const UBasouData* Dt = Data();
		FVector P;
		if (Dt && Dt->FindSpawnNear(L->BodyLocation(), 1500.0, 3000.0, Rng, P)) { SetActorLocation(P + FVector(0.0, 0.0, 95.0), false, nullptr, ETeleportType::TeleportPhysics); }
	}
}

void ABasouNpc::TickCall(float DeltaSeconds)
{
	Stand(TEXT("phone"));
	if (ModeTime < CallNeed) { return; }
	if (ABasouGameMode* G = Mode()) { if (G->GetPolice()) { G->GetPolice()->Report(CallSeverity, CallPos); } }
	SetMode(EBasouNpcMode::Flee);
}

void ABasouNpc::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	ModeTime += DeltaSeconds;
	TalkCool -= DeltaSeconds;
	if (SpeechTime > 0.f) { SpeechTime -= DeltaSeconds; }
	if (bAnimal && !bDown)
	{
		// 駆け足の弾み
		const float V = static_cast<float>(GetVelocity().Size2D());
		HopPhase += DeltaSeconds * (V > 20.f ? 6.f + V * 0.02f : 0.f);
		const double Up = V > 20.f ? FMath::Abs(FMath::Sin(HopPhase)) * FMath::Min(9.0, V * 0.03) : 0.0;
		const FRotator Tilt = MeshRelRot + FRotator(0.0, 0.0, V > 20.f ? FMath::Sin(HopPhase) * 7.0 : 0.0);
		GetMesh()->SetRelativeLocationAndRotation(MeshRelLoc + FVector(0.0, 0.0, Up), Tilt);
		Placeholder->SetRelativeLocationAndRotation(MeshRelLoc + FVector(0.0, 0.0, Up), Tilt);
	}

	// 乗っているとき: ついて来る人は、ウメが降りたら降りる
	if (Vehicle)
	{
		if (NpcMode == EBasouNpcMode::Follow)
		{
			const ABasouCharacter* L = Cast<ABasouCharacter>(Target);
			if (L && L->GetVehicle() != Vehicle && FMath::Abs(Vehicle->ForwardSpeed()) < 200.f) { Vehicle->Exit(this, true); }
		}
		return;
	}
	if (IsBusy()) { return; }
	if (bSwim)
	{
		// 泳いでいる間は殴らない。追う相手か行き先があればそこへ、無ければ近くの道へ上がる
		StandClip = NAME_None;
		const UBasouData* D = Data();
		const ABasouCharacter* L = Cast<ABasouCharacter>(Target);
		const bool bChase = L && (NpcMode == EBasouNpcMode::Attack || NpcMode == EBasouNpcMode::Pursue || NpcMode == EBasouNpcMode::Follow);
		const bool bGo = NpcMode == EBasouNpcMode::GoTo && !bArrived;
		const FBasouRoadPoint R = D ? D->Roads.Nearest(GetActorLocation()) : FBasouRoadPoint();
		if (!bChase && !bGo && R.Edge < 0) { return; }
		if (MoveTo(bChase ? L->BodyLocation() : bGo ? Goal : R.Pos, RunSpeed, 140.0, DeltaSeconds) && bGo) { bArrived = true; }
		return;
	}

	switch (NpcMode)
	{
	case EBasouNpcMode::Routine: TickRoutine(DeltaSeconds); break;
	case EBasouNpcMode::Wander: TickWander(DeltaSeconds); break;
	case EBasouNpcMode::Flee: TickFlee(DeltaSeconds); break;
	case EBasouNpcMode::Attack:
	case EBasouNpcMode::Pursue: TickFight(DeltaSeconds); break;
	case EBasouNpcMode::Follow: TickFollow(DeltaSeconds); break;
	case EBasouNpcMode::Call: TickCall(DeltaSeconds); break;
	case EBasouNpcMode::GoTo:
		if (!bArrived && MoveTo(Goal, bRunGoal ? RunSpeed : 150.f, 140.0, DeltaSeconds)) { bArrived = true; }
		break;
	case EBasouNpcMode::Cower:
		Stand(TEXT("cower"));
		if (ModeTime > 8.f && !bMissionActor) { bArrived = true; SetMode(ResumeMode == EBasouNpcMode::Cower ? EBasouNpcMode::Wander : ResumeMode); }
		break;
	case EBasouNpcMode::Sit: Stand(TEXT("sit")); break;
	case EBasouNpcMode::Work: Stand(LoopAnim.IsNone() ? FName(TEXT("farm")) : LoopAnim); break;
	case EBasouNpcMode::Guard:
	{
		// 近づいた者を追い払う
		ABasouGameMode* G = Mode();
		ABasouPlayer* U = G ? G->GetUme() : nullptr;
		if (U && FVector::Dist2D(U->BodyLocation(), GetActorLocation()) < 900.0) { Target = U; SpeakFrom(TEXT("fight")); SetMode(EBasouNpcMode::Attack); }
		else { Stand(NAME_None); }
		break;
	}
	default:
		if (!LoopAnim.IsNone()) { Stand(LoopAnim); }
		break;
	}
}
