// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/SceneComponent.h"

class UExponentialHeightFogComponent : public USceneComponent
{
public:
	using Super = USceneComponent;
public:
	UExponentialHeightFogComponent(const FObjectInitializer&);
	void SetFogDensity(float Value);
	UExponentialHeightFogComponent();
	static UClass* StaticClass();
};
