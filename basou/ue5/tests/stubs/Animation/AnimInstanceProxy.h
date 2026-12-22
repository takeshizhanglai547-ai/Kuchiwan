// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
struct FAnimNode_Base;
struct FPoseContext;
class UAnimInstance;
class USkeletalMeshComponent;
class USkeleton;

struct FAnimInstanceProxy
{
public:
	FAnimInstanceProxy();
	FAnimInstanceProxy(UAnimInstance* Instance);
	FAnimInstanceProxy(const FAnimInstanceProxy&);
	const FTransform & GetActorTransform() const;
	const FTransform & GetComponentTransform() const;
	float GetDeltaSeconds() const;
	USkeleton * GetSkeleton() const;
	virtual ~FAnimInstanceProxy();
protected:
	USkeletalMeshComponent * SkeletalMeshComponent;
	USkeleton * Skeleton;
	virtual bool Evaluate(FPoseContext& Output);
	virtual bool Evaluate_WithRoot(FPoseContext& Output, FAnimNode_Base* InRootNode);
	virtual void Initialize(UAnimInstance* InAnimInstance);
	virtual void Update(float DeltaSeconds);
};
