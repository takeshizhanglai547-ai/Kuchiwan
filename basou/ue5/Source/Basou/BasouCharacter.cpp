#include "BasouCharacter.h"
#include "Basou.h"
#include "BasouAnimInstance.h"
#include "BasouData.h"
#include "BasouFx.h"
#include "BasouGameMode.h"
#include "BasouVehicle.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/EngineTypes.h"
#include "Engine/SkeletalMesh.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInterface.h"
#include "UObject/ConstructorHelpers.h"

ABasouCharacter::ABasouCharacter()
{
	PrimaryActorTick.bCanEverTick = true;

	GetCapsuleComponent()->InitCapsuleSize(30.f, 80.f);
	MeshRelLoc = FVector(0.0, 0.0, -80.0);

	USkeletalMeshComponent* M = GetMesh();
	M->SetRelativeLocationAndRotation(MeshRelLoc, MeshRelRot);
	M->SetCollisionProfileName(TEXT("CharacterMesh"));
	M->VisibilityBasedAnimTickOption = EVisibilityBasedAnimTickOption::OnlyTickPoseWhenRendered;

	HandMesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("HandMesh"));
	HandMesh->SetupAttachment(M, TEXT("hand_r"));
	HandMesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	Placeholder = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Placeholder"));
	Placeholder->SetupAttachment(GetCapsuleComponent());
	Placeholder->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Placeholder->SetRelativeScale3D(FVector(0.45, 0.45, 1.5));
	Placeholder->SetVisibility(false);
	static ConstructorHelpers::FObjectFinder<UStaticMesh> Cyl(TEXT("/Engine/BasicShapes/Cylinder.Cylinder"));
	if (Cyl.Succeeded()) { Placeholder->SetStaticMesh(Cyl.Object); }

	bUseControllerRotationYaw = false;
	UCharacterMovementComponent* Mv = GetCharacterMovement();
	Mv->bRunPhysicsWithNoController = true;
	Mv->bOrientRotationToMovement = true;
	Mv->RotationRate = FRotator(0.f, 540.f, 0.f);
	Mv->MaxWalkSpeed = 160.f;
	Mv->MaxAcceleration = 1600.f;
	Mv->BrakingDecelerationWalking = 1400.f;
	Mv->JumpZVelocity = 480.f;
	Mv->AirControl = 0.35f;
	Mv->MaxStepHeight = 45.f;
	Mv->SetWalkableFloorAngle(50.f);
	Mv->GetNavAgentPropertiesRef().bCanCrouch = true;
}

void ABasouCharacter::BeginPlay()
{
	Super::BeginPlay();
	SetArchetype(Archetype);
}

UBasouData* ABasouCharacter::Data() const { return UBasouData::Get(this); }

ABasouGameMode* ABasouCharacter::Mode() const
{
	return GetWorld() ? GetWorld()->GetAuthGameMode<ABasouGameMode>() : nullptr;
}

UBasouAnimInstance* ABasouCharacter::Anim() const { return Cast<UBasouAnimInstance>(GetMesh()->GetAnimInstance()); }

bool ABasouCharacter::IsAnimalId(FName Id)
{
	static const TSet<FName> Ids = { TEXT("boar"), TEXT("monkey"), TEXT("cat"), TEXT("dog"), TEXT("crow"), TEXT("egret"), TEXT("chicken"), TEXT("horse") };
	return Ids.Contains(Id);
}

void ABasouCharacter::SetArchetype(FName InArchetype)
{
	Archetype = InArchetype;
	UBasouData* D = Data();
	bAnimal = IsAnimalId(Archetype);
	if (bAnimal)
	{
		// 動物は骨の動きを使わず、体ごと弾ませて走らせる（BasouNpc 側）
		const bool bBig = Archetype == TEXT("boar") || Archetype == TEXT("horse");
		GetCapsuleComponent()->SetCapsuleSize(bBig ? 42.f : 24.f, bBig ? 46.f : 26.f);
		const float Half = GetCapsuleComponent()->GetUnscaledCapsuleHalfHeight();
		MeshRelLoc = FVector(0.0, 0.0, -Half);
		if (USkeletalMesh* Beast = D ? D->LoadCharacter(Archetype) : nullptr) { GetMesh()->SetSkeletalMesh(Beast); GetMesh()->SetRelativeLocation(MeshRelLoc); return; }
		UStaticMesh* Body = D ? D->LoadModel(Archetype) : nullptr;
		if (Body) { Placeholder->SetStaticMesh(Body); Placeholder->SetRelativeScale3D(FVector(1.0)); }
		else { Placeholder->SetRelativeScale3D(bBig ? FVector(0.6, 0.6, 0.6) : FVector(0.3, 0.3, 0.35)); }
		Placeholder->SetRelativeLocationAndRotation(Body ? MeshRelLoc : FVector::ZeroVector, MeshRelRot);
		Placeholder->SetVisibility(true);
		return;
	}
	FName Look = Archetype;
	USkeletalMesh* Sk = D ? D->LoadCharacter(Look) : nullptr;
	if (!Sk && D) { Look = TEXT("ume"); Sk = D->LoadCharacter(Look); }
	const uint32 Seed = DisplayName.IsEmpty() ? GetUniqueID() : GetTypeHash(DisplayName);
	if (Sk)
	{
		GetMesh()->SetSkeletalMesh(Sk);
		GetMesh()->SetAnimInstanceClass(UBasouAnimInstance::StaticClass());
		Placeholder->SetVisibility(false);
		const FBasouBodyMeta Body = D->BodyMeta(Look);
		const bool bHero = Look == TEXT("ume") || Look == TEXT("kiyo");
		const int32 V = Variant >= 0 ? Variant % Body.Variants : bHero ? 0 : static_cast<int32>(Seed % static_cast<uint32>(Body.Variants));
		const FName MatId(*FString::Printf(TEXT("M_Char_%s_v%d"), *Look.ToString(), V));
		if (UMaterialInterface* Mat = D->LoadMaterial(MatId))
		{
			for (int32 I = 0; I < GetMesh()->GetNumMaterials(); ++I) { GetMesh()->SetMaterial(I, Mat); }
		}
		HandMesh->SetRelativeLocationAndRotation(Body.GripPos, Body.GripRot);
	}
	else { Placeholder->SetVisibility(true); }

	if (UBasouAnimInstance* A = Anim())
	{
		TArray<FName> Gaits;
		// 遅い順。年寄りは小股で歩き、小走りになり、ウメたちは最後に猛然と走る（src/chars/character.js の STYLE と同じ）
		const bool bOld = Look == TEXT("ume") || Look == TEXT("jiji") || Look == TEXT("baba");
		if (bOld || Look == TEXT("kiyo"))
		{
			if (bOld) { Gaits.Add(TEXT("walk_old")); }
			Gaits.Add(TEXT("walk_old2"));
			Gaits.Add(TEXT("trot_old"));
			if (Look != TEXT("jiji")) { Gaits.Add(TEXT("run_mad")); }
		}
		else
		{
			Gaits.Add(TEXT("walk"));
			Gaits.Add(TEXT("run"));
			Gaits.Add(TEXT("sprint"));
		}
		A->SetBody(Look, Seed, Gaits);
		A->SetHolding(HandMesh->GetStaticMesh() != nullptr);
	}
}

float ABasouCharacter::PlayClip(FName Clip, float Fade, bool bLoop, float Rate, bool bUpper)
{
	UBasouAnimInstance* A = Anim();
	return A ? A->PlayAction(Clip, Fade, bLoop, Rate, bUpper) : 0.f;
}

void ABasouCharacter::StopClip(float Fade)
{
	if (UBasouAnimInstance* A = Anim()) { A->StopAction(Fade); }
}

void ABasouCharacter::HoldModel(FName ModelId)
{
	if (Held == ModelId) { return; }
	Held = ModelId;
	UBasouData* D = Data();
	UStaticMesh* Sm = (D && !ModelId.IsNone()) ? D->LoadModel(ModelId) : nullptr;
	HandMesh->SetStaticMesh(Sm);
	HandMesh->SetVisibility(Sm != nullptr);
	if (UBasouAnimInstance* A = Anim()) { A->SetHolding(Sm != nullptr); }
}

FVector ABasouCharacter::HandLocation() const
{
	return GetMesh()->GetBoneIndex(TEXT("hand_r")) != INDEX_NONE
		? GetMesh()->GetSocketLocation(TEXT("hand_r"))
		: GetActorLocation() + GetActorForwardVector() * 35.0 + FVector(0.0, 0.0, 30.0);
}

FVector ABasouCharacter::BodyLocation() const
{
	if (Vehicle) { return Vehicle->GetActorLocation(); }
	if (bRagdoll && GetMesh()->GetBoneIndex(TEXT("pelvis")) != INDEX_NONE) { return GetMesh()->GetSocketLocation(TEXT("pelvis")); }
	return GetActorLocation();
}

FVector ABasouCharacter::FeetLocation() const
{
	if (Vehicle) { return Vehicle->GetActorLocation(); }
	return GetActorLocation() - FVector(0.0, 0.0, GetCapsuleComponent()->GetScaledCapsuleHalfHeight());
}

void ABasouCharacter::FaceTo(const FVector& Target, float DeltaSeconds, float DegPerSec)
{
	const FVector D = (Target - GetActorLocation()).GetSafeNormal2D();
	if (D.IsNearlyZero()) { return; }
	const FRotator Want(0.0, BasouMath::YawOf(D), 0.0);
	SetActorRotation(FMath::RInterpConstantTo(GetActorRotation(), Want, DeltaSeconds, DegPerSec));
}

void ABasouCharacter::Stun(float Seconds)
{
	if (bDown || Vehicle) { return; }
	StunTime = FMath::Max(StunTime, Seconds);
	PlayClip(TEXT("stunned"), 0.12f, true);
}

void ABasouCharacter::ReceiveHit(const FBasouHit& Hit)
{
	if (bDown)
	{
		// 倒れている相手には押すだけ
		if (bRagdoll) { GetMesh()->AddImpulse(Hit.Dir * Hit.Force * 0.4, TEXT("pelvis"), true); }
		return;
	}
	if (Vehicle && Hit.Type != EBasouHitType::Blast) { return; }
	Hp -= Hit.Damage * (1.f - 0.5f * Toughness);
	if (ABasouGameMode* G = Mode())
	{
		if (ABasouFx* Fx = G->GetFx())
		{
			Fx->Burst(Hit.Type == EBasouHitType::Shot ? EBasouFx::Dust : EBasouFx::Sweat, Hit.Point.IsZero() ? GetActorLocation() + FVector(0.0, 0.0, 40.0) : Hit.Point, 1.f);
		}
	}
	const float Push = Hit.Force * (1.f - 0.6f * Toughness);
	if (Hp <= 0.f || Push > 650.f)
	{
		const bool bKo = Hp <= 0.f;
		KnockDown((Hit.Dir + FVector(0.0, 0.0, 0.45)).GetSafeNormal() * FMath::Clamp(Push, 250.f, 1800.f), (bKo ? 9.f : 2.2f) * DownScale);
		if (bKo) { OnDowned(Hit); }
		return;
	}
	LaunchCharacter(Hit.Dir * Push * 0.5 + FVector(0.0, 0.0, 60.0), true, false);
	PlayClip(TEXT("hit"), 0.05f);
	ActionTime = FMath::Max(ActionTime, 0.25f);
}

void ABasouCharacter::KnockDown(const FVector& Velocity, float Seconds)
{
	if (Vehicle) { Vehicle->Exit(this, true); }
	bDown = true;
	bSwim = false;
	Drift = FVector::ZeroVector;
	bGettingUp = false;
	DownTime = Seconds;
	RagdollAge = 0.f;
	StunTime = 0.f;
	ActionTime = 0.f;
	GetCharacterMovement()->StopMovementImmediately();
	GetCharacterMovement()->DisableMovement();
	GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	USkeletalMeshComponent* M = GetMesh();
	bRagdoll = M->GetSkeletalMeshAsset() != nullptr && M->GetPhysicsAsset() != nullptr;
	if (bRagdoll)
	{
		M->SetCollisionProfileName(TEXT("Ragdoll"));
		M->SetCollisionResponseToChannel(ECC_Camera, ECR_Ignore);
		M->SetSimulatePhysics(true);
		M->SetAllPhysicsLinearVelocity(Velocity);
	}
	else { PlayClip(TEXT("knockdown"), 0.08f); }
}

void ABasouCharacter::UpdateDown(float DeltaSeconds)
{
	DownTime -= DeltaSeconds;
	RagdollAge += DeltaSeconds;
	USkeletalMeshComponent* M = GetMesh();
	if (bRagdoll)
	{
		// 当たり判定の筒を、転がっている腰の位置に追従させる
		const FVector P = BodyLocation();
		UBasouData* D = Data();
		const FBasouWaterPoint W = D ? D->WaterAt(P) : FBasouWaterPoint();
		if (W.IsWet() && W.Kind != EBasouWater::Ditch)
		{
			// 気を失っていても沈まない。流れに運ばれる
			const FVector V = M->GetPhysicsLinearVelocity(TEXT("pelvis"));
			const double Sub = FMath::Clamp((W.Z - P.Z + 16.0) / 32.0, 0.0, 1.0);
			const FVector Push = (W.Flow - V) * (2.6 * Sub) + FVector(0.0, 0.0, 980.0 * 1.55 * Sub);
			if (Sub > 0.0) { M->AddForceToAllBodiesBelow(Push, TEXT("pelvis"), true, true); }
		}
		const double Ground = D ? D->SnapToGround(P).Z : P.Z;
		SetActorLocation(FVector(P.X, P.Y, FMath::Max(P.Z, Ground) + GetCapsuleComponent()->GetScaledCapsuleHalfHeight() * 0.5), false, nullptr, ETeleportType::TeleportPhysics);
		const bool bSettled = M->GetPhysicsLinearVelocity(TEXT("pelvis")).Size() < 60.0 || RagdollAge > 8.f;
		if (DownTime <= 0.f && bSettled) { GetUp(); }
	}
	else if (DownTime <= 0.f) { GetUp(); }
}

void ABasouCharacter::GetUp()
{
	if (!bDown) { return; }
	USkeletalMeshComponent* M = GetMesh();
	UBasouData* D = Data();
	const FVector P = BodyLocation();
	if (bRagdoll)
	{
		M->SetSimulatePhysics(false);
		M->SetCollisionProfileName(TEXT("CharacterMesh"));
		M->AttachToComponent(GetCapsuleComponent(), FAttachmentTransformRules::SnapToTargetNotIncludingScale);
		M->SetRelativeLocationAndRotation(MeshRelLoc, MeshRelRot);
	}
	FVector Ground = D ? D->SnapToGround(P) : P;
	// 深い水の中で気がついたら、底ではなく水面で起きて泳ぎだす
	double Surface = 0.0;
	const bool bDeep = D && D->WaterHeight(P, Surface) && Surface - Ground.Z > GetCapsuleComponent()->GetScaledCapsuleHalfHeight() * 1.31;
	if (bDeep) { Ground.Z = Surface - GetCapsuleComponent()->GetScaledCapsuleHalfHeight() * 1.4; }
	SetActorLocation(Ground + FVector(0.0, 0.0, GetCapsuleComponent()->GetScaledCapsuleHalfHeight() + 4.0), false, nullptr, ETeleportType::TeleportPhysics);
	GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	GetCharacterMovement()->SetMovementMode(MOVE_Walking);
	bDown = false;
	bRagdoll = false;
	if (Hp <= 0.f) { Hp = MaxHp * 0.6f; }
	if (bDeep) { ActionTime = 0.f; }
	else { ActionTime = FMath::Max(0.6f, PlayClip(TEXT("getup"), 0.05f) * 0.9f); }
}

void ABasouCharacter::SeatIn(ABasouVehicle* InVehicle, int32 Seat, const FVector& SeatPos, FName SitClip)
{
	Vehicle = InVehicle;
	bSwim = false;
	Wade = 0.f;
	Drift = FVector::ZeroVector;
	SeatIndex = Seat;
	StunTime = 0.f;
	ActionTime = 0.f;
	GetCharacterMovement()->StopMovementImmediately();
	GetCharacterMovement()->DisableMovement();
	GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	AttachToActor(InVehicle, FAttachmentTransformRules::SnapToTargetNotIncludingScale);
	SetSeatOffset(SeatPos);
	SetActorRelativeRotation(FRotator::ZeroRotator);
	HandMesh->SetVisibility(false);
	PlayClip(SitClip, 0.15f, true);
}

void ABasouCharacter::SetSeatOffset(const FVector& SeatPos)
{
	// 座席の点 = 座面。座る動きの座面の高さ（47cm）ぶん下げて足元を合わせる
	SetActorRelativeLocation(SeatPos + FVector(0.0, 0.0, GetCapsuleComponent()->GetScaledCapsuleHalfHeight() - 47.0));
}

void ABasouCharacter::Unseat(const FVector& At, double Yaw)
{
	DetachFromActor(FDetachmentTransformRules::KeepWorldTransform);
	Vehicle = nullptr;
	SeatIndex = INDEX_NONE;
	SetActorLocationAndRotation(At, FRotator(0.0, Yaw, 0.0), false, nullptr, ETeleportType::TeleportPhysics);
	GetCapsuleComponent()->SetCollisionEnabled(ECollisionEnabled::QueryAndPhysics);
	GetCharacterMovement()->SetMovementMode(MOVE_Falling);
	HandMesh->SetVisibility(HandMesh->GetStaticMesh() != nullptr);
	StopClip(0.2f);
}

// ───────────────────────── 水と足音 ─────────────────────────

float ABasouCharacter::WadeSlow() const { return 1.f - 0.5f * FMath::Clamp((Wade - 25.f) / 80.f, 0.f, 1.f); }

void ABasouCharacter::TickWater(float DeltaSeconds)
{
	UBasouData* D = Data();
	// 乾いた所にいる間は、ときどき調べるだけにする
	WaterWait -= DeltaSeconds;
	if (!D || bScripted || (!bSwim && Wade <= 0.f && Drift.IsNearlyZero() && WaterWait > 0.f && !IsPlayerControlled())) { return; }
	WaterWait = 0.12f;
	UCharacterMovementComponent* Mv = GetCharacterMovement();
	const FVector Feet = FeetLocation();
	const FBasouWaterPoint W = D->WaterAt(Feet);
	const double Depth = W.IsWet() ? W.Z - Feet.Z : 0.0;
	Wade = static_cast<float>(FMath::Max(0.0, Depth));
	ABasouGameMode* G = Mode();
	ABasouFx* Fx = G ? G->GetFx() : nullptr;

	// 背の高さ160cmの人で、深さ105cmから泳ぎ、85cmで足が着く
	const double Tall = GetCapsuleComponent()->GetScaledCapsuleHalfHeight() * 2.0;
	const bool bWas = bSwim;
	bSwim = Depth > Tall * (bWas ? 0.53 : 0.656);
	const FVector Surface(Feet.X, Feet.Y, W.Z);
	if (bSwim && !bWas)
	{
		const double Vz = Mv->Velocity.Z;
		if (Fx) { Fx->Burst(EBasouFx::Water, Surface, static_cast<float>(FMath::Clamp(-Vz / 600.0, 0.6, 2.0))); }
		if (G) { G->PlaySfx(TEXT("splash"), Surface, static_cast<float>(FMath::Clamp(-Vz / 800.0, 0.35, 1.0))); }
		if (Vz < -400.0) { Mv->Velocity.Z = Vz * 0.35; }
		if (IsCrouched()) { UnCrouch(false); }
		StepRun = 0.f;
	}
	else if (bWas && !bSwim)
	{
		if (Mv->IsFlying()) { Mv->SetMovementMode(MOVE_Falling); }
		StopClip(0.25f);
	}
	if (bSwim)
	{
		if (!Mv->IsFlying()) { Mv->SetMovementMode(MOVE_Flying); }
		Mv->MaxFlySpeed = SwimSpeed;
		Mv->BrakingDecelerationFlying = 500.f;
		// 頭が出る高さを保つ。波が来れば上下する
		const double Want = FMath::Clamp((W.Z - Tall * 0.7 - Feet.Z) * 3.5, -200.0, 240.0);
		Mv->Velocity.Z = Want + (Mv->Velocity.Z - Want) * FMath::Exp(-5.0 * DeltaSeconds);
		if (ActionTime <= 0.f && StunTime <= 0.f) { PlayClip(TEXT("swim"), 0.25f, true); }
		if (Mv->Velocity.Size2D() > 80.0)
		{
			StepRun += DeltaSeconds;
			if (StepRun > 0.35f) { StepRun = 0.f; if (Fx) { Fx->Burst(EBasouFx::Spray, Surface + GetActorForwardVector() * 35.0, 0.45f); } }
		}
	}

	// 流される
	const double Rate = W.Flow.Size2D();
	const double Hold = bSwim ? 0.85 : Depth > 30.0 ? FMath::Clamp((Depth - 35.0) / 70.0, 0.0, 1.0) * FMath::Clamp(Rate / 120.0, 0.0, 1.0) * 0.55 : 0.0;
	Drift += (W.Flow * Hold - Drift) * (1.0 - FMath::Exp(-4.0 * DeltaSeconds));
	if (Drift.SizeSquared() > 4.0) { AddActorWorldOffset(Drift * DeltaSeconds, true, nullptr, ETeleportType::None); }
	else if (Hold <= 0.0) { Drift = FVector::ZeroVector; }

	// 浅瀬を歩くしぶき
	const double Speed = Mv->Velocity.Size2D();
	if (!bSwim && Depth > 12.0 && Speed > 100.0 && Mv->IsMovingOnGround())
	{
		SprayWait -= DeltaSeconds;
		if (SprayWait <= 0.f)
		{
			SprayWait = static_cast<float>(62.0 / Speed);
			if (Fx) { Fx->Burst(EBasouFx::Spray, Surface + FVector(0.0, 0.0, 2.0), static_cast<float>(FMath::Clamp(Speed / 900.0, 0.2, 0.9)), GetActorForwardVector() * Speed * 0.35); }
		}
	}
}

void ABasouCharacter::TickSteps(float DeltaSeconds)
{
	const double Speed = GetVelocity().Size2D();
	if (bAnimal || bSwim || Speed < 60.0 || !GetCharacterMovement()->IsMovingOnGround()) { return; }
	const bool bMe = IsPlayerControlled();
	StepRun += static_cast<float>(Speed * DeltaSeconds);
	if (StepRun < (Speed > 550.0 ? 105.f : Speed > 200.0 ? 74.f : 56.f)) { return; }
	StepRun = 0.f;
	ABasouGameMode* G = Mode();
	const UBasouData* D = Data();
	if (!G || !D) { return; }
	const FVector Feet = FeetLocation();
	const ABasouCharacter* U = Cast<ABasouCharacter>(UGameplayStatics::GetPlayerPawn(this, 0));
	// ほかの人の足音は、すぐ近くだけ
	if (!bMe && (!U || FVector::Dist(U->BodyLocation(), Feet) > 1300.0)) { return; }
	const FBasouSurface& S = D->SurfaceAt(Feet);
	const bool bWet = Wade > 3.f || (S.Step == EBasouStep::Wet && D->WaterKind(Feet) != EBasouWater::Dry);
	const float Vol = (bMe ? 0.55f : 0.3f) * (IsCrouched() ? 0.35f : 1.f) * static_cast<float>(FMath::Clamp(0.4 + Speed / 900.0, 0.4, 1.2));
	const float Pitch = FMath::FRandRange(0.92f, 1.08f);
	if (bWet) { G->PlaySfx(TEXT("step_water"), Feet, Vol, Pitch); }
	else if (S.Step == EBasouStep::Hard) { G->PlaySfx(TEXT("step_hard"), Feet, Vol, Pitch); }
	else if (S.Step == EBasouStep::Gravel) { G->PlaySfx(TEXT("step_gravel"), Feet, Vol, Pitch); }
	else { G->PlaySfx(TEXT("step_soft"), Feet, Vol, Pitch); }
	if (bMe && Speed > 550.0 && !bWet && S.bDust)
	{
		if (ABasouFx* Fx = G->GetFx()) { Fx->Burst(EBasouFx::Dust, Feet + FVector(0.0, 0.0, 5.0), 0.42f); }
	}
}

void ABasouCharacter::FellOutOfWorld(const UDamageType& DmgType)
{
	// 奈落に落ちても消さずに道へ戻す
	UBasouData* D = Data();
	const FBasouRoadPoint R = D ? D->Roads.Nearest(GetActorLocation()) : FBasouRoadPoint();
	const FVector Back = D ? D->SnapToGround(R.Edge >= 0 ? R.Pos : D->SpawnPos) : FVector::ZeroVector;
	if (bDown) { GetUp(); }
	SetActorLocation(Back + FVector(0.0, 0.0, 120.0), false, nullptr, ETeleportType::TeleportPhysics);
	GetCharacterMovement()->StopMovementImmediately();
}

void ABasouCharacter::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	ActionTime = FMath::Max(0.f, ActionTime - DeltaSeconds);
	if (StunTime > 0.f)
	{
		StunTime -= DeltaSeconds;
		if (StunTime <= 0.f) { StopClip(0.2f); }
	}
	if (bDown) { UpdateDown(DeltaSeconds); }
	else if (!Vehicle && !IsHidden()) { TickWater(DeltaSeconds); TickSteps(DeltaSeconds); }

	if (UBasouAnimInstance* A = Anim())
	{
		const FVector V = GetVelocity();
		const bool bAir = !Vehicle && !bDown && GetCharacterMovement()->IsFalling();
		A->SetLocomotion(Vehicle ? 0.f : static_cast<float>(V.Size2D()), IsCrouched(), bAir, static_cast<float>(V.Z));
	}
}
