// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/PrimitiveComponent.h"
class UBodySetup;

class UShapeComponent : public UPrimitiveComponent
{
public:
	using Super = UPrimitiveComponent;
public:
	virtual UBodySetup * GetBodySetup() const;
	UShapeComponent();
	static UClass* StaticClass();
};
