// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Animation/AnimSequenceBase.h"
struct FAnimExtractContext;
struct FAnimationPoseData;

class UAnimSequence : public UAnimSequenceBase
{
public:
	using Super = UAnimSequenceBase;
public:
	UAnimSequence(const FObjectInitializer&);
	virtual void GetAnimationPose(FAnimationPoseData& OutAnimationPoseData, const FAnimExtractContext& ExtractionContext) const;
	UAnimSequence();
	static UClass* StaticClass();
};
