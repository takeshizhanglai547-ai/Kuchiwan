// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class FSlateFontMeasure;

class FSlateRenderer
{
public:
	void Destroy();
	TSharedRef< FSlateFontMeasure > GetFontMeasureService() const;
	bool Initialize();
	FSlateRenderer();
};
