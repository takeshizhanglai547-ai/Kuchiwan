// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class FSlateRenderer;

class FSlateApplicationBase
{
public:
	FSlateRenderer * GetRenderer() const;
	static FSlateApplicationBase & Get();
	static bool IsInitialized();
	FSlateApplicationBase();
};
