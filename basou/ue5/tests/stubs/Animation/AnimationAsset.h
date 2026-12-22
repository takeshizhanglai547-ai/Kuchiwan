// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class USkeleton;

class UAnimationAsset : public UObject
{
public:
	using Super = UObject;
public:
	USkeleton * GetSkeleton() const;
	virtual float GetPlayLength() const;
	UAnimationAsset();
	static UClass* StaticClass();
protected:
	TObjectPtr< USkeleton > Skeleton;
};

struct FRootMotionMovementParams
{
public:
	void Clear();
	FRootMotionMovementParams();
};
struct FDeltaTimeRecord { FDeltaTimeRecord(); FDeltaTimeRecord(float); };
struct FAnimExtractContext { FAnimExtractContext(); FAnimExtractContext(double InCurrentTime, bool InbExtractRootMotion = false, FDeltaTimeRecord InDeltaTimeRecord = {}, bool InbLooping = false); };
