#include "BasouPlayer.h"
#include "Basou.h"
#include "BasouAnimInstance.h"
#include "BasouData.h"
#include "BasouFx.h"
#include "BasouGameInstance.h"
#include "BasouGameMode.h"
#include "BasouNpc.h"
#include "BasouPolice.h"
#include "BasouVehicle.h"
#include "BasouWorldActors.h"
#include "Camera/CameraComponent.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Components/CapsuleComponent.h"
#include "Components/SkeletalMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "GameFramework/CharacterMovementComponent.h"
#include "GameFramework/PlayerController.h"
#include "GameFramework/SpringArmComponent.h"

ABasouPlayer::ABasouPlayer()
{
	Archetype = TEXT("ume");
	DisplayName = TEXT("ウメ");
	MaxHp = 120.f;
	Hp = 120.f;

	Arm = CreateDefaultSubobject<USpringArmComponent>(TEXT("Arm"));
	Arm->SetupAttachment(GetCapsuleComponent());
	Arm->TargetArmLength = 330.f;
	Arm->bUsePawnControlRotation = true;
	Arm->bEnableCameraLag = true;
	Arm->CameraLagSpeed = 14.f;
	Arm->ProbeSize = 14.f;
	Camera = CreateDefaultSubobject<UCameraComponent>(TEXT("Camera"));
	Camera->SetupAttachment(Arm, USpringArmComponent::SocketName);
	Camera->SetFieldOfView(72.f);
}

void ABasouPlayer::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(3000);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (GI)
	{
		if (GI->bLoaded) { Hp = FMath::Clamp(GI->State->Hp, 20.f, MaxHp); }
		if (GI->State->Weapons.Num() > 0) { Weapon = GI->State->Weapons[0]; }
	}
	EquipModel();
}

// ── 武器 ───────────────────────────────────────────────

const FBasouWeaponDef* ABasouPlayer::CurrentWeaponDef() const
{
	const UBasouData* D = Data();
	return D ? D->FindWeapon(Weapon) : nullptr;
}

int32 ABasouPlayer::AmmoOf(FName Id) const
{
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const int32* N = GI ? GI->State->Ammo.Find(Id) : nullptr;
	return N ? *N : 0;
}

void ABasouPlayer::GiveWeapon(FName Id, int32 Ammo, bool bSelect)
{
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const UBasouData* D = Data();
	const FBasouWeaponDef* W = D ? D->FindWeapon(Id) : nullptr;
	if (!GI || !W) { return; }
	GI->State->Weapons.AddUnique(Id);
	// スロット順に並べておく
	GI->State->Weapons.Sort([D](const FName& A, const FName& B)
	{
		return D->WeaponOrder.IndexOfByKey(A) < D->WeaponOrder.IndexOfByKey(B);
	});
	if (W->UsesAmmo())
	{
		const int32 Add = Ammo > 0 ? Ammo : W->Ammo;
		GI->State->Ammo.Add(Id, FMath::Min(FMath::Max(W->MaxAmmo, Add), AmmoOf(Id) + Add));
	}
	if (bSelect) { Weapon = Id; MagLeft = 0; Combo = 0; EquipModel(); }
}

void ABasouPlayer::EquipModel()
{
	const FBasouWeaponDef* W = CurrentWeaponDef();
	HoldModel(W ? W->Model : NAME_None);
}

void ABasouPlayer::CycleWeapon(int32 Step)
{
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (!GI || GI->State->Weapons.Num() == 0 || ReloadTime > 0.f) { return; }
	const TArray<FName>& L = GI->State->Weapons;
	const int32 At = FMath::Max(0, L.IndexOfByKey(Weapon));
	Weapon = L[(At + Step + L.Num()) % L.Num()];
	MagLeft = 0;
	Combo = 0;
	EquipModel();
	if (ABasouGameMode* G = Mode()) { G->PlayUi(TEXT("select"), 0.4f); }
}

void ABasouPlayer::SelectSlot(int32 Slot)
{
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const UBasouData* D = Data();
	if (!GI || !D || ReloadTime > 0.f) { return; }
	// 同じ番号に複数あれば、押すたびに順番に切り替わる
	TArray<FName> Same;
	for (const FName& Id : GI->State->Weapons) { const FBasouWeaponDef* W = D->FindWeapon(Id); if (W && W->Slot == Slot) { Same.Add(Id); } }
	if (Same.Num() == 0) { return; }
	const int32 At = Same.IndexOfByKey(Weapon);
	Weapon = Same[(At + 1) % Same.Num()];
	MagLeft = 0;
	Combo = 0;
	EquipModel();
}

void ABasouPlayer::DropWeapon()
{
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (!GI || Weapon == TEXT("fist") || Vehicle) { return; }
	GI->State->Weapons.Remove(Weapon);
	if (const FBasouWeaponDef* W = CurrentWeaponDef())
	{
		if (ABasouPickup* P = GetWorld()->SpawnActor<ABasouPickup>(ABasouPickup::StaticClass(), FTransform(GetActorLocation() + GetActorForwardVector() * 160.0 - FVector(0.0, 0.0, 40.0))))
		{
			P->Setup(W->Model, TEXT("weapon"), Weapon, 1.f, true);
		}
	}
	Weapon = TEXT("fist");
	EquipModel();
}

FVector ABasouPlayer::ViewDir() const { return GetControlRotation().Vector(); }

FVector ABasouPlayer::AimPoint() const
{
	const FVector From = Camera->GetComponentLocation();
	const FVector To = From + ViewDir() * 9000.0;
	FCollisionQueryParams Params(FName(TEXT("BasouAim")), true);
	Params.AddIgnoredActor(this);
	if (Vehicle) { Params.AddIgnoredActor(Vehicle.Get()); }
	FHitResult Hit;
	const double Back = FVector::Dist(From, GetActorLocation());
	// カメラと本人の間にある物は無視する
	if (GetWorld()->LineTraceSingleByChannel(Hit, From + ViewDir() * Back, To, ECC_Visibility, Params)) { return Hit.ImpactPoint; }
	return To;
}

void ABasouPlayer::SetAttack(bool bOn)
{
	bAttackHeld = bOn && bControl;
	if (bAttackHeld) { if (Cool > 0.f || StrikeTime >= 0.f) { bQueued = true; } else { StartAttack(); } }
}

void ABasouPlayer::StartAttack()
{
	bQueued = false;
	const FBasouWeaponDef* W = CurrentWeaponDef();
	if (!W || bDown || StunTime > 0.f || !bControl || ReloadTime > 0.f || bSwim || ClimbTime >= 0.f) { return; }
	if (Vehicle && W->Kind == TEXT("melee")) { return; }
	SinceAttack = 0.f;
	if (W->Kind == TEXT("melee"))
	{
		if (W->Combo.Num() == 0) { return; }
		if (ComboTime <= 0.f) { Combo = 0; }
		const FBasouCombo& C = W->Combo[Combo % W->Combo.Num()];
		StrikeTime = C.At;
		Cool = C.Dur;
		ComboTime = C.Dur + 0.45f;
		PlayClip(C.Clip, 0.06f);
		ActionTime = C.Dur * 0.8f;
		// いちばん近い相手の方へ体を向けて踏み込む
		const ABasouGameMode* G = Mode();
		ABasouCharacter* Best = nullptr;
		double BestScore = 330.0;
		if (G)
		{
			for (ABasouCharacter* O : G->GetCharacters())
			{
				if (!IsValid(O) || O == this || O->IsDown() || O->GetVehicle() || O->IsHidden()) { continue; }
				const FVector To = O->GetActorLocation() - GetActorLocation();
				const double Dot = FVector::DotProduct(To.GetSafeNormal2D(), ViewDir().GetSafeNormal2D());
				const double S = To.Size2D() * (1.6 - Dot * 0.6);
				if (S < BestScore && FMath::Abs(To.Z) < 160.0) { BestScore = S; Best = O; }
			}
		}
		if (Best) { FaceTo(Best->GetActorLocation(), 1.f, 900.f); }
		else if (!MoveInput.IsNearlyZero() || bAim) { SetActorRotation(FRotator(0.0, GetControlRotation().Yaw, 0.0)); }
		LaunchCharacter(GetActorForwardVector() * 190.0, true, false);
		if (ABasouGameMode* Gm = Mode()) { Gm->PlaySfx(TEXT("swing"), GetActorLocation(), 0.5f, Rng.FRandRange(0.9f, 1.1f)); }
		return;
	}
	if (W->UsesAmmo() && AmmoOf(Weapon) <= 0)
	{
		Cool = 0.35f;
		if (ABasouGameMode* G = Mode()) { G->PlayUi(TEXT("empty"), 0.6f); }
		return;
	}
	if (W->Mag > 0 && W->Reload > 0.0 && MagLeft <= 0)
	{
		if (W->Id == Weapon && ReloadTime <= 0.f && MagLeft == 0) { MagLeft = FMath::Min(W->Mag, AmmoOf(Weapon)); }
	}
	if (!Vehicle) { SetActorRotation(FRotator(0.0, GetControlRotation().Yaw, 0.0)); }
	Cool = static_cast<float>(W->Cool);
	PlayClip(W->Clip, 0.05f, false, 1.f, true);
	if (W->Kind == TEXT("gun")) { FireGun(*W); }
	else { ThrowWeapon(*W); }
	if (W->UsesAmmo())
	{
		if (UBasouGameInstance* GI = UBasouGameInstance::Get(this)) { GI->State->Ammo.Add(Weapon, AmmoOf(Weapon) - 1); }
	}
	if (W->Mag > 0 && W->Reload > 0.0)
	{
		--MagLeft;
		if (MagLeft <= 0 && AmmoOf(Weapon) > 0) { Reload(); }
	}
}

void ABasouPlayer::Reload()
{
	const FBasouWeaponDef* W = CurrentWeaponDef();
	if (!W || W->Reload <= 0.0 || ReloadTime > 0.f || MagLeft >= W->Mag || AmmoOf(Weapon) <= 0) { return; }
	ReloadTime = static_cast<float>(W->Reload);
	PlayClip(TEXT("reload"), 0.1f, false, 1.f, true);
	if (ABasouGameMode* G = Mode()) { G->PlaySfx(TEXT("reload"), GetActorLocation(), 0.6f); }
}

void ABasouPlayer::MeleeHit()
{
	const FBasouWeaponDef* W = CurrentWeaponDef();
	ABasouGameMode* G = Mode();
	if (!W || !G || W->Combo.Num() == 0) { return; }
	const FBasouCombo& C = W->Combo[Combo % W->Combo.Num()];
	++Combo;
	const FVector Me = GetActorLocation();
	const FVector Fwd = GetActorForwardVector();
	const double Reach = W->Range * 100.0 + 45.0;
	const double CosArc = FMath::Cos(FMath::DegreesToRadians(W->Arc * 0.5));
	bool bAny = false;
	FBasouHit H;
	H.Damage = C.Dmg;
	H.Force = C.Force * 100.f;
	H.From = this;
	H.Weapon = Weapon;
	const TArray<TObjectPtr<ABasouCharacter>> Cs = G->GetCharacters();
	for (ABasouCharacter* O : Cs)
	{
		if (!IsValid(O) || O == this || O->IsHidden()) { continue; }
		const FVector To = O->BodyLocation() - Me;
		if (To.Size2D() > Reach || FMath::Abs(To.Z) > 150.0) { continue; }
		if (To.Size2D() > 40.0 && FVector::DotProduct(To.GetSafeNormal2D(), Fwd) < CosArc) { continue; }
		H.Dir = To.GetSafeNormal2D();
		H.Point = O->BodyLocation() + FVector(0.0, 0.0, 30.0);
		O->ReceiveHit(H);
		bAny = true;
		const ABasouNpc* N = Cast<ABasouNpc>(O);
		if (N && N->Faction != TEXT("enemy") && !N->IsAnimal() && !N->IsDown()) { G->ReportCrime(N->IsPolice() ? TEXT("police") : TEXT("assault"), O->GetActorLocation(), N->IsPolice() ? 4 : 2); }
	}
	// 車と小物
	TArray<FHitResult> Hits;
	FCollisionQueryParams Params(FName(TEXT("BasouMelee")), false);
	Params.AddIgnoredActor(this);
	FCollisionObjectQueryParams Obj(ECC_WorldDynamic);
	Obj.AddObjectTypesToQuery(ECC_WorldStatic);
	Obj.AddObjectTypesToQuery(ECC_Vehicle);
	Obj.AddObjectTypesToQuery(ECC_PhysicsBody);
	GetWorld()->SweepMultiByObjectType(Hits, Me, Me + Fwd * (Reach - 20.0), FQuat::Identity, Obj, FCollisionShape::MakeSphere(45.f), Params);
	TSet<AActor*> Done;
	for (const FHitResult& R : Hits)
	{
		AActor* A = R.GetActor();
		if (!A) { continue; }
		if (ABasouInstanceGroup* Group = Cast<ABasouInstanceGroup>(A))
		{
			if (Group->Knock(R.Item, Fwd * H.Force * 0.6 + FVector(0.0, 0.0, 150.0), H.Force)) { bAny = true; G->ReportCrime(TEXT("property"), R.ImpactPoint, 1); }
		}
		else if (ABasouTarget* T = Cast<ABasouTarget>(A))
		{
			if (Done.Contains(T)) { continue; }
			Done.Add(T);
			T->ReceiveHit(H);
			bAny = true;
		}
		else if (ABasouVehicle* V = Cast<ABasouVehicle>(A))
		{
			if (Done.Contains(V)) { continue; }
			Done.Add(V);
			H.Dir = Fwd;
			H.Point = R.ImpactPoint;
			V->ReceiveHit(H);
			bAny = true;
			if (V->GetDriver()) { G->ReportCrime(TEXT("property"), R.ImpactPoint, 1); }
		}
	}
	if (bAny)
	{
		G->PlaySfx(TEXT("hit"), Me, 0.9f, Rng.FRandRange(0.88f, 1.12f));
		AddShake(C.Force > 9.f ? 0.4f : 0.18f);
	}
}

void ABasouPlayer::FireGun(const FBasouWeaponDef& W)
{
	ABasouGameMode* G = Mode();
	if (!G) { return; }
	const FVector Muzzle = HandLocation() + ViewDir() * 45.0;
	const FVector Base = (AimPoint() - Muzzle).GetSafeNormal();
	const double Spread = W.Spread * (bAim ? 0.55 : 1.4);
	G->PlaySfx(W.Id == TEXT("shotgun") ? TEXT("shotgun") : TEXT("airgun"), Muzzle, 1.f);
	if (ABasouFx* Fx = G->GetFx()) { Fx->Burst(EBasouFx::Spark, Muzzle, 0.6f); Fx->Burst(EBasouFx::Smoke, Muzzle, 0.35f); }
	TMap<AActor*, int32> Struck;
	for (int32 I = 0; I < FMath::Max(1, W.Pellets); ++I)
	{
		const FVector Dir = Rng.VRandCone(Base, static_cast<float>(FMath::DegreesToRadians(Spread)));
		FHitResult Hit;
		FCollisionQueryParams Params(FName(TEXT("BasouShot")), true);
		Params.AddIgnoredActor(this);
		if (Vehicle) { Params.AddIgnoredActor(Vehicle.Get()); }
		const FVector End = Muzzle + Dir * W.Range * 100.0;
		// 人の体はカプセル（Pawn）に当てる
		FCollisionObjectQueryParams Obj(ECC_WorldStatic);
		Obj.AddObjectTypesToQuery(ECC_WorldDynamic);
		Obj.AddObjectTypesToQuery(ECC_Pawn);
		Obj.AddObjectTypesToQuery(ECC_Vehicle);
		Obj.AddObjectTypesToQuery(ECC_PhysicsBody);
		const bool bHit = GetWorld()->LineTraceSingleByObjectType(Hit, Muzzle, End, Obj, Params);
		if (ABasouFx* Fx = G->GetFx()) { Fx->Tracer(Muzzle, bHit ? Hit.ImpactPoint : End); if (bHit) { Fx->Burst(EBasouFx::Dust, Hit.ImpactPoint, 0.4f); } }
		if (!bHit || !Hit.GetActor()) { continue; }
		if (ABasouInstanceGroup* Group = Cast<ABasouInstanceGroup>(Hit.GetActor())) { Group->Knock(Hit.Item, Dir * 500.0, 900.0); continue; }
		int32& N = Struck.FindOrAdd(Hit.GetActor());
		++N;
		FBasouHit H;
		H.Damage = static_cast<float>(W.Dmg);
		H.Dir = Dir;
		// 散弾は最初の数粒だけ押す（まとめて飛びすぎないように）
		H.Force = static_cast<float>(W.Force * 100.0) * (N == 1 ? 0.7f : 0.12f);
		H.Point = Hit.ImpactPoint;
		H.From = this;
		H.Weapon = W.Id;
		H.Type = EBasouHitType::Shot;
		G->ApplyHit(Hit.GetActor(), H);
	}
	AddShake(W.Id == TEXT("shotgun") ? 0.5f : 0.15f);
	G->ReportCrime(TEXT("shoot"), GetActorLocation(), Struck.Num() > 0 ? 4 : 2);
}

void ABasouPlayer::ThrowWeapon(const FBasouWeaponDef& W)
{
	ABasouGameMode* G = Mode();
	if (!G) { return; }
	const FVector From = BodyLocation() + FVector(0.0, 0.0, Vehicle ? 150.0 : 55.0) + ViewDir().GetSafeNormal2D() * 55.0;
	FVector V = (AimPoint() - From).GetSafeNormal() * W.Speed * 100.0;
	if (W.Kind != TEXT("rocket")) { V.Z += 140.0; }
	if (Vehicle) { V += Vehicle->GetVelocity(); }
	if (ABasouProjectile* P = GetWorld()->SpawnActor<ABasouProjectile>(ABasouProjectile::StaticClass(), FTransform(V.Rotation(), From))) { P->Launch(this, W.Id, V); }
	G->PlaySfx(W.Kind == TEXT("rocket") ? TEXT("rocket") : TEXT("throw"), From, 0.9f);
	if (W.Kind == TEXT("rocket"))
	{
		if (ABasouFx* Fx = G->GetFx()) { Fx->Burst(EBasouFx::Smoke, From, 0.8f); }
		AddShake(0.3f);
		G->ReportCrime(TEXT("shoot"), GetActorLocation(), 3);
	}
}

void ABasouPlayer::TickAttack(float DeltaSeconds)
{
	SinceAttack += DeltaSeconds;
	Cool = FMath::Max(0.f, Cool - DeltaSeconds);
	ComboTime = FMath::Max(0.f, ComboTime - DeltaSeconds);
	if (ReloadTime > 0.f)
	{
		ReloadTime -= DeltaSeconds;
		if (ReloadTime <= 0.f) { if (const FBasouWeaponDef* W = CurrentWeaponDef()) { MagLeft = FMath::Min(W->Mag, AmmoOf(Weapon)); } }
	}
	if (StrikeTime >= 0.f)
	{
		StrikeTime -= DeltaSeconds;
		if (StrikeTime < 0.f && !bDown) { MeleeHit(); }
	}
	if (Cool <= 0.f && StrikeTime < 0.f && bQueued) { StartAttack(); }
	else if (Cool <= 0.f && bAttackHeld)
	{
		const FBasouWeaponDef* W = CurrentWeaponDef();
		if (W && W->Kind == TEXT("gun") && W->Reload <= 0.0) { StartAttack(); }
	}
}

// ── 移動 ───────────────────────────────────────────────

void ABasouPlayer::SetControl(bool bOn)
{
	bControl = bOn;
	if (!bOn) { MoveInput = FVector2D::ZeroVector; bAttackHeld = false; bQueued = false; bSprint = false; bAim = false; bHandbrake = false; }
}

void ABasouPlayer::AddLook(const FVector2D& Degrees)
{
	if (Degrees.IsNearlyZero()) { return; }
	LookIdle = 0.f;
	FRotator R = GetControlRotation();
	R.Yaw += Degrees.X;
	R.Pitch = FMath::Clamp(FRotator::NormalizeAxis(R.Pitch + Degrees.Y), -65.0, 55.0);
	R.Roll = 0.0;
	if (AController* C = GetController()) { C->SetControlRotation(R); }
}

void ABasouPlayer::PressJump()
{
	if (!bControl) { return; }
	if (Vehicle)
	{
		bHandbrake = true;
		if (SeatIndex == 0 && Vehicle->GetDef().Style == TEXT("horse")) { Vehicle->Jump(); }
		return;
	}
	if (bDown || StunTime > 0.f || ClimbTime >= 0.f) { return; }
	if (bSwim) { ClimbOut(); return; }
	if (IsCrouched()) { UnCrouch(false); return; }
	if (GetCharacterMovement()->IsMovingOnGround() && Stamina > 6.f)
	{
		Stamina -= 6.f;
		Super::Jump();
		if (ABasouGameMode* G = Mode()) { G->PlaySfx(TEXT("jump"), GetActorLocation(), 0.4f); }
	}
}

void ABasouPlayer::PressCrouch()
{
	if (!bControl || Vehicle || bDown || bSwim) { return; }
	if (IsCrouched()) { UnCrouch(false); } else { Crouch(false); }
}

void ABasouPlayer::Dodge()
{
	if (!bControl || Vehicle || IsBusy() || DodgeCool > 0.f || Stamina < 12.f || !GetCharacterMovement()->IsMovingOnGround()) { return; }
	Stamina -= 12.f;
	DodgeCool = 0.7f;
	const FRotator Y(0.0, GetControlRotation().Yaw, 0.0);
	FVector Dir = Y.RotateVector(FVector(MoveInput.Y, MoveInput.X, 0.0)).GetSafeNormal2D();
	if (Dir.IsNearlyZero()) { Dir = -GetActorForwardVector(); }
	else { SetActorRotation(Dir.Rotation()); }
	LaunchCharacter(Dir * 720.0 + FVector(0.0, 0.0, 120.0), true, true);
	PlayClip(TEXT("roll"), 0.06f);
	ActionTime = 0.45f;
}

void ABasouPlayer::Taunt()
{
	if (!bControl || Vehicle || IsBusy() || bSwim) { return; }
	static const TCHAR* Clips[] = { TEXT("cheer"), TEXT("dance"), TEXT("bow") };
	static const TCHAR* Lines[] = { TEXT("まだまだ[[若い]]もんには負けないよ。"), TEXT("腰？　[[これが定位置]]だよ。"), TEXT("年金の[[底力]]、見せてやろうか。"), TEXT("八十二年、[[負けた覚え]]がない。忘れただけかもしれない。") };
	PlayClip(Clips[Rng.RandRange(0, 2)], 0.15f);
	ActionTime = 1.4f;
	if (ABasouGameMode* G = Mode()) { G->Say(TEXT("ウメ"), Lines[Rng.RandRange(0, 3)]); }
}

void ABasouPlayer::SetHornHeld(bool bOn) { if (Vehicle && SeatIndex == 0) { Vehicle->SetHorn(bOn && bControl); } }

void ABasouPlayer::EnterExit()
{
	ABasouGameMode* G = Mode();
	if (!G || !bControl || bDown || StunTime > 0.f || ClimbTime >= 0.f) { return; }
	if (Vehicle)
	{
		Vehicle->SetHorn(false);
		Vehicle->Exit(this, false);
		return;
	}
	ABasouVehicle* V = G->NearestVehicle(GetActorLocation(), 330.0, true);
	if (!V) { return; }
	if (IsCrouched()) { UnCrouch(false); }
	const bool bMission = V->bPersistent && !V->bIsPolice;
	if (V->GetDriver())
	{
		if (FMath::Abs(V->ForwardSpeed()) > 900.f) { return; }
		// 運転手には降りてもらう
		V->EjectDriver();
		G->ReportCrime(TEXT("carjack"), GetActorLocation(), 3);
		G->Say(TEXT("ウメ"), Rng.FRand() < 0.5f ? TEXT("ちょっと[[借りる]]よ。返すとは言ってない。") : TEXT("病院だよ。[[急患]]だよ。わたしじゃないけどね。"));
	}
	else if (!V->bUsedByPlayer && !bMission) { G->ReportCrime(TEXT("theft"), GetActorLocation(), V->bIsPolice ? 4 : 1); }
	if (V->Enter(this, 0))
	{
		V->bUsedByPlayer = true;
		V->DriveStop();
		V->SetControls(0.f, 0.f, 0.f, false, false);
		G->PlaySfx(TEXT("door"), GetActorLocation(), 0.7f);
	}
}

bool ABasouPlayer::IsHiding() const
{
	return IsCrouched() && !Vehicle && GetVelocity().Size2D() < 130.0 && SinceAttack > 4.f;
}

void ABasouPlayer::TickMove(float DeltaSeconds)
{
	UCharacterMovementComponent* Mv = GetCharacterMovement();
	const bool bMoving = MoveInput.SizeSquared() > 0.02 && bControl;
	const bool bCanSprint = bSprint && bMoving && !bWinded && !IsCrouched() && !bAim;
	Mv->MaxWalkSpeed = bCanSprint ? 720.f : bAim ? 190.f : 380.f * static_cast<float>(FMath::Clamp(MoveInput.Size(), 0.35, 1.0));
	Mv->MaxWalkSpeedCrouched = 150.f;
	Mv->bOrientRotationToMovement = !bAim;
	Mv->bUseControllerDesiredRotation = bAim;
	if (bCanSprint && (bSwim || Mv->IsMovingOnGround())) { Stamina = FMath::Max(0.f, Stamina - (bSwim ? 8.5f : 11.f) * DeltaSeconds); if (Stamina <= 0.f) { bWinded = true; } }
	else if (SinceAttack > 0.8f) { Stamina = FMath::Min(100.f, Stamina + (bMoving ? 10.f : 17.f) * DeltaSeconds); }
	if (bWinded && Stamina > 28.f) { bWinded = false; }
	if (bMoving && !IsBusy())
	{
		const FRotator Y(0.0, GetControlRotation().Yaw, 0.0);
		AddMovementInput(Y.RotateVector(FVector(MoveInput.Y, MoveInput.X, 0.0)), 1.f);
	}
	// 水は重い。泳ぎと流されるのは ABasouCharacter::TickWater
	SwimSpeed = bCanSprint ? 285.f : 190.f;
	Mv->MaxWalkSpeed *= WadeSlow();
	Mv->MaxWalkSpeedCrouched *= WadeSlow();
	// 沖へ出過ぎると、波に押し戻される
	FarSeaWait -= DeltaSeconds;
	const UBasouData* D = Data();
	const FVector Here = GetActorLocation();
	if (D && bSwim && FarSeaWait <= 0.f && FMath::Max(Here.Y, FMath::Abs(Here.X)) > D->WorldHalf() - 2800.0)
	{
		FarSeaWait = 14.f;
		if (ABasouGameMode* G = Mode()) { G->Say(TEXT("ウメ"), Rng.FRand() < 0.5f ? TEXT("沖はだめだ。[[波に戻される]]。") : TEXT("この先は[[海の縄張り]]だ。帰るぞ。")); }
	}
}

bool ABasouPlayer::ClimbOut()
{
	const FVector Feet = FeetLocation();
	const FVector Fwd = GetActorForwardVector().GetSafeNormal2D();
	FCollisionQueryParams Params(FName(TEXT("BasouClimb")), false);
	Params.AddIgnoredActor(this);
	for (const double Reach : { 60.0, 95.0 })
	{
		// 上から下へ線を落とし、足を乗せられる平らな所を探す
		const FVector Top = Feet + Fwd * Reach + FVector(0.0, 0.0, 215.0);
		FHitResult Hit;
		if (!GetWorld()->LineTraceSingleByChannel(Hit, Top, Top - FVector(0.0, 0.0, 180.0), ECC_Pawn, Params) || Hit.ImpactNormal.Z < 0.64) { continue; }
		const FVector To = Hit.ImpactPoint + FVector(0.0, 0.0, GetCapsuleComponent()->GetScaledCapsuleHalfHeight() + 4.0);
		if (GetWorld()->OverlapBlockingTestByChannel(To, FQuat::Identity, ECC_Pawn, FCollisionShape::MakeCapsule(28.f, 76.f), Params)) { continue; }
		ClimbFrom = GetActorLocation();
		ClimbTo = To;
		ClimbTime = 0.f;
		bScripted = true;
		GetCharacterMovement()->StopMovementImmediately();
		GetCharacterMovement()->DisableMovement();
		ActionTime = 0.8f;
		PlayClip(TEXT("mantle"), 0.1f);
		if (ABasouGameMode* G = Mode()) { G->PlaySfx(TEXT("jump"), GetActorLocation(), 0.5f); }
		return true;
	}
	return false;
}

void ABasouPlayer::TickClimb(float DeltaSeconds)
{
	ClimbTime += DeltaSeconds;
	const double T = FMath::Clamp(static_cast<double>(ClimbTime) / 0.72, 0.0, 1.0);
	// 先に体を引き上げ、あとから前へ乗り出す
	const double Up = FMath::Clamp(T / 0.7, 0.0, 1.0);
	const double On = FMath::Clamp((T - 0.45) / 0.55, 0.0, 1.0);
	FVector P = FMath::Lerp(ClimbFrom, ClimbTo, On * On * (3.0 - 2.0 * On));
	P.Z = FMath::Lerp(ClimbFrom.Z, ClimbTo.Z, Up * Up * (3.0 - 2.0 * Up));
	SetActorLocation(P, false, nullptr, ETeleportType::TeleportPhysics);
	if (T >= 1.0) { ClimbTime = -1.f; bScripted = false; GetCharacterMovement()->SetMovementMode(MOVE_Falling); }
}

void ABasouPlayer::TickDrive(float DeltaSeconds)
{
	if (SeatIndex != 0) { return; }
	const FBasouVehicleDef& V = Vehicle->GetDef();
	const float Fwd = static_cast<float>(MoveInput.Y);
	float Throttle = 0.f;
	float Brake = 0.f;
	if (bControl)
	{
		// 前進中に後ろ入力 = ブレーキ、止まってから = 後退
		if (Fwd >= 0.f) { Throttle = Vehicle->ForwardSpeed() < -120.f ? 0.f : Fwd; Brake = Vehicle->ForwardSpeed() < -120.f ? Fwd : 0.f; }
		else if (Vehicle->ForwardSpeed() > 120.f) { Brake = -Fwd; }
		else { Throttle = Fwd; }
	}
	else { Brake = 1.f; }
	bool bBoost = bSprint && bControl && Throttle > 0.1f;
	if (bBoost && V.BoostStamina > 0.0)
	{
		if (bWinded) { bBoost = false; }
		else { Stamina = FMath::Max(0.f, Stamina - static_cast<float>(V.BoostStamina) * DeltaSeconds); if (Stamina <= 0.f) { bWinded = true; } }
	}
	else { Stamina = FMath::Min(100.f, Stamina + 12.f * DeltaSeconds); }
	if (bWinded && Stamina > 28.f) { bWinded = false; }
	Vehicle->SetControls(Throttle, Brake, static_cast<float>(MoveInput.X), bHandbrake, bBoost);
}

void ABasouPlayer::TickCamera(float DeltaSeconds)
{
	LookIdle += DeltaSeconds;
	float Len = 330.f;
	FVector Socket(0.0, 45.0, 30.0);
	FVector Target(0.0, 0.0, 45.0);
	float Fov = 72.f;
	if (Vehicle)
	{
		const FBasouVehicleDef& V = Vehicle->GetDef();
		Len = static_cast<float>(V.CamDist * 100.0);
		Socket = FVector::ZeroVector;
		Target = FVector(0.0, 0.0, V.CamHeight * 55.0);
		const float K = FMath::Clamp(FMath::Abs(Vehicle->ForwardSpeed()) / 3000.f, 0.f, 1.f);
		Fov = 74.f + 14.f * K;
		Len += 90.f * K;
		// しばらく視点を触らなければ、車の後ろへ回り込む
		if (LookIdle > 1.2f && FMath::Abs(Vehicle->ForwardSpeed()) > 250.f)
		{
			FRotator R = GetControlRotation();
			const double Want = Vehicle->GetActorRotation().Yaw + (Vehicle->ForwardSpeed() < -250.f ? 180.0 : 0.0);
			R.Yaw += FRotator::NormalizeAxis(Want - R.Yaw) * FMath::Min(1.f, 2.4f * DeltaSeconds);
			R.Pitch += FRotator::NormalizeAxis(-9.0 - R.Pitch) * FMath::Min(1.f, 1.6f * DeltaSeconds);
			if (AController* C = GetController()) { C->SetControlRotation(R); }
		}
	}
	else if (bAim && !bDown) { Len = 170.f; Socket = FVector(0.0, 62.0, 34.0); Fov = 58.f; }
	else if (bDown) { Len = 420.f; Target = FVector(0.0, 0.0, 60.0); }
	else if (bSprint && GetVelocity().Size2D() > 500.0) { Fov = 79.f; }
	// カメラが水にもぐらないように、水面の上へ持ち上げる
	const UBasouData* D = Data();
	const FVector Cam = Camera->GetComponentLocation();
	double Water = 0.0;
	const double Need = D && D->WaterHeight(Cam, Water) ? CamLift + Water + 25.0 - Cam.Z : 0.0;
	CamLift = FMath::FInterpTo(CamLift, static_cast<float>(FMath::Clamp(Need, 0.0, 220.0)), DeltaSeconds, 6.f);
	Target.Z += CamLift;
	Arm->TargetArmLength = FMath::FInterpTo(Arm->TargetArmLength, Len, DeltaSeconds, 7.f);
	Arm->SocketOffset = FMath::VInterpTo(Arm->SocketOffset, Socket, DeltaSeconds, 8.f);
	Arm->TargetOffset = FMath::VInterpTo(Arm->TargetOffset, Target, DeltaSeconds, 8.f);
	Arm->CameraLagSpeed = Vehicle ? 22.f : 14.f;
	Camera->SetFieldOfView(FMath::FInterpTo(Camera->FieldOfView, Fov, DeltaSeconds, 6.f));
	// 揺れ
	Shake = FMath::Max(0.f, Shake - DeltaSeconds * 1.8f);
	const float S = Shake * Shake * 5.f;
	Camera->SetRelativeRotation(FRotator(Rng.FRandRange(-S, S), Rng.FRandRange(-S, S), Rng.FRandRange(-S, S)));
}

void ABasouPlayer::TickHang(float DeltaSeconds)
{
	UCharacterMovementComponent* Mv = GetCharacterMovement();
	const FVector Here = GetActorLocation();
	const double Moved = FVector::DistSquared(Here, HangFrom);
	HangFrom = Here;
	SinceSafe += DeltaSeconds;
	if (Vehicle || bDown || bSwim || bScripted || DeltaSeconds <= 0.f) { HangTime = 0.f; StandTime = 0.f; if (Vehicle) { SafeNum = 0; } return; }
	if (Mv->IsMovingOnGround())
	{
		HangTime = 0.f;
		StandTime += DeltaSeconds;
		if (StandTime < 0.6f) { return; }
		StandTime = 0.f;
		if (SafeNum == 0 || FVector::DistSquared(SafeAt[0], Here) > 40000.0) { SafeAt[1] = SafeAt[0]; SafeAt[0] = Here; SafeNum = FMath::Min(2, SafeNum + 1); }
		return;
	}
	StandTime = 0.f;
	// 落ちているはずなのに、ほとんど動かない
	if (!Mv->IsFalling() || Moved > DeltaSeconds) { HangTime = 0.f; return; }
	HangTime += DeltaSeconds;
	if (HangTime < 0.8f || SafeNum == 0) { return; }
	HangTime = 0.f;
	Mv->StopMovementImmediately();
	// 戻した先でまたすぐ挟まったら、もう1つ前の場所へ
	SetActorLocation(SafeAt[SafeNum > 1 && SinceSafe < 4.f ? 1 : 0] + FVector(0.0, 0.0, 2.0), false, nullptr, ETeleportType::TeleportPhysics);
	SinceSafe = 0.f;
}

void ABasouPlayer::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	DodgeCool -= DeltaSeconds;
	if (Vehicle) { TickDrive(DeltaSeconds); }
	else if (ClimbTime >= 0.f && !bDown) { TickClimb(DeltaSeconds); }
	else if (!bDown) { TickMove(DeltaSeconds); }
	TickHang(DeltaSeconds);
	if (bDown || Vehicle) { ClimbTime = -1.f; bScripted = false; }
	TickAttack(DeltaSeconds);
	TickCamera(DeltaSeconds);
	if (UBasouAnimInstance* A = Anim())
	{
		const float Want = (bAim && !Vehicle) ? static_cast<float>(FRotator::NormalizeAxis(GetControlRotation().Pitch)) : 0.f;
		A->AimPitch = FMath::FInterpTo(A->AimPitch, Want, DeltaSeconds, 12.f);
	}
	// 自然回復（少しだけ）
	if (!bDown && Hp < MaxHp * 0.35f && SinceAttack > 6.f) { Heal(1.6f * DeltaSeconds); }
}

// ── やられる ───────────────────────────────────────────

void ABasouPlayer::ReceiveHit(const FBasouHit& Hit)
{
	if (bRespawning) { return; }
	// 転がっている間は当たらない
	if (DodgeCool > 0.35f && Hit.Type != EBasouHitType::Blast) { return; }
	const float Before = Hp;
	Super::ReceiveHit(Hit);
	if (Hp < Before) { AddShake(FMath::Clamp((Before - Hp) / 40.f, 0.15f, 0.6f)); }
}

void ABasouPlayer::OnDowned(const FBasouHit& Hit)
{
	bRespawning = true;
	SetControl(false);
	DownTime = 60.f;
	if (ABasouGameMode* G = Mode()) { G->PlayerKnockedOut(); }
}

void ABasouPlayer::GetUp()
{
	if (bRespawning) { DownTime = 5.f; return; }
	Super::GetUp();
}

void ABasouPlayer::BeArrested()
{
	if (bRespawning) { return; }
	bRespawning = true;
	if (Vehicle) { Vehicle->Exit(this, true); }
	SetControl(false);
	PlayClip(TEXT("arrested"), 0.2f, true);
	if (ABasouGameMode* G = Mode()) { G->PlayerArrested(); }
}

void ABasouPlayer::Relocate(const FVector& Feet, double Yaw)
{
	SafeNum = 0;
	if (Vehicle) { Vehicle->Exit(this, true); }
	if (ClimbTime >= 0.f) { ClimbTime = -1.f; bScripted = false; GetCharacterMovement()->SetMovementMode(MOVE_Falling); }
	GetCharacterMovement()->StopMovementImmediately();
	SetActorLocationAndRotation(Feet + FVector(0.0, 0.0, GetCapsuleComponent()->GetScaledCapsuleHalfHeight() + 6.0), FRotator(0.0, Yaw, 0.0), false, nullptr, ETeleportType::TeleportPhysics);
	if (AController* C = GetController()) { C->SetControlRotation(FRotator(-10.0, Yaw, 0.0)); }
}

void ABasouPlayer::Revive(const FVector& Feet, double Yaw)
{
	bRespawning = false;
	Hp = MaxHp;
	Stamina = 100.f;
	bWinded = false;
	if (bDown) { Super::GetUp(); }
	StopClip(0.1f);
	ActionTime = 0.f;
	Relocate(Feet, Yaw);
	SetControl(true);
	EquipModel();
}
