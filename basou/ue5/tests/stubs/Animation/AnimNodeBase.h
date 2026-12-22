// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "BonePose.h"
struct FAnimInstanceProxy;
struct FBoneContainer;

struct FPoseContext
{
public:
	FPoseContext(FAnimInstanceProxy* InAnimInstanceProxy, bool bInExpectsAdditivePose = bool{});
	FPoseContext(const FPoseContext& SourceContext, bool bInOverrideExpectsAdditivePose = bool{});
	FPoseContext(const FBoneContainer& InRequiredBones, bool bInExpectsAdditivePose = bool{});
	FCompactPose Pose;
	void ResetToRefPose();
	FPoseContext();
};
