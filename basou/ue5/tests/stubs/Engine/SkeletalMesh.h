// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Engine/SkinnedAsset.h"
struct FSkeletalMaterial;
class UBodySetup;
class UPhysicsAsset;
class USkeleton;

class USkeletalMesh : public USkinnedAsset
{
public:
	using Super = USkinnedAsset;
public:
	USkeletalMesh(const FObjectInitializer&);
	TObjectPtr< UBodySetup > BodySetup;
	TArray< FSkeletalMaterial > Materials;
	TObjectPtr< USkeleton > Skeleton;
	void Build();
	void Clear();
	void CreateBodySetup();
	UBodySetup * GetBodySetup() const;
	virtual FBoxSphereBounds GetBounds() const;
	virtual UPhysicsAsset * GetPhysicsAsset() const;
	virtual USkeleton * GetSkeleton() const;
	USkeletalMesh();
	static UClass* StaticClass();
};
