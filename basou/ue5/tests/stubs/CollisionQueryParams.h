// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class AActor;

struct FCollisionResponseParams
{
public:
	FCollisionResponseParams();
};

struct FCollisionQueryParams
{
public:
	FCollisionQueryParams(FName InTraceTag, bool bInTraceComplex = bool{}, const AActor* InIgnoreActor = nullptr);
	FCollisionQueryParams();
	void AddIgnoredActor(const uint32 InIgnoreActorID);
	void AddIgnoredActor(const AActor* InIgnoreActor);
	FString ToString();
};
struct FCollisionObjectQueryParams { enum InitType { AllObjects, AllStaticObjects, AllDynamicObjects }; FCollisionObjectQueryParams(); FCollisionObjectQueryParams(ECollisionChannel); FCollisionObjectQueryParams(InitType); void AddObjectTypesToQuery(ECollisionChannel); };
