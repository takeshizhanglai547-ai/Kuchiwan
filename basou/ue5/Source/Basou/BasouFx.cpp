#include "BasouFx.h"
#include "Basou.h"
#include "BasouData.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SceneComponent.h"
#include "DrawDebugHelpers.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInterface.h"

ABasouFx::ABasouFx()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

int32 ABasouFx::PoolSizeOf(EBasouFx Kind)
{
	return Kind == EBasouFx::Spray ? 420 : Kind == EBasouFx::Surf ? 320 : Kind == EBasouFx::Water ? 240 : 160;
}

void ABasouFx::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(7);
	UBasouData* D = UBasouData::Get(this);
	UStaticMesh* Ball = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere"));
	UStaticMesh* Chip = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Plane.Plane"));
	static const TCHAR* Mats[] = {
		TEXT("M_FxDust"), TEXT("M_FxSmoke"), TEXT("M_FxFire"), TEXT("M_FxSpark"), TEXT("M_FxWater"), TEXT("M_FxLeaf"), TEXT("M_FxWood"),
		TEXT("M_FxGlass"), TEXT("M_FxStar"), TEXT("M_FxWater"), TEXT("M_FxConfetti"), TEXT("M_FxMud"), TEXT("M_FxSoup"),
		TEXT("M_FxFoam"), TEXT("M_FxMist"), TEXT("M_FxFoam")
	};
	const FTransform Hidden(FRotator::ZeroRotator, FVector(0.0, 0.0, -100000.0), FVector(0.001));
	for (int32 K = 0; K < static_cast<int32>(EBasouFx::COUNT); ++K)
	{
		const EBasouFx Kind = static_cast<EBasouFx>(K);
		const bool bFlat = Kind == EBasouFx::Leaf || Kind == EBasouFx::Glass || Kind == EBasouFx::Confetti || Kind == EBasouFx::Wood;
		UInstancedStaticMeshComponent* C = NewObject<UInstancedStaticMeshComponent>(this);
		C->SetupAttachment(RootComponent);
		C->SetStaticMesh(bFlat ? Chip : Ball);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->SetCastShadow(false);
		C->SetMobility(EComponentMobility::Movable);
		if (UMaterialInterface* M = D ? D->LoadMaterial(Mats[K]) : nullptr) { C->SetMaterial(0, M); }
		C->RegisterComponent();
		TArray<FTransform> Init;
		Init.Init(Hidden, PoolSizeOf(Kind));
		C->AddInstances(Init, false, true, false);
		Pools.Add(C);
		TArray<FParticle> P;
		P.SetNum(PoolSizeOf(Kind));
		Parts.Add(P);
		Next.Add(0);
	}
}

void ABasouFx::Burst(EBasouFx Kind, const FVector& At, float Scale, const FVector& Push)
{
	const int32 K = static_cast<int32>(Kind);
	if (!Parts.IsValidIndex(K)) { return; }
	int32 Count = 8;
	float Speed = 200.f, Life = 0.7f, Size0 = 0.10f, Size1 = 0.02f, Gravity = 500.f, Drag = 1.f, UpBias = 0.6f;
	switch (Kind)
	{
	case EBasouFx::Dust: Count = 8; Speed = 140.f; Life = 0.9f; Size0 = 0.15f; Size1 = 0.55f; Gravity = -20.f; Drag = 3.f; break;
	case EBasouFx::Smoke: Count = 5; Speed = 90.f; Life = 1.8f; Size0 = 0.3f; Size1 = 1.3f; Gravity = -110.f; Drag = 1.5f; break;
	case EBasouFx::Fire: Count = 6; Speed = 130.f; Life = 0.6f; Size0 = 0.55f; Size1 = 0.05f; Gravity = -350.f; Drag = 2.f; break;
	case EBasouFx::Spark: Count = 12; Speed = 520.f; Life = 0.45f; Size0 = 0.035f; Size1 = 0.f; Gravity = 700.f; Drag = 0.5f; break;
	case EBasouFx::Water: Count = 14; Speed = 330.f; Life = 0.8f; Size0 = 0.08f; Size1 = 0.03f; Gravity = 900.f; Drag = 0.3f; break;
	case EBasouFx::Leaf: Count = 10; Speed = 220.f; Life = 1.8f; Size0 = 0.07f; Size1 = 0.05f; Gravity = 160.f; Drag = 2.5f; break;
	case EBasouFx::Wood: Count = 10; Speed = 380.f; Life = 1.4f; Size0 = 0.14f; Size1 = 0.10f; Gravity = 900.f; Drag = 0.4f; break;
	case EBasouFx::Glass: Count = 16; Speed = 360.f; Life = 1.1f; Size0 = 0.08f; Size1 = 0.05f; Gravity = 980.f; Drag = 0.3f; break;
	case EBasouFx::Star: Count = 7; Speed = 230.f; Life = 0.9f; Size0 = 0.08f; Size1 = 0.f; Gravity = 60.f; Drag = 2.f; UpBias = 1.f; break;
	case EBasouFx::Sweat: Count = 7; Speed = 260.f; Life = 0.5f; Size0 = 0.045f; Size1 = 0.f; Gravity = 700.f; Drag = 0.4f; break;
	case EBasouFx::Confetti: Count = 40; Speed = 480.f; Life = 2.6f; Size0 = 0.06f; Size1 = 0.05f; Gravity = 180.f; Drag = 2.2f; UpBias = 1.2f; break;
	case EBasouFx::Mud: Count = 10; Speed = 300.f; Life = 0.8f; Size0 = 0.09f; Size1 = 0.04f; Gravity = 900.f; Drag = 0.4f; break;
	case EBasouFx::Soup: Count = 18; Speed = 280.f; Life = 0.8f; Size0 = 0.08f; Size1 = 0.03f; Gravity = 850.f; Drag = 0.4f; break;
	case EBasouFx::Spray: Count = 7; Speed = 230.f; Life = 0.6f; Size0 = 0.05f; Size1 = 0.10f; Gravity = 900.f; Drag = 0.5f; UpBias = 0.9f; break;
	case EBasouFx::Mist: Count = 1; Speed = 90.f; Life = 3.2f; Size0 = 0.8f; Size1 = 3.f; Gravity = -3.f; Drag = 0.8f; break;
	case EBasouFx::Surf: Count = 20; Speed = 560.f; Life = 1.f; Size0 = 0.09f; Size1 = 0.2f; Gravity = 920.f; Drag = 0.3f; UpBias = 1.6f; break;
	default: break;
	}
	Count = FMath::Clamp(FMath::RoundToInt(static_cast<float>(Count) * FMath::Clamp(Scale, 0.4f, 3.f)), 1, 60);
	for (int32 I = 0; I < Count; ++I)
	{
		const int32 Slot = Next[K];
		Next[K] = (Slot + 1) % Parts[K].Num();
		FParticle& P = Parts[K][Slot];
		P.bAlive = true;
		P.Age = 0.f;
		P.Life = Life * Rng.FRandRange(0.7f, 1.25f);
		P.Pos = At + FVector(Rng.FRandRange(-12.f, 12.f), Rng.FRandRange(-12.f, 12.f), Rng.FRandRange(-6.f, 12.f)) * Scale;
		FVector Dir = Rng.GetUnitVector();
		Dir.Z = FMath::Abs(Dir.Z) * 0.6 + UpBias * 0.5;
		P.Vel = Dir.GetSafeNormal() * Speed * Rng.FRandRange(0.4f, 1.1f) * FMath::Sqrt(Scale) + Push;
		P.Rot = FRotator(Rng.FRandRange(0.f, 360.f), Rng.FRandRange(0.f, 360.f), Rng.FRandRange(0.f, 360.f));
		P.Spin = FRotator(Rng.FRandRange(-500.f, 500.f), Rng.FRandRange(-500.f, 500.f), 0.f);
		P.Size0 = Size0 * Rng.FRandRange(0.7f, 1.3f) * Scale;
		P.Size1 = Size1 * Scale;
		P.Gravity = Gravity;
		P.Drag = Drag;
	}
}

void ABasouFx::Tracer(const FVector& From, const FVector& To)
{
	Tracers.Add({ From, To, 0.f });
}

void ABasouFx::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	for (int32 K = 0; K < Pools.Num(); ++K)
	{
		bool bDirty = false;
		for (int32 I = 0; I < Parts[K].Num(); ++I)
		{
			FParticle& P = Parts[K][I];
			if (!P.bAlive) { continue; }
			bDirty = true;
			P.Age += DeltaSeconds;
			if (P.Age >= P.Life)
			{
				P.bAlive = false;
				Pools[K]->UpdateInstanceTransform(I, FTransform(FRotator::ZeroRotator, FVector(0.0, 0.0, -100000.0), FVector(0.001)), true, false, true);
				continue;
			}
			P.Vel.Z -= P.Gravity * DeltaSeconds;
			P.Vel *= FMath::Max(0.f, 1.f - P.Drag * DeltaSeconds);
			P.Pos += P.Vel * DeltaSeconds;
			P.Rot += P.Spin * DeltaSeconds;
			const float S = FMath::Max(0.001f, FMath::Lerp(P.Size0, P.Size1, P.Age / P.Life));
			Pools[K]->UpdateInstanceTransform(I, FTransform(P.Rot, P.Pos, FVector(S)), true, false, true);
		}
		if (bDirty) { Pools[K]->MarkRenderStateDirty(); }
	}
	for (int32 I = Tracers.Num() - 1; I >= 0; --I)
	{
		Tracers[I].Age += DeltaSeconds;
		if (Tracers[I].Age > 0.08f) { Tracers.RemoveAt(I); }
	}
#if ENABLE_DRAW_DEBUG
	for (const FTracer& T : Tracers) { DrawDebugLine(GetWorld(), T.A, T.B, FColor(255, 230, 160), false, -1.f, 0, 1.2f); }
#endif
}
