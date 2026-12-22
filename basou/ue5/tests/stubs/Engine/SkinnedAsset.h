// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class UPhysicsAsset;
class USkeleton;

class USkinnedAsset : public UObject
{
public:
	using Super = UObject;
public:
	virtual FBoxSphereBounds GetBounds() const;
	virtual int32 GetNumMaterials() const;
	virtual UPhysicsAsset * GetPhysicsAsset() const;
	virtual const USkeleton * GetSkeleton() const;
	USkinnedAsset();
	static UClass* StaticClass();
};
