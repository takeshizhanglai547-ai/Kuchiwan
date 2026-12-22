// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/LightComponentBase.h"

class USkyLightComponent : public ULightComponentBase
{
public:
	using Super = ULightComponentBase;
public:
	USkyLightComponent(const FObjectInitializer&);
	void SetIntensity(float NewIntensity);
	void SetLightColor(FLinearColor NewLightColor);
	void SetRealTimeCapture(bool bInRealTimeCapture);
	USkyLightComponent();
	static UClass* StaticClass();
};
