// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Fonts/CompositeFont.h"
struct FFontCharacter;

class UFont : public UObject
{
public:
	using Super = UObject;
public:
	UFont(const FObjectInitializer&);
	TArray< FFontCharacter > Characters;
	FCompositeFont CompositeFont;
	UFont();
	static UClass* StaticClass();
};
