// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/ShapeComponent.h"

class UCapsuleComponent : public UShapeComponent
{
public:
	using Super = UShapeComponent;
public:
	float GetScaledCapsuleHalfHeight() const;
	float GetUnscaledCapsuleHalfHeight() const;
	void InitCapsuleSize(float InRadius, float InHalfHeight);
	void SetCapsuleSize(float InRadius, float InHalfHeight, bool bUpdateOverlaps = bool{});
	UCapsuleComponent();
	static UClass* StaticClass();
};
