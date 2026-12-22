#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouFx.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInterface;

UENUM(BlueprintType)
enum class EBasouFx : uint8
{
	Dust, Smoke, Fire, Spark, Water, Leaf, Wood, Glass, Star, Sweat, Confetti, Mud, Soup, COUNT UMETA(Hidden)
};

/** 土ぼこり・火花・紙吹雪など。Niagaraの素材に頼らず、小さな部品を大量に動かすだけの軽い仕組み。
 *  見た目を良くしたくなったら Niagara に差し替える（PROMPTS_JA.md） */
UCLASS()
class BASOU_API ABasouFx : public AActor
{
	GENERATED_BODY()
public:
	ABasouFx();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	void Burst(EBasouFx Kind, const FVector& At, float Scale);
	/** 弾の軌跡 */
	void Tracer(const FVector& From, const FVector& To);

private:
	struct FParticle
	{
		FVector Pos = FVector::ZeroVector;
		FVector Vel = FVector::ZeroVector;
		FRotator Rot = FRotator::ZeroRotator;
		FRotator Spin = FRotator::ZeroRotator;
		float Age = 0.f;
		float Life = 1.f;
		float Size0 = 0.1f;
		float Size1 = 0.f;
		float Gravity = 0.f;
		float Drag = 0.f;
		bool bAlive = false;
	};
	struct FTracer { FVector A; FVector B; float Age; };
	static constexpr int32 PoolSize = 160;

	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Pools;
	TArray<TArray<FParticle>> Parts;
	TArray<int32> Next;
	TArray<FTracer> Tracers;
	FRandomStream Rng;
};
