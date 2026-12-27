#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouFx.generated.h"

class UInstancedStaticMeshComponent;
class UMaterialInterface;

UENUM(BlueprintType)
enum class EBasouFx : uint8
{
	Dust, Smoke, Fire, Spark, Water, Leaf, Wood, Glass, Star, Sweat, Confetti, Mud, Soup, Spray, Mist, Surf, COUNT UMETA(Hidden)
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

	/** Push: 粒ぜんぶに足す速さ（cm/s）。流れや進む向きへしぶきを飛ばすとき */
	void Burst(EBasouFx Kind, const FVector& At, float Scale, const FVector& Push = FVector::ZeroVector);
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
	/** 同時に出せる粒の数。滝や磯のしぶきは出続けるので多め */
	static int32 PoolSizeOf(EBasouFx Kind);

	UPROPERTY() TArray<TObjectPtr<UInstancedStaticMeshComponent>> Pools;
	TArray<TArray<FParticle>> Parts;
	TArray<int32> Next;
	TArray<FTracer> Tracers;
	FRandomStream Rng;
};
