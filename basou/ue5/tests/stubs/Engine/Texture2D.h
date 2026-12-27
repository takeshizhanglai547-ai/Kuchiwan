// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Containers/ArrayView.h"
#include "Engine/Texture.h"
#include "PixelFormat.h"
// 未知の列挙 EPixelFormat

class UTexture2D : public UTexture
{
public:
	using Super = UTexture;
public:
	UTexture2D(const FObjectInitializer&);
	int32 GetSizeX() const;
	int32 GetSizeY() const;
	static UTexture2D * CreateTransient(int32 InSizeX, int32 InSizeY, EPixelFormat InFormat, const FName InName, TConstArrayView64< uint8 > InImageData);
	UTexture2D();
	static UClass* StaticClass();
};
