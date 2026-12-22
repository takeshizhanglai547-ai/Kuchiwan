// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"

class UInputModifier : public UObject
{
public:
	using Super = UObject;
public:
	UInputModifier();
	static UClass* StaticClass();
};

class UInputModifierNegate : public UInputModifier
{
public:
	using Super = UInputModifier;
public:
	bool bY;
	UInputModifierNegate();
	static UClass* StaticClass();
};

class UInputModifierSwizzleAxis : public UInputModifier
{
public:
	using Super = UInputModifier;
public:
	UInputModifierSwizzleAxis();
	static UClass* StaticClass();
};
