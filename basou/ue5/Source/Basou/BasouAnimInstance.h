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
	/** 腰の高さが座面基準の動き */
	bool bAbs = false;
	/** 腰の曲がりをどれだけ残すか */
	float Stoop = 1.f;
};

/** 別スレッドで骨の姿勢を計算する側。Samples を上から順に重ねて混ぜる */
struct FBasouAnimProxy : public FAnimInstanceProxy
{
	FBasouAnimProxy() {}
	explicit FBasouAnimProxy(UAnimInstance* Instance) : FAnimInstanceProxy(Instance) {}

	TArray<FBasouAnimSample> Samples;
	/** 狙うときの上半身の上下（度） */
	float AimPitch = 0.f;
	/** 動きを作ったときの骨組み（cm）。Z=0 なら合わせない */
	FVector AnimPelvis = FVector::ZeroVector;
	double AnimUp = 0.0;
	/** 体格: 脚の長さの比と、腰の曲がり（ラジアン） */
	double Leg = 1.0;
	float BodyStoop = 0.f;
	/** 腕の開き（ラジアン） */
	float ArmOpen = 0.f;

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
	/** 体格と、遅い順に並べた移動の動き（婆さん専用の歩き方など）を決める */
	void SetBody(FName Archetype, uint32 InSeed, const TArray<FName>& InGaits);
	/** 物を手に持っている間は、普通の立ち姿だけにする */
	void SetHolding(bool bInHolding) { bHolding = bInHolding; }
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
	/** Time は秒。bPhase なら 0..1 の位相 */
	void AddLoop(TArray<FBasouAnimSample>& Out, FName Id, double Time, float Weight, bool bPhase = false);

	/** 移動の段: 速さ → 前後2つの動きの配合と、足が滑らない位相の速さ */
	struct FGait { int32 A = 0; int32 B = 0; float Mix = 0.f; float Idle = 1.f; double Rate = 0.0; };
	FGait PickGait(const TArray<FName>& Names, double SpeedCm);

	/** その人の n 番目の立ち姿（手を前で重ねる、腕組みなど）。人ごとの癖で、しばらくすると次へ替わる */
	FName StandName(int32 N);
	/** 立っている間の姿勢を足す。Idle = 立ち止まっている度合い(0..1) */
	void AddStand(TArray<FBasouAnimSample>& Out, float Idle, float DeltaSeconds);

	uint32 Seed = 0;
	TArray<FName> Stands;
	FName StandNow;
	FName StandPrev;
	float StandMix = 1.f;
	double StandTime = 0.0;
	bool bHolding = false;
	/** 太い服の人が立つとき、腕をどれだけ開くか（ラジアン） */
	float ArmOpen = 0.f;
	TArray<FName> Gaits;
	double Leg = 1.0;
	float BodyStoop = 0.f;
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
