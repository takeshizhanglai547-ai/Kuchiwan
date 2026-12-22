// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Application/SlateApplicationBase.h"

class FSlateApplication : public FSlateApplicationBase
{
public:
	FSlateApplication();
	void Tick(ESlateTickType TickType);
	static void Create();
	static FSlateApplication & Get();
	static bool IsInitialized();
protected:
	float Scale;
};
