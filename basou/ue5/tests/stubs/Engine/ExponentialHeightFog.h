// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Actor.h"
class UExponentialHeightFogComponent;

class AExponentialHeightFog : public AActor
{
public:
	using Super = AActor;
public:
	AExponentialHeightFog(const FObjectInitializer&);
	uint32 bEnabled;
	UExponentialHeightFogComponent * GetComponent() const;
	AExponentialHeightFog();
	static UClass* StaticClass();
};
