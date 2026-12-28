#include "BasouWorldActors.h"
#include "Basou.h"
#include "BasouCharacter.h"
#include "BasouData.h"
#include "BasouFx.h"
#include "BasouGameMode.h"
#include "BasouPlayer.h"
#include "BasouVehicle.h"
#include "BasouWater.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Components/AudioComponent.h"
#include "Components/BoxComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/StaticMesh.h"
#include "Engine/StaticMeshActor.h"
#include "Engine/World.h"
#include "EngineUtils.h"

static ABasouGameMode* BasouModeOf(const AActor* A)
{
	return A && A->GetWorld() ? A->GetWorld()->GetAuthGameMode<ABasouGameMode>() : nullptr;
}

// ───────────────────────── まとめ置き ─────────────────────────

ABasouInstanceGroup::ABasouInstanceGroup()
{
	PrimaryActorTick.bCanEverTick = false;
	Instances = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("Instances"));
	RootComponent = Instances;
	Instances->SetMobility(EComponentMobility::Static);
}

void ABasouInstanceGroup::Setup(UStaticMesh* Mesh, const TArray<FTransform>& Transforms, FName InModelId, bool bCollide, float CullDistance)
{
	Modify();
	ModelId = InModelId;
	Instances->ClearInstances();
	Instances->SetStaticMesh(Mesh);
	Instances->SetCollisionProfileName(bCollide ? TEXT("BlockAll") : TEXT("NoCollision"));
	if (CullDistance > 0.f) { Instances->SetCullDistances(FMath::RoundToInt(CullDistance * 0.8f), FMath::RoundToInt(CullDistance)); }
	if (IsFloater(ModelId)) { Instances->SetMobility(EComponentMobility::Movable); }
	Instances->AddInstances(Transforms, false, true, false);
}

bool ABasouInstanceGroup::IsFloater(FName Id)
{
	const FString N = Id.ToString();
	return N.StartsWith(TEXT("boat")) || N == TEXT("buoy");
}

bool ABasouInstanceGroup::StartFloating()
{
	Moored.Reset();
	const UBasouData* D = UBasouData::Get(this);
	if (!D || !IsFloater(ModelId) || Instances->Mobility != EComponentMobility::Movable) { return false; }
	for (int32 I = 0; I < Instances->GetInstanceCount(); ++I)
	{
		FMoored M;
		M.Index = I;
		// 陸に揚げてある船は動かさない
		if (Instances->GetInstanceTransform(I, M.Rest, true) && D->WaterKind(M.Rest.GetLocation()) == EBasouWater::Sea) { Moored.Add(M); }
	}
	return Moored.Num() > 0;
}

void ABasouInstanceGroup::TickFloating(const FVector& Eye)
{
	const UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	// ブイは小さいので波にそのまま乗り、船は長いのでならされる
	const bool bSmall = ModelId == TEXT("buoy");
	const double Reach = bSmall ? 50.0 : 160.0;
	const double Follow = bSmall ? 0.9 : 0.75;
	const double Still = D->GetHydro().SeaHead().Level * 100.0;
	bool bMoved = false;
	for (const FMoored& M : Moored)
	{
		const FVector P = M.Rest.GetLocation();
		double Z = 0.0;
		if (FVector::Dist2D(P, Eye) > 26000.0 || !D->WaterHeight(P, Z)) { continue; }
		double Zx = Z;
		double Zy = Z;
		D->WaterHeight(P + FVector(Reach, 0.0, 0.0), Zx);
		D->WaterHeight(P + FVector(0.0, Reach, 0.0), Zy);
		const FVector N = FVector((Z - Zx) / Reach * Follow, (Z - Zy) / Reach * Follow, 1.0).GetSafeNormal();
		const FVector Axis = FVector::CrossProduct(FVector::UpVector, N);
		const double Sin = Axis.Size();
		FQuat Q = M.Rest.GetRotation();
		if (Sin > 1.0e-5) { Q = FQuat(Axis / Sin, FMath::Asin(FMath::Min(1.0, Sin))) * Q; }
		Instances->UpdateInstanceTransform(M.Index, FTransform(Q, P + FVector(0.0, 0.0, (Z - Still) * Follow), M.Rest.GetScale3D()), true, false, true);
		bMoved = true;
	}
	if (bMoved) { Instances->MarkRenderStateDirty(); }
}

void ABasouInstanceGroup::SetBreakable(FName Kind, float MaxMassKg)
{
	BreakKind = Kind;
	MassKg = MaxMassKg;
	Instances->SetMobility(EComponentMobility::Movable);
}

int32 ABasouInstanceGroup::GetCount() const { return Instances->GetInstanceCount(); }

bool ABasouInstanceGroup::Knock(int32 Index, const FVector& Velocity, double ImpactSpeed)
{
	if (BreakKind.IsNone() || Index < 0 || Index >= Instances->GetInstanceCount()) { return false; }
	// 重い物はゆっくり当たっても倒れない
	if (ImpactSpeed < FMath::Clamp(MassKg * 8.0, 150.0, 900.0)) { return false; }
	FTransform T;
	if (!Instances->GetInstanceTransform(Index, T, true)) { return false; }
	UStaticMesh* Mesh = Instances->GetStaticMesh();
	// 「最後の1個を空いた番号へ移す」詰め方に決めてから消す。浮かべている物の番号も同じように直す
	const int32 Last = Instances->GetInstanceCount() - 1;
	Instances->SetRemoveSwap();
	if (!Instances->RemoveInstance(Index)) { return false; }
	Moored.RemoveAll([Index](const FMoored& M) { return M.Index == Index; });
	for (FMoored& M : Moored) { if (M.Index == Last) { M.Index = Index; } }

	const FString Kind = BreakKind.ToString();
	ABasouGameMode* G = BasouModeOf(this);
	const FVector Center = T.GetLocation() + FVector(0.0, 0.0, Mesh ? Mesh->GetBounds().Origin.Z * T.GetScale3D().Z : 40.0);
	if (G)
	{
		if (ABasouFx* Fx = G->GetFx())
		{
			Fx->Burst(Kind == TEXT("glass") ? EBasouFx::Glass : (Kind == TEXT("light") ? EBasouFx::Dust : EBasouFx::Wood), Center, 1.3f);
		}
		G->PlaySfx(Kind == TEXT("glass") ? TEXT("glass") : TEXT("break"), Center, 0.9f);
		G->OnPropBroken(ModelId, BreakKind, Center);
	}
	// 「light」は壊れずに転がる
	if (Kind == TEXT("light") && Mesh)
	{
		FActorSpawnParameters Sp;
		Sp.SpawnCollisionHandlingOverride = ESpawnActorCollisionHandlingMethod::AlwaysSpawn;
		if (AStaticMeshActor* A = GetWorld()->SpawnActor<AStaticMeshActor>(AStaticMeshActor::StaticClass(), T, Sp))
		{
			UStaticMeshComponent* C = A->GetStaticMeshComponent();
			C->SetMobility(EComponentMobility::Movable);
			C->SetStaticMesh(Mesh);
			C->SetCollisionProfileName(TEXT("PhysicsActor"));
			C->SetCollisionResponseToChannel(ECC_Vehicle, ECR_Ignore);
			C->SetSimulatePhysics(true);
			C->SetMassOverrideInKg(NAME_None, FMath::Max(1.f, MassKg), true);
			C->SetPhysicsLinearVelocity(Velocity);
			C->SetPhysicsAngularVelocityInDegrees(FVector(220.0, 160.0, 90.0));
			A->SetLifeSpan(25.f);
			if (G && G->GetWater()) { G->GetWater()->AddFloating(C, ModelId); }
		}
	}
	return true;
}

int32 ABasouInstanceGroup::BreakAround(const FVector& At, double Radius, const FVector& Velocity)
{
	if (BreakKind.IsNone()) { return 0; }
	int32 N = 0;
	for (int32 I = Instances->GetInstanceCount() - 1; I >= 0; --I)
	{
		FTransform T;
		if (!Instances->GetInstanceTransform(I, T, true)) { continue; }
		const FVector C = T.GetLocation() + FVector(0.0, 0.0, 60.0);
		if (FVector::Dist2D(C, At) < Radius && FMath::Abs(C.Z - At.Z) < Radius + 120.0)
		{
			const FVector Out = Velocity.IsNearlyZero() ? (C - At).GetSafeNormal() * 500.0 + FVector(0.0, 0.0, 350.0) : Velocity;
			if (Knock(I, Out, 100000.0)) { ++N; }
		}
	}
	return N;
}

bool ABasouInstanceGroup::Nearest(const FVector& P, double MaxDist, FVector& Out) const
{
	double Best = MaxDist;
	bool bFound = false;
	for (int32 I = 0; I < Instances->GetInstanceCount(); ++I)
	{
		FTransform T;
		if (!Instances->GetInstanceTransform(I, T, true)) { continue; }
		const double D = FVector::Dist(T.GetLocation(), P);
		if (D < Best) { Best = D; Out = T.GetLocation(); bFound = true; }
	}
	return bFound;
}

// ───────────────────────── 戸 ─────────────────────────

ABasouDoor::ABasouDoor()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Panel = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Panel"));
	Panel->SetupAttachment(RootComponent);
	Panel->SetMobility(EComponentMobility::Movable);
	// 人は通れなくするが、開けば当たりもいっしょに動く
	Panel->SetCollisionProfileName(TEXT("BlockAllDynamic"));
}

void ABasouDoor::Setup(UStaticMesh* Mesh, FVector SlideLocal, float HingeDeg)
{
	Modify();
	Panel->SetStaticMesh(Mesh);
	Slide = SlideLocal;
	Hinge = HingeDeg;
}

void ABasouDoor::BeginPlay()
{
	Super::BeginPlay();
	SetActorTickInterval(0.f);
}

void ABasouDoor::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	CheckTime -= DeltaSeconds;
	if (CheckTime <= 0.f)
	{
		CheckTime = 0.2f;
		const bool bWas = bWantOpen;
		bWantOpen = false;
		if (ABasouGameMode* G = BasouModeOf(this))
		{
			for (const ABasouCharacter* C : G->GetCharacters())
			{
				if (IsValid(C) && !C->GetVehicle() && FVector::DistSquared(C->GetActorLocation(), GetActorLocation()) < FMath::Square(230.0)) { bWantOpen = true; break; }
			}
			if (bWantOpen && !bWas) { G->PlaySfx(TEXT("door"), GetActorLocation(), 0.6f); }
		}
	}
	const float Target = bWantOpen ? 1.f : 0.f;
	if (!FMath::IsNearlyEqual(Open, Target, 0.001f))
	{
		Open = FMath::FInterpTo(Open, Target, DeltaSeconds, 7.f);
		Panel->SetRelativeLocationAndRotation(Slide * Open, FRotator(0.f, Hinge * Open, 0.f));
	}
}

// ───────────────────────── 投げ物 ─────────────────────────

ABasouProjectile::ABasouProjectile()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	Mesh->SetupAttachment(RootComponent);
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
}

void ABasouProjectile::BeginPlay()
{
	Super::BeginPlay();
	SetLifeSpan(9.f);
}

void ABasouProjectile::Launch(ABasouCharacter* InOwner, FName InWeapon, const FVector& InVelocity)
{
	Thrower = InOwner;
	Weapon = InWeapon;
	Velocity = InVelocity;
	UBasouData* D = UBasouData::Get(this);
	const FBasouWeaponDef* W = D ? D->FindWeapon(Weapon) : nullptr;
	if (W)
	{
		bRocket = W->Kind == TEXT("rocket");
		if (UStaticMesh* M = D->LoadModel(W->Model)) { Mesh->SetStaticMesh(M); }
	}
}

void ABasouProjectile::Impact(AActor* Other, const FVector& Point)
{
	ABasouGameMode* G = BasouModeOf(this);
	const UBasouData* D = UBasouData::Get(this);
	const FBasouWeaponDef* W = D ? D->FindWeapon(Weapon) : nullptr;
	if (!G || !W) { bDone = true; return; }
	if (bRocket)
	{
		bDone = true;
		G->Explode(Point, static_cast<float>(W->Radius * 100.0), static_cast<float>(W->Dmg), static_cast<float>(W->Force * 100.0), Thrower);
		return;
	}
	if (Weapon == TEXT("soup"))
	{
		bDone = true;
		if (ABasouFx* Fx = G->GetFx()) { Fx->Burst(EBasouFx::Soup, Point, 1.6f); }
		G->PlaySfx(TEXT("splash"), Point, 0.8f);
		for (ABasouCharacter* C : G->GetCharacters())
		{
			if (IsValid(C) && C != Thrower && FVector::Dist(C->BodyLocation(), Point) < W->Radius * 100.0 + 60.0)
			{
				FBasouHit H;
				H.Damage = static_cast<float>(W->Dmg);
				H.Dir = (C->GetActorLocation() - Point).GetSafeNormal2D();
				H.Force = static_cast<float>(W->Force * 100.0);
				H.From = Thrower;
				H.Weapon = Weapon;
				G->ApplyHit(C, H);
				C->Stun(static_cast<float>(W->Stun));
			}
		}
		return;
	}
	if (Other && !AlreadyHit.Contains(Other))
	{
		AlreadyHit.Add(Other);
		FBasouHit H;
		H.Damage = static_cast<float>(W->Dmg);
		H.Dir = Velocity.GetSafeNormal();
		H.Force = static_cast<float>(W->Force * 100.0);
		H.Point = Point;
		H.From = Thrower;
		H.Weapon = Weapon;
		G->ApplyHit(Other, H);
	}
	G->PlaySfx(TEXT("hit"), Point, 0.7f);
	if (W->bReturns) { bReturning = true; }
	else { bDone = true; }
}

void ABasouProjectile::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (bDone) { Destroy(); return; }
	Age += DeltaSeconds;
	const FBasouWeaponDef* W = UBasouData::Get(this) ? UBasouData::Get(this)->FindWeapon(Weapon) : nullptr;
	if (W && W->bReturns && Age > 0.75f) { bReturning = true; }
	if (bReturning)
	{
		if (!IsValid(Thrower)) { Destroy(); return; }
		const FVector To = Thrower->HandLocation() - GetActorLocation();
		if (To.Size() < 90.0 || Age > 5.f) { Destroy(); return; }
		Velocity = To.GetSafeNormal() * 2000.0;
	}
	else { Velocity.Z -= (bRocket ? 90.0 : 780.0) * DeltaSeconds; }

	const FVector From = GetActorLocation();
	const FVector To = From + Velocity * DeltaSeconds;
	FHitResult Hit;
	FCollisionObjectQueryParams Obj;
	Obj.AddObjectTypesToQuery(ECC_WorldStatic);
	Obj.AddObjectTypesToQuery(ECC_WorldDynamic);
	Obj.AddObjectTypesToQuery(ECC_Pawn);
	Obj.AddObjectTypesToQuery(ECC_Vehicle);
	FCollisionQueryParams Params(FName(TEXT("BasouShot")), false);
	Params.AddIgnoredActor(this);
	if (Thrower) { Params.AddIgnoredActor(Thrower.Get()); if (Thrower->GetVehicle()) { Params.AddIgnoredActor(Thrower->GetVehicle()); } }
	for (const TObjectPtr<AActor>& A : AlreadyHit) { if (A) { Params.AddIgnoredActor(A.Get()); } }
	if (!bReturning && GetWorld()->SweepSingleByObjectType(Hit, From, To, FQuat::Identity, Obj, FCollisionShape::MakeSphere(12.f), Params))
	{
		SetActorLocation(Hit.ImpactPoint);
		if (ABasouInstanceGroup* Group = Cast<ABasouInstanceGroup>(Hit.GetActor())) { Group->Knock(Hit.Item, Velocity * 0.3, Velocity.Size()); }
		Impact(Hit.GetActor(), Hit.ImpactPoint);
		return;
	}
	SetActorLocation(To);
	if (bRocket)
	{
		SetActorRotation(Velocity.Rotation());
		if (ABasouGameMode* G = BasouModeOf(this)) { if (ABasouFx* Fx = G->GetFx()) { Fx->Burst(EBasouFx::Spark, From, 0.4f); } }
	}
	else { AddActorLocalRotation(FRotator(720.0 * DeltaSeconds, 0.0, 540.0 * DeltaSeconds)); }
}

// ───────────────────────── 壊す物 ─────────────────────────

ABasouTarget::ABasouTarget()
{
	PrimaryActorTick.bCanEverTick = false;
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	RootComponent = Mesh;
	Mesh->SetMobility(EComponentMobility::Movable);
	Mesh->SetCollisionProfileName(TEXT("BlockAllDynamic"));
}

void ABasouTarget::Setup(FName InModel, float InHp, float Scale)
{
	Hp = InHp;
	UBasouData* D = UBasouData::Get(this);
	UStaticMesh* M = D ? D->LoadModel(InModel) : nullptr;
	if (!M) { M = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")); }
	Mesh->SetStaticMesh(M);
	SetActorScale3D(FVector(Scale));
	if (ABasouGameMode* G = BasouModeOf(this)) { G->RegisterTarget(this); }
}

void ABasouTarget::ReceiveHit(const FBasouHit& Hit)
{
	if (Hp <= 0.f) { return; }
	Hp -= Hit.Damage;
	ABasouGameMode* G = BasouModeOf(this);
	const FVector At = Mesh->Bounds.Origin;
	if (G && G->GetFx()) { G->GetFx()->Burst(EBasouFx::Wood, At, Hp <= 0.f ? 1.8f : 0.6f); }
	if (Hp > 0.f) { return; }
	if (G)
	{
		if (G->GetFx()) { G->GetFx()->Burst(EBasouFx::Smoke, At, 1.f); }
		G->PlaySfx(TEXT("break"), At, 1.f);
	}
	Destroy();
}

// ───────────────────────── 拾える物 ─────────────────────────

ABasouPickup::ABasouPickup()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Mesh = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Mesh"));
	Mesh->SetupAttachment(RootComponent);
	Mesh->SetCollisionEnabled(ECollisionEnabled::NoCollision);
}

void ABasouPickup::Setup(FName InModel, FName InKind, FName InId, float Scale, bool bSpin)
{
	Kind = InKind;
	ItemId = InId;
	bSpinning = bSpin;
	UBasouData* D = UBasouData::Get(this);
	UStaticMesh* M = D ? D->LoadModel(InModel) : nullptr;
	if (!M) { M = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere")); Scale *= 0.4f; }
	Mesh->SetStaticMesh(M);
	Mesh->SetRelativeScale3D(FVector(Scale));
}

void ABasouPickup::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	Time += DeltaSeconds;
	if (bSpinning) { Mesh->SetRelativeLocationAndRotation(FVector(0.0, 0.0, 25.0 + 10.0 * FMath::Sin(Time * 2.4f)), FRotator(0.f, Time * 80.f, 0.f)); }
	// 落とした武器は、近づくと拾い直せる
	if (Kind != TEXT("weapon") || Time < 1.2f) { return; }
	const ABasouGameMode* G = BasouModeOf(this);
	ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (U && !U->IsDown() && !U->GetVehicle() && FVector::Dist2D(U->GetActorLocation(), GetActorLocation()) < 120.0)
	{
		U->GiveWeapon(ItemId, 1, true);
		Destroy();
	}
}

// ───────────────────────── 列車 ─────────────────────────

ABasouTrain::ABasouTrain()
{
	PrimaryActorTick.bCanEverTick = true;
	Box = CreateDefaultSubobject<UBoxComponent>(TEXT("Box"));
	RootComponent = Box;
	Box->SetBoxExtent(FVector(820.0, 135.0, 170.0));
	Box->SetCollisionProfileName(TEXT("BlockAllDynamic"));
	Shell = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Shell"));
	Shell->SetupAttachment(Box);
	Shell->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Shell->SetRelativeLocationAndRotation(FVector(0.0, 0.0, -190.0), FRotator(0.f, -90.f, 0.f));
	Sound = CreateDefaultSubobject<UAudioComponent>(TEXT("Sound"));
	Sound->SetupAttachment(Box);
	Sound->bAutoActivate = false;
}

void ABasouTrain::BeginPlay()
{
	Super::BeginPlay();
	UBasouData* D = UBasouData::Get(this);
	if (!D || D->RailPoints.Num() < 2) { SetActorTickEnabled(false); return; }
	Rail = D->RailPoints;
	// レールの上面。橋では川底へ、トンネルでは山の上へ行かないよう、地面の高さは使わない（src/world/line.js の RY と同じ）
	const double RailZ = (D->World.Get(TEXT("railway")).Num(TEXT("y"), 3.0) + 0.31) * 100.0;
	for (FVector& P : Rail) { P.Z = RailZ; }
	for (int32 I = 0; I + 1 < Rail.Num(); ++I) { Total += FVector::Dist2D(Rail[I], Rail[I + 1]); }
	if (UStaticMesh* M = D->LoadModel(TEXT("train"))) { Shell->SetStaticMesh(M); }
	Sound->SetSound(D->LoadSfx(TEXT("train")));
	FVector Dummy;
	SetActorLocation(PointAt(0.0, Dummy) + FVector(0.0, 0.0, 190.0));
	SetActorHiddenInGame(true);
}

FVector ABasouTrain::PointAt(double Along, FVector& OutDir) const
{
	double Left = FMath::Clamp(Along, 0.0, Total);
	for (int32 I = 0; I + 1 < Rail.Num(); ++I)
	{
		const double L = FVector::Dist2D(Rail[I], Rail[I + 1]);
		if (Left <= L || I + 2 == Rail.Num())
		{
			OutDir = (Rail[I + 1] - Rail[I]).GetSafeNormal2D();
			return FMath::Lerp(Rail[I], Rail[I + 1], L > 1.0 ? FMath::Min(1.0, Left / L) : 0.0);
		}
		Left -= L;
	}
	OutDir = FVector::ForwardVector;
	return FVector::ZeroVector;
}

bool ABasouTrain::IsComing(const FVector& Point) const
{
	if (WaitTime > 0.f || Rail.Num() < 2) { return false; }
	double Best = 1.0e30;
	double At = 0.0;
	double Along = 0.0;
	for (int32 I = 0; I + 1 < Rail.Num(); ++I)
	{
		const FVector D = Rail[I + 1] - Rail[I];
		const double L = D.Size2D();
		const FVector Dn = D.GetSafeNormal2D();
		const double T = FMath::Clamp(FVector::DotProduct(Point - Rail[I], Dn), 0.0, L);
		const double Off = FVector::Dist2D(Rail[I] + Dn * T, Point);
		if (Off < Best) { Best = Off; At = Along + T; }
		Along += L;
	}
	const double Ahead = (At - Dist) * Dir;
	return Ahead > -1150.0 && Ahead < 15000.0;
}

void ABasouTrain::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (WaitTime > 0.f)
	{
		WaitTime -= DeltaSeconds;
		if (WaitTime <= 0.f)
		{
			SetActorHiddenInGame(false);
			Speed = 1500.f;
			if (Sound->GetSound()) { Sound->Play(); }
		}
		return;
	}
	Dist += Dir * Speed * DeltaSeconds;
	FVector D;
	const FVector P = PointAt(Dist, D);
	SetActorLocationAndRotation(P + FVector(0.0, 0.0, 190.0), FRotator(0.0, BasouMath::YawOf(D * Dir), 0.0));
	if ((Dir > 0.0 && Dist >= Total) || (Dir < 0.0 && Dist <= 0.0))
	{
		Dir = -Dir;
		WaitTime = 90.f;
		SetActorHiddenInGame(true);
		Sound->Stop();
		return;
	}
	// 前方の人と車をはねる
	if (ABasouGameMode* G = BasouModeOf(this))
	{
		const FTransform Inv = GetActorTransform().Inverse();
		for (ABasouCharacter* C : G->GetCharacters())
		{
			if (!IsValid(C) || C->IsDown() || C->GetVehicle()) { continue; }
			const FVector L = Inv.TransformPosition(C->GetActorLocation());
			if (FMath::Abs(L.X) < 900.0 && FMath::Abs(L.Y) < 190.0 && FMath::Abs(L.Z) < 300.0)
			{
				FBasouHit H;
				H.Damage = 55.f;
				H.Dir = (GetActorForwardVector() + GetActorRightVector() * (L.Y < 0.0 ? -1.0 : 1.0)).GetSafeNormal();
				H.Force = 1800.f;
				H.From = this;
				H.Type = EBasouHitType::Vehicle;
				G->ApplyHit(C, H);
			}
		}
		for (ABasouVehicle* V : G->GetVehicles())
		{
			if (!IsValid(V)) { continue; }
			const FVector L = Inv.TransformPosition(V->GetActorLocation());
			if (FMath::Abs(L.X) < 1050.0 && FMath::Abs(L.Y) < 260.0 && FMath::Abs(L.Z) < 350.0)
			{
				FBasouHit H;
				H.Damage = 130.f * DeltaSeconds * 10.f;
				H.Dir = (GetActorForwardVector() + GetActorRightVector() * (L.Y < 0.0 ? -1.2 : 1.2) + FVector(0.0, 0.0, 0.5)).GetSafeNormal();
				H.Force = 700.f;
				H.From = this;
				V->ReceiveHit(H);
			}
		}
	}
}

// ───────────────────────── 踏切 ─────────────────────────

ABasouCrossing::ABasouCrossing()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
	Bar = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Bar"));
	BulbA = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BulbA"));
	BulbB = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("BulbB"));
	GlowA = CreateDefaultSubobject<UPointLightComponent>(TEXT("GlowA"));
	GlowB = CreateDefaultSubobject<UPointLightComponent>(TEXT("GlowB"));
	for (UStaticMeshComponent* C : { Bar.Get(), BulbA.Get(), BulbB.Get() })
	{
		C->SetupAttachment(RootComponent);
		C->SetMobility(EComponentMobility::Movable);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	}
	for (UPointLightComponent* L : { GlowA.Get(), GlowB.Get() })
	{
		L->SetupAttachment(RootComponent);
		L->SetMobility(EComponentMobility::Movable);
		L->SetIntensity(900.f);
		L->SetAttenuationRadius(900.f);
		L->SetLightColor(FLinearColor(1.f, 0.06f, 0.02f));
		L->SetVisibility(false);
	}
}

void ABasouCrossing::Setup(UStaticMesh* BarMesh, FVector LampA, FVector LampB, bool bSound)
{
	Modify();
	Bar->SetStaticMesh(BarMesh);
	bBell = bSound;
	const FTransform Inv = GetActorTransform().Inverse();
	BulbA->SetRelativeLocation(Inv.TransformPosition(LampA));
	BulbB->SetRelativeLocation(Inv.TransformPosition(LampB));
	GlowA->SetRelativeLocation(BulbA->GetRelativeLocation());
	GlowB->SetRelativeLocation(BulbB->GetRelativeLocation());
}

void ABasouCrossing::BeginPlay()
{
	Super::BeginPlay();
	UBasouData* Data = UBasouData::Get(this);
	UMaterialInterface* Red = Data ? Data->LoadMaterial(TEXT("M_FxAlarm")) : nullptr;
	for (UStaticMeshComponent* C : { BulbA.Get(), BulbB.Get() })
	{
		C->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere")));
		C->SetRelativeScale3D(FVector(0.2));
		if (Red) { C->SetMaterial(0, Red); }
	}
	ShowLamps(false, false);
	Bar->SetRelativeRotation(FRotator(83.f, 0.f, 0.f));
}

void ABasouCrossing::ShowLamps(bool bA, bool bB)
{
	BulbA->SetVisibility(bA);
	GlowA->SetVisibility(bA);
	BulbB->SetVisibility(bB);
	GlowB->SetVisibility(bB);
}

void ABasouCrossing::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (!Train)
	{
		for (TActorIterator<ABasouTrain> It(GetWorld()); It; ++It) { Train = *It; break; }
		if (!Train) { return; }
	}
	const bool bWas = bOn;
	bOn = Train->IsComing(GetActorLocation());
	if (bOn)
	{
		const bool bLeft = FMath::Frac(GetWorld()->GetTimeSeconds() * 1.6) < 0.5;
		ShowLamps(bLeft, !bLeft);
		BellTime -= DeltaSeconds;
		if (bBell && BellTime <= 0.f)
		{
			BellTime = 1.f;      // 音は1秒で2打ち
			if (ABasouGameMode* G = BasouModeOf(this)) { G->PlaySfx(TEXT("crossing"), GetActorLocation(), 0.8f); }
		}
	}
	else if (bWas) { ShowLamps(false, false); BellTime = 0.f; }
	const float Want = bOn ? 1.f : 0.f;
	if (Closed != Want)
	{
		Closed = FMath::FInterpConstantTo(Closed, Want, DeltaSeconds, 0.35f);
		Bar->SetRelativeRotation(FRotator(83.f * (1.f - Closed * Closed * (3.f - 2.f * Closed)), 0.f, 0.f));
	}
}
