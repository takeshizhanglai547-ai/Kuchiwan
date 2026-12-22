// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Fonts/SlateFontInfo.h"
class FSlateFontCache;

class FSlateFontMeasure
{
public:
	FVector2D Measure(const FText& Text, const FSlateFontInfo& InFontInfo, float FontScale = float{}) const;
	FVector2D Measure(FStringView Text, const FSlateFontInfo& InFontInfo, float FontScale = float{}) const;
	FVector2D Measure(FStringView Text, int32 StartIndex, int32 EndIndex, const FSlateFontInfo& InFontInfo, bool IncludeKerningWithPrecedingChar, float FontScale = float{}) const;
	static TSharedRef< FSlateFontMeasure > Create(const TSharedRef< FSlateFontCache >& FontCache);
	FSlateFontMeasure();
};
