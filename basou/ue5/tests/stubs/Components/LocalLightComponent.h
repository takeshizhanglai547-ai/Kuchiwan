// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/LightComponent.h"

class ULocalLightComponent : public ULightComponent
{
public:
	using Super = ULightComponent;
public:
	void SetAttenuationRadius(float NewRadius);
	virtual FBox GetBoundingBox() const;
	ULocalLightComponent();
	static UClass* StaticClass();
};
