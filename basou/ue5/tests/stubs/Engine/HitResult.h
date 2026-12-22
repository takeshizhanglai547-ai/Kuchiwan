// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class AActor;
class UPrimitiveComponent;

struct FHitResult
{
public:
	FHitResult(AActor* InActor, UPrimitiveComponent* InComponent, FVector const& HitLoc, FVector const& HitNorm);
	FHitResult(FVector Start, FVector End);
	FHitResult(ENoInit NoInit);
	FHitResult(EForceInit InInit);
	FHitResult();
	FHitResult(float InTime);
	FName BoneName;
	float Distance;
	FVector_NetQuantizeNormal ImpactNormal;
	FVector_NetQuantize ImpactPoint;
	int32 Item;
	float Time;
	AActor * GetActor() const;
	UPrimitiveComponent * GetComponent() const;
	void Init(FVector Start, FVector End);
	void Init();
	void Reset(float InTime = float{}, bool bPreserveTraceData = bool{});
	FString ToString();
};
