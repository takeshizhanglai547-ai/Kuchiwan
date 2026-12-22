#pragma once

#include "CoreMinimal.h"
#include "Animation/AnimInstance.h"
#include "Animation/AnimInstanceProxy.h"
#include "BasouAnimInstance.generated.h"

class UAnimSequence;

/** 1フレームぶんの「どの動きを・何秒目で・どれだけ混ぜるか」 */
struct FBasouAnimSample
{
	const UAnimSequence* Seq = nullptr;
	double Time = 0.0;
	float Weight = 0.f;
	bool bLoop = true;
	bool bUpper = false;
};

/** 別スレッドで骨の姿勢を計算する側。Samples を上から順に重ねて混ぜる */
struct FBasouAnimProxy : public FAnimInstanceProxy
{
	FBasouAnimProxy() {}
	explicit FBasouAnimProxy(UAnimInstance* Instance) : FAnimInstanceProxy(Instance) {}

	TArray<FBasouAnimSample> Samples;
	/** 狙うときの上半身の上下（度） */
	float AimPitch = 0.f;

protected:
	virtual bool Evaluate(FPoseContext& Output) override;
	virtual bool Evaluate_WithRoot(FPoseContext& Output, FAnimNode_Base* InRootNode) override;

private:
	void EvaluateSamples(FPoseContext& Output);
};

/**
 * アニメーションBPを使わず、C++だけで動きを滑らかに混ぜる仕組み。
 *  - 下地: 待機 → 歩き → 走り（速さで自動ブレンド。足運びの位相をそろえる）
 *  - その上: 攻撃・ジャンプなど1回きりの動き（全身 or 上半身だけ）を重ねる
 */
UCLASS(Transient)
class BASOU_API UBasouAnimInstance : public UAnimInstance
{
	GENERATED_BODY()
public:
	virtual void NativeUpdateAnimation(float DeltaSeconds) override;

	/** 移動の状態。SpeedCm は水平の速さ(cm/s) */
	void SetLocomotion(float SpeedCm, bool bInCrouch, bool bInAir, float VerticalSpeed);
	/** 歩き・走り・待機の動きを差し替える（婆さん専用の歩き方など） */
	void SetStyle(FName InIdle, FName InWalk, FName InRun, FName InSprint);
	/** 動きを再生する。戻り値 = 長さ（秒。再生できなければ 0） */
	float PlayAction(FName Clip, float Fade = 0.15f, bool bLoop = false, float Rate = 1.f, bool bUpper = false);
	void StopAction(float Fade = 0.2f);
	void StopUpper(float Fade = 0.2f);
	bool IsActing() const { return Layers.Num() > 0; }
	FName CurrentAction() const { return Layers.Num() > 0 ? Layers.Last().Clip : NAME_None; }
	float AimPitch = 0.f;

protected:
	virtual FAnimInstanceProxy* CreateAnimInstanceProxy() override;
	virtual void DestroyAnimInstanceProxy(FAnimInstanceProxy* InProxy) override;

private:
	struct FLayer
	{
		FName Clip;
		TWeakObjectPtr<const UAnimSequence> Seq;
		double Time = 0.0;
		float Length = 1.f;
		float Weight = 0.f;
		float Target = 1.f;
		float FadeSpeed = 6.f;
		float Rate = 1.f;
		bool bLoop = false;
		bool bUpper = false;
	};
	TArray<FLayer> Layers;

	const UAnimSequence* Clip(FName Id);
	void AddLoop(TArray<FBasouAnimSample>& Out, FName Id, double Time, float Weight);

	FName IdleClip = TEXT("idle");
	FName WalkClip = TEXT("walk");
	FName RunClip = TEXT("run");
	FName SprintClip = TEXT("run");
	float Speed = 0.f;
	float SmoothSpeed = 0.f;
	float CrouchWeight = 0.f;
	float AirWeight = 0.f;
	float VSpeed = 0.f;
	bool bCrouch = false;
	bool bAir = false;
	double Phase = 0.0;
	double IdleTime = 0.0;
};
