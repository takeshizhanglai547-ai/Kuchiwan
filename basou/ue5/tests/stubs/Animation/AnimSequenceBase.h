// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Animation/AnimationAsset.h"
struct FAnimExtractContext;
struct FAnimationPoseData;

class UAnimSequenceBase : public UAnimationAsset
{
public:
	using Super = UAnimationAsset;
public:
	bool bLoop;
	virtual void GetAnimationPose(FAnimationPoseData& OutPoseData, const FAnimExtractContext& ExtractionContext) const;
	virtual float GetPlayLength() const;
	UAnimSequenceBase();
	static UClass* StaticClass();
};
