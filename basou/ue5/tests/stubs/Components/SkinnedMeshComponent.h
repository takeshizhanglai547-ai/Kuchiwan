// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/MeshComponent.h"
class UMaterialInterface;
class UPhysicsAsset;
class USkeletalMesh;

class USkinnedMeshComponent : public UMeshComponent
{
public:
	using Super = UMeshComponent;
public:
	TObjectPtr< USkeletalMesh > SkeletalMesh;
	EVisibilityBasedAnimTickOption VisibilityBasedAnimTickOption;
	int32 GetBoneIndex(FName BoneName) const;
	FName GetBoneName(int32 BoneIndex) const;
	int32 GetNumBones() const;
	UPhysicsAsset * GetPhysicsAsset() const;
	virtual void SetSkeletalMesh(USkeletalMesh* NewMesh, bool bReinitPose = bool{});
	virtual UMaterialInterface * GetMaterial(int32 ElementIndex) const;
	virtual int32 GetNumMaterials() const;
	virtual void BeginPlay();
	USkinnedMeshComponent();
	static UClass* StaticClass();
};
