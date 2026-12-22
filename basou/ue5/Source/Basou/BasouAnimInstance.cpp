#include "BasouAnimInstance.h"
#include "Basou.h"
#include "BasouData.h"
#include "Animation/AnimNodeBase.h"
#include "Animation/AnimSequence.h"
#include "Animation/AnimationAsset.h"
#include "Animation/AnimationPoseData.h"
#include "BoneContainer.h"
#include "BonePose.h"
#include "ReferenceSkeleton.h"

// ───────────────────────── 姿勢の計算（ワーカースレッド） ─────────────────────────

bool FBasouAnimProxy::Evaluate(FPoseContext& Output)
{
	EvaluateSamples(Output);
	return true;
}

bool FBasouAnimProxy::Evaluate_WithRoot(FPoseContext& Output, FAnimNode_Base* InRootNode)
{
	EvaluateSamples(Output);
	return true;
}

void FBasouAnimProxy::EvaluateSamples(FPoseContext& Output)
{
	Output.ResetToRefPose();

	// 上半身だけの動きのため、「spine_01 より先の骨か」を調べておく
	const FBoneContainer& Bones = Output.Pose.GetBoneContainer();
	const FReferenceSkeleton& Skeleton = Bones.GetReferenceSkeleton();
	TArray<bool> Upper;
	Upper.Init(false, Output.Pose.GetNumBones());
	FCompactPoseBoneIndex SpineBone(INDEX_NONE);
	for (const FCompactPoseBoneIndex Bone : Output.Pose.ForEachBoneIndex())
	{
		const FCompactPoseBoneIndex Parent = Bones.GetParentBoneIndex(Bone);
		const FName BoneName = Skeleton.GetBoneName(Bones.MakeMeshPoseIndex(Bone).GetInt());
		const bool bSpine = BoneName == FName(TEXT("spine_01"));
		if (BoneName == FName(TEXT("spine_02"))) { SpineBone = Bone; }
		Upper[Bone.GetInt()] = bSpine || (Parent.GetInt() != INDEX_NONE && Upper[Parent.GetInt()]);
	}

	bool bFirst = true;
	for (const FBasouAnimSample& S : Samples)
	{
		if (!S.Seq || S.Weight <= 0.001f) { continue; }
		FPoseContext Layer(Output);
		Layer.ResetToRefPose();
		FAnimationPoseData Data(Layer);
		const FAnimExtractContext Extract(S.Time, false, FDeltaTimeRecord(), S.bLoop);
		S.Seq->GetAnimationPose(Data, Extract);
		const float W = bFirst ? 1.f : FMath::Clamp(S.Weight, 0.f, 1.f);
		for (const FCompactPoseBoneIndex Bone : Output.Pose.ForEachBoneIndex())
		{
			if (S.bUpper && !Upper[Bone.GetInt()]) { continue; }
			FTransform Mixed;
			Mixed.Blend(Output.Pose[Bone], Layer.Pose[Bone], W);
			Output.Pose[Bone] = Mixed;
		}
		bFirst = false;
	}

	// 狙いの上下: 背骨を1本だけ、体の左右軸(メッシュのX)まわりに回す。骨ごとの軸の向きには頼らない
	if (FMath::Abs(AimPitch) > 0.5f && SpineBone.GetInt() != INDEX_NONE)
	{
		FQuat ParentRot = FQuat::Identity;
		for (FCompactPoseBoneIndex B = Bones.GetParentBoneIndex(SpineBone); B.GetInt() != INDEX_NONE; B = Bones.GetParentBoneIndex(B))
		{
			ParentRot = Output.Pose[B].GetRotation() * ParentRot;
		}
		const FQuat Tilt(FVector(1.0, 0.0, 0.0), FMath::DegreesToRadians(static_cast<double>(AimPitch)));
		FTransform& Spine = Output.Pose[SpineBone];
		Spine.SetRotation(ParentRot.Inverse() * Tilt * ParentRot * Spine.GetRotation());
	}
	Output.Pose.NormalizeRotations();
}

// ───────────────────────── 再生の管理（ゲームスレッド） ─────────────────────────

FAnimInstanceProxy* UBasouAnimInstance::CreateAnimInstanceProxy()
{
	return new FBasouAnimProxy(this);
}

void UBasouAnimInstance::DestroyAnimInstanceProxy(FAnimInstanceProxy* InProxy)
{
	delete static_cast<FBasouAnimProxy*>(InProxy);
}

const UAnimSequence* UBasouAnimInstance::Clip(FName Id)
{
	UBasouData* Data = UBasouData::Get(this);
	const UAnimSequence* Seq = Data ? Data->LoadClip(Id) : nullptr;
	// 骨組みが違う動きを再生すると壊れるので、合わないものは使わない
	if (Seq && CurrentSkeleton && Seq->GetSkeleton() != CurrentSkeleton) { return nullptr; }
	return Seq;
}

void UBasouAnimInstance::SetStyle(FName InIdle, FName InWalk, FName InRun, FName InSprint)
{
	IdleClip = InIdle;
	WalkClip = InWalk;
	RunClip = InRun;
	SprintClip = InSprint;
}

void UBasouAnimInstance::SetLocomotion(float SpeedCm, bool bInCrouch, bool bInAir, float VerticalSpeed)
{
	Speed = SpeedCm;
	bCrouch = bInCrouch;
	bAir = bInAir;
	VSpeed = VerticalSpeed;
}

float UBasouAnimInstance::PlayAction(FName ClipId, float Fade, bool bLoop, float Rate, bool bUpper)
{
	const UAnimSequence* Seq = Clip(ClipId);
	if (!Seq) { return 0.f; }
	if (bLoop)
	{
		// 同じループ動作を毎フレーム呼ばれても頭に戻さない
		for (FLayer& L : Layers)
		{
			if (L.Clip == ClipId && L.bLoop && L.Target > 0.f) { L.Rate = Rate; return L.Length; }
		}
	}
	const float FadeSpeed = 1.f / FMath::Max(Fade, 0.01f);
	for (FLayer& L : Layers)
	{
		if (L.bUpper == bUpper) { L.Target = 0.f; L.FadeSpeed = FadeSpeed; }
	}
	FLayer N;
	N.Clip = ClipId;
	N.Seq = Seq;
	N.Length = FMath::Max(0.05f, Seq->GetPlayLength());
	N.FadeSpeed = FadeSpeed;
	N.Rate = Rate;
	N.bLoop = bLoop;
	N.bUpper = bUpper;
	Layers.Add(N);
	return N.Length / FMath::Max(0.05f, Rate);
}

void UBasouAnimInstance::StopAction(float Fade)
{
	for (FLayer& L : Layers) { L.Target = 0.f; L.FadeSpeed = 1.f / FMath::Max(Fade, 0.01f); }
}

void UBasouAnimInstance::StopUpper(float Fade)
{
	for (FLayer& L : Layers)
	{
		if (L.bUpper) { L.Target = 0.f; L.FadeSpeed = 1.f / FMath::Max(Fade, 0.01f); }
	}
}

void UBasouAnimInstance::AddLoop(TArray<FBasouAnimSample>& Out, FName Id, double Time, float Weight)
{
	if (Weight <= 0.001f) { return; }
	const UAnimSequence* Seq = Clip(Id);
	if (!Seq) { return; }
	FBasouAnimSample S;
	S.Seq = Seq;
	const double Len = FMath::Max(0.05, static_cast<double>(Seq->GetPlayLength()));
	S.Time = FMath::Fmod(Time, Len);
	S.Weight = Weight;
	Out.Add(S);
}

void UBasouAnimInstance::NativeUpdateAnimation(float DeltaSeconds)
{
	Super::NativeUpdateAnimation(DeltaSeconds);

	SmoothSpeed = FMath::FInterpTo(SmoothSpeed, Speed, DeltaSeconds, 9.f);
	CrouchWeight = FMath::FInterpTo(CrouchWeight, bCrouch ? 1.f : 0.f, DeltaSeconds, 9.f);
	AirWeight = FMath::FInterpTo(AirWeight, bAir ? 1.f : 0.f, DeltaSeconds, 12.f);
	IdleTime += DeltaSeconds;

	constexpr float WalkAt = 130.f;
	constexpr float RunAt = 420.f;
	constexpr float SprintAt = 820.f;
	const float WWalk = FMath::Clamp(SmoothSpeed / WalkAt, 0.f, 1.f);
	const float WRun = FMath::Clamp((SmoothSpeed - WalkAt) / (RunAt - WalkAt), 0.f, 1.f);
	const float WSprint = FMath::Clamp((SmoothSpeed - RunAt) / (SprintAt - RunAt), 0.f, 1.f);

	// 足運びの位相(0..1)を共有する。速いほど早く回す
	const UAnimSequence* Walk = Clip(WalkClip);
	const UAnimSequence* Run = Clip(RunClip);
	const UAnimSequence* Sprint = Clip(SprintClip);
	const double LWalk = Walk ? Walk->GetPlayLength() : 1.0;
	const double LRun = Run ? Run->GetPlayLength() : 0.7;
	const double LSprint = Sprint ? Sprint->GetPlayLength() : 0.6;
	const double CycleLen = FMath::Max(0.2, FMath::Lerp(FMath::Lerp(LWalk, LRun, static_cast<double>(WRun)), LSprint, static_cast<double>(WSprint)));
	const double Stride = SmoothSpeed < WalkAt ? FMath::Clamp(SmoothSpeed / WalkAt, 0.35f, 1.f) : (SmoothSpeed > SprintAt ? SmoothSpeed / SprintAt : 1.f);
	Phase = FMath::Frac(Phase + DeltaSeconds * Stride / CycleLen);

	TArray<FBasouAnimSample> Out;
	AddLoop(Out, IdleClip, IdleTime, 1.f);
	AddLoop(Out, WalkClip, Phase * LWalk, WWalk);
	AddLoop(Out, RunClip, Phase * LRun, WRun);
	if (SprintClip != RunClip) { AddLoop(Out, SprintClip, Phase * LSprint, WSprint); }
	if (CrouchWeight > 0.01f)
	{
		AddLoop(Out, TEXT("crouch_idle"), IdleTime, CrouchWeight);
		AddLoop(Out, TEXT("crouch_walk"), Phase * LWalk, CrouchWeight * WWalk);
	}
	if (AirWeight > 0.01f) { AddLoop(Out, VSpeed > 150.f ? TEXT("jump") : TEXT("fall"), IdleTime, AirWeight); }

	for (int32 I = Layers.Num() - 1; I >= 0; --I)
	{
		FLayer& L = Layers[I];
		const UAnimSequence* Seq = L.Seq.Get();
		L.Time += DeltaSeconds * L.Rate;
		if (!L.bLoop && L.Target > 0.f)
		{
			// 終わりぎわに自然に抜ける
			const float FadeOut = FMath::Min(0.2f, L.Length * 0.35f);
			if (L.Time >= L.Length - FadeOut) { L.Target = 0.f; L.FadeSpeed = 1.f / FMath::Max(FadeOut, 0.05f); }
		}
		L.Weight = FMath::FInterpConstantTo(L.Weight, L.Target, DeltaSeconds, L.FadeSpeed);
		if (!Seq || (L.Target <= 0.f && L.Weight <= 0.f)) { Layers.RemoveAt(I); }
	}
	for (const FLayer& L : Layers)
	{
		FBasouAnimSample S;
		S.Seq = L.Seq.Get();
		S.Time = L.bLoop ? FMath::Fmod(L.Time, static_cast<double>(L.Length)) : FMath::Clamp(L.Time, 0.0, static_cast<double>(L.Length));
		S.Weight = FMath::SmoothStep(0.f, 1.f, L.Weight);
		S.bLoop = L.bLoop;
		S.bUpper = L.bUpper;
		Out.Add(S);
	}

	FBasouAnimProxy& Proxy = GetProxyOnGameThread<FBasouAnimProxy>();
	Proxy.Samples = MoveTemp(Out);
	Proxy.AimPitch = FMath::FInterpTo(Proxy.AimPitch, AimPitch, DeltaSeconds, 14.f);
}
