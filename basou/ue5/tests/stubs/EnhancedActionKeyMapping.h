// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "InputCoreTypes.h"
class UInputAction;
class UInputModifier;

struct FEnhancedActionKeyMapping
{
public:
	FEnhancedActionKeyMapping(const FEnhancedActionKeyMapping&);
	FEnhancedActionKeyMapping(FEnhancedActionKeyMapping&&);
	FEnhancedActionKeyMapping(const UInputAction* InAction, const FKey InKey);
	FKey Key;
	TArray< TObjectPtr< UInputModifier > > Modifiers;
	FEnhancedActionKeyMapping();
};
