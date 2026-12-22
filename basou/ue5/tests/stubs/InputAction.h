// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "InputActionValue.h"
class UInputModifier;
// 未知の列挙 EInputActionValueType

class UInputAction : public UObject
{
public:
	using Super = UObject;
public:
	bool bTriggerWhenPaused;
	TArray< TObjectPtr< UInputModifier > > Modifiers;
	EInputActionValueType ValueType;
	UInputAction();
	static UClass* StaticClass();
};

struct FInputActionInstance
{
public:
	FInputActionInstance();
	FInputActionInstance(const UInputAction* InSourceAction);
	TObjectPtr< const UInputAction > GetSourceAction() const;
};
