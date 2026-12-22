#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouGameMode.h"
#include "BasouPolice.generated.h"

class ABasouNpc;
class ABasouVehicle;

/** 手配度0〜5。数値はウェブ版 src/npc/wanted_core.js と同じ。
 *  犯罪 → 目撃者が通報（または警官が直接見る）→ 熱量が上がる → ★ → 出動 → 見失えば消える */
UCLASS()
class BASOU_API ABasouPolice : public AActor
{
	GENERATED_BODY()
public:
	ABasouPolice();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	int32 GetLevel() const { return Level; }
	bool IsSeen() const { return bSeen; }
	/** 逃げ切りの進み具合 0..1 */
	float SearchProgress() const;
	/** 逮捕の進み具合 0..1 */
	float ArrestProgress() const { return FMath::Clamp(ArrestTime / 1.7f, 0.f, 1.f); }
	FVector LastKnown() const { return Last; }

	void OnCrime(const FBasouCrime& Crime);
	/** 通報が届いた */
	void Report(int32 Severity, const FVector& At);
	void SetLevel(int32 NewLevel);
	void Clear();

private:
	void AddHeat(float Amount, const FVector& At);
	static int32 LevelOf(float InHeat);
	void Dispatch();
	void Shout();
	bool CanSee(const AActor* Eye) const;

	UPROPERTY() TArray<TObjectPtr<ABasouNpc>> Cops;
	UPROPERTY() TArray<TObjectPtr<ABasouVehicle>> Cars;
	int32 Level = 0;
	float Heat = 0.f;
	bool bSeen = false;
	FVector Last = FVector::ZeroVector;
	float SearchTime = 0.f;
	float ArrestTime = 0.f;
	float DispatchTime = 0.f;
	float LookTime = 0.f;
	float ShoutTime = 0.f;
	FRandomStream Rng;
};
