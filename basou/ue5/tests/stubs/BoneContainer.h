// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "BoneIndices.h"
#include "ReferenceSkeleton.h"
struct FBoneIndexType;
struct FCompactPoseBoneIndex;
struct FMeshPoseBoneIndex;
class USkeletalMesh;

struct FBoneContainer
{
public:
	FBoneContainer();
	bool Contains(FBoneIndexType NewIndex) const;
	const int32 GetNumBones() const;
	int32 GetParentBoneIndex(const int32 BoneIndex) const;
	FCompactPoseBoneIndex GetParentBoneIndex(const FCompactPoseBoneIndex& BoneIndex) const;
	const FReferenceSkeleton & GetReferenceSkeleton() const;
	USkeletalMesh * GetSkeletalMeshAsset() const;
	const bool IsValid() const;
	FMeshPoseBoneIndex MakeMeshPoseIndex(const FCompactPoseBoneIndex& BoneIndex) const;
	void Reset();
protected:
	TWeakObjectPtr< UObject > Asset;
};
