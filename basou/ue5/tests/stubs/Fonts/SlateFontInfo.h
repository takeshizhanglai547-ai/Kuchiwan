// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Fonts/CompositeFont.h"

struct FFontOutlineSettings
{
public:
	FFontOutlineSettings();
	FFontOutlineSettings(int32 InOutlineSize, FLinearColor InColor = FLinearColor{});
};

struct FSlateFontInfo
{
public:
	FSlateFontInfo(TSharedPtr< const FCompositeFont > InCompositeFont, const float InSize, const FName& InTypefaceFontName = FName(), const FFontOutlineSettings& InOutlineSettings = FFontOutlineSettings());
	FSlateFontInfo(const WIDECHAR* InFontName, float InSize = float{}, EFontHinting InHinting = EFontHinting{});
	FSlateFontInfo(const ANSICHAR* InFontName, float InSize = float{}, EFontHinting InHinting = EFontHinting{});
	FSlateFontInfo(const FName& InFontName, float InSize = float{}, EFontHinting InHinting = EFontHinting{});
	FSlateFontInfo();
	FSlateFontInfo(const UObject* InFontObject, const float InSize, const FName& InTypefaceFontName = FName(), const FFontOutlineSettings& InOutlineSettings = FFontOutlineSettings());
	FSlateFontInfo(const FString& InFontName, float InSize, EFontHinting InHinting = EFontHinting{}, const FFontOutlineSettings& InOutlineSettings = FFontOutlineSettings());
	TSharedPtr< const FCompositeFont > CompositeFont;
	FFontOutlineSettings OutlineSettings;
	float Size;
};
