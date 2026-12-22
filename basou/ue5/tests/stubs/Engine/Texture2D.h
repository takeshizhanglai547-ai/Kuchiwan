// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Engine/Texture.h"

class UTexture2D : public UTexture
{
public:
	using Super = UTexture;
public:
	UTexture2D(const FObjectInitializer&);
	int32 GetSizeX() const;
	int32 GetSizeY() const;
	UTexture2D();
	static UClass* StaticClass();
};
