// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"

struct FReferenceSkeleton
{
public:
	FReferenceSkeleton(bool bInOnlyOneRootAllowed = bool{});
	FName GetBoneName(const int32 BoneIndex) const;
	bool IsValidIndex(int32 Index) const;
	FReferenceSkeleton();
};

struct FMeshBoneInfo
{
public:
	FName Name;
	FMeshBoneInfo();
};
