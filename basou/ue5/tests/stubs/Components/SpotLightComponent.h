// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/PointLightComponent.h"

class USpotLightComponent : public UPointLightComponent
{
public:
	using Super = UPointLightComponent;
public:
	USpotLightComponent(const FObjectInitializer&);
	void SetOuterConeAngle(float NewOuterConeAngle);
	USpotLightComponent();
	static UClass* StaticClass();
};
