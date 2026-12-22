// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "EnhancedActionKeyMapping.h"
#include "InputCoreTypes.h"
class UInputAction;

class UInputMappingContext : public UObject
{
public:
	using Super = UObject;
public:
	FEnhancedActionKeyMapping & MapKey(const UInputAction* Action, FKey ToKey);
	UInputMappingContext();
	static UClass* StaticClass();
};
