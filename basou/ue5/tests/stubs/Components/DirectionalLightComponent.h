// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/LightComponent.h"

class UDirectionalLightComponent : public ULightComponent
{
public:
	using Super = ULightComponent;
public:
	UDirectionalLightComponent(const FObjectInitializer&);
	void SetAtmosphereSunLight(bool bNewValue);
	UDirectionalLightComponent();
	static UClass* StaticClass();
};
