// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Actor.h"
class ULightComponent;

class ALight : public AActor
{
public:
	using Super = AActor;
public:
	uint32 bEnabled;
	ULightComponent * GetLightComponent() const;
	void SetLightColor(FLinearColor NewLightColor);
	void SetMobility(EComponentMobility::Type InMobility);
	ALight();
	static UClass* StaticClass();
};
