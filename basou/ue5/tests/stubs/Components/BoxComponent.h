// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/ShapeComponent.h"

class UBoxComponent : public UShapeComponent
{
public:
	using Super = UShapeComponent;
public:
	UBoxComponent(const FObjectInitializer&);
	void SetBoxExtent(FVector InBoxExtent, bool bUpdateOverlaps = bool{});
	UBoxComponent();
	static UClass* StaticClass();
};
