// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class FTextureResource;

class UTexture : public UObject
{
public:
	using Super = UObject;
public:
	uint8 SRGB;
	const FTextureResource * GetResource() const;
	virtual void UpdateResource();
	virtual bool Modify(bool bAlwaysMarkDirty);
	UTexture();
	static UClass* StaticClass();
};
