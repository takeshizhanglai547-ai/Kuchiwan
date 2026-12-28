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

/** 上半身だけの動きを、骨ごとにどれだけ効かせるか */
static float UpperWeight(const FString& Bone, float Parent)
{
	if (Bone == TEXT("spine_01")) { return 0.3f; }
	if (Bone == TEXT("spine_02")) { return 0.6f; }
	if (Bone == TEXT("spine_03")) { return 0.85f; }
	if (Bone == TEXT("neck_01") || Bone == TEXT("head")) { return 0.65f; }
	if (Bone.StartsWith(TEXT("clavicle"))) { return 1.f; }
	return Parent;   // 腕と指は鎖骨から 1 を受け継ぐ。腰と脚は 0 のまま
}

void FBasouAnimProxy::EvaluateSamples(FPoseContext& Output)
{
	Output.ResetToRefPose();

	const FBoneContainer& Bones = Output.Pose.GetBoneContainer();
	const FReferenceSkeleton& Skeleton = Bones.GetReferenceSkeleton();
	const int32 Num = Output.Pose.GetNumBones();
	TArray<float> Upper;
	Upper.Init(0.f, Num);
	TArray<FVector> Rest;            // この体の骨の長さ。動きからは「回転」だけをもらう
	Rest.Init(FVector::ZeroVector, Num);
	const FCompactPoseBoneIndex NoBone(INDEX_NONE);
	FCompactPoseBoneIndex Pelvis = NoBone;
	FCompactPoseBoneIndex SpineBone = NoBone;
	FCompactPoseBoneIndex Bend[5] = { NoBone, NoBone, NoBone, NoBone, NoBone };
	static const TCHAR* BendNames[5] = { TEXT("spine_01"), TEXT("spine_02"), TEXT("spine_03"), TEXT("neck_01"), TEXT("head") };
	FCompactPoseBoneIndex Arms[2] = { NoBone, NoBone };
	double ThighZ = 0.0;
	for (const FCompactPoseBoneIndex Bone : Output.Pose.ForEachBoneIndex())
	{
		const int32 I = Bone.GetInt();
		const FCompactPoseBoneIndex Parent = Bones.GetParentBoneIndex(Bone);
		const FString BoneName = Skeleton.GetBoneName(Bones.MakeMeshPoseIndex(Bone).GetInt()).ToString();
		Rest[I] = Output.Pose[Bone].GetTranslation();
		Upper[I] = UpperWeight(BoneName, Parent.GetInt() != INDEX_NONE ? Upper[Parent.GetInt()] : 0.f);
		if (BoneName == TEXT("pelvis")) { Pelvis = Bone; }
		else if (BoneName == TEXT("thigh_l")) { ThighZ = Rest[I].Z; }
		else if (BoneName == TEXT("upperarm_l")) { Arms[0] = Bone; }
		else if (BoneName == TEXT("upperarm_r")) { Arms[1] = Bone; }
		for (int32 K = 0; K < 5; ++K) { if (BoneName == BendNames[K]) { Bend[K] = Bone; } }
	}
	SpineBone = Bend[1];
	const bool bFit = AnimPelvis.Z > 1.0;

	bool bFirst = true;
	float Stoop = 1.f;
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
			const int32 I = Bone.GetInt();
			const float BoneW = S.bUpper ? W * Upper[I] : W;
			if (BoneW <= 0.f) { continue; }
			FTransform To = Layer.Pose[Bone];
			if (Bone != Pelvis) { To.SetTranslation(Rest[I]); }
			else if (S.bUpper) { To.SetTranslation(Output.Pose[Bone].GetTranslation()); }
			else if (bFit)
			{
				// 腰: 基準の体との差を脚の長さに合わせて縮める。座る動きだけは座面の高さを守る
				const FVector P = To.GetTranslation();
				FVector Q = Rest[I] + (P - AnimPelvis) * Leg;
				if (S.bAbs) { Q.Z = P.Z - AnimUp - ThighZ; }
				To.SetTranslation(Q);
			}
			FTransform Mixed;
			Mixed.Blend(Output.Pose[Bone], To, BoneW);
			Output.Pose[Bone] = Mixed;
		}
		if (!S.bUpper) { Stoop = FMath::Lerp(Stoop, S.Stoop, W); }
		bFirst = false;
	}

	// 年寄りの腰の曲がり。背骨3本で前へ曲げ、首と頭で少し起こす
	const double Lean = static_cast<double>(BodyStoop * Stoop);
	if (Lean > 0.001)
	{
		for (int32 K = 0; K < 5; ++K)
		{
			if (Bend[K].GetInt() == INDEX_NONE) { continue; }
			FTransform& T = Output.Pose[Bend[K]];
			T.SetRotation(FQuat(FVector(1.0, 0.0, 0.0), K < 3 ? -Lean / 3.0 : Lean * 0.42) * T.GetRotation());
		}
	}

	// 太い服の人は、立っている間だけ腕を少し開く（体の前後軸=メッシュの Y まわり。左右で逆）
	if (ArmOpen > 0.001f)
	{
		for (int32 K = 0; K < 2; ++K)
		{
			if (Arms[K].GetInt() == INDEX_NONE) { continue; }
			FTransform& T = Output.Pose[Arms[K]];
			T.SetRotation(FQuat(FVector(0.0, 1.0, 0.0), K == 0 ? -ArmOpen : ArmOpen) * T.GetRotation());
		}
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

// 立ち姿の癖と腕の開き。src/chars/character.js の STAND・ARM と同じ（tests/test_python.py が食い違いを見つける）
struct FBasouStance { const TCHAR* Who; const TCHAR* Stands[3]; float Arm; };
static const FBasouStance BasouStances[] =
{
	{ TEXT("ume"), { TEXT("idle_front"), TEXT("idle"), TEXT("idle_back") }, 0.f },
	{ TEXT("kiyo"), { TEXT("idle_hip"), TEXT("idle_front"), TEXT("idle") }, 0.10f },
	{ TEXT("jiji"), { TEXT("idle_back"), TEXT("idle"), TEXT("idle_hips") }, 0.f },
	{ TEXT("baba"), { TEXT("idle_front"), TEXT("idle_back"), TEXT("idle") }, 0.03f },
	{ TEXT("oyaji"), { TEXT("idle_fold"), TEXT("idle_hip"), TEXT("idle") }, 0.02f },
	{ TEXT("okami"), { TEXT("idle_front"), TEXT("idle"), TEXT("idle_hip") }, 0.03f },
	{ TEXT("wakamono"), { TEXT("idle"), TEXT("idle_fold"), TEXT("idle_hip") }, 0.f },
	{ TEXT("musume"), { TEXT("idle_front"), TEXT("idle"), TEXT("idle_back") }, 0.f },
	{ TEXT("police"), { TEXT("idle_back"), TEXT("idle_hips"), TEXT("idle") }, 0.f },
	{ TEXT("riot"), { TEXT("idle_back"), TEXT("idle"), nullptr }, 0.f },
	{ TEXT("saionji"), { TEXT("idle_fold"), TEXT("idle_back"), TEXT("idle") }, 0.f },
	{ TEXT("worker"), { TEXT("idle_hips"), TEXT("idle_fold"), TEXT("idle") }, 0.04f },
	{ TEXT("jockey"), { TEXT("idle_hip"), TEXT("idle"), TEXT("idle_fold") }, 0.f },
};

/** 種 → 0..1。character.js の hash と同じ */
static double BasouHash(uint32 N)
{
	N = (N ^ 0x9e3779b9u) * 0x85ebca6bu;
	N ^= N >> 13;
	N *= 0xc2b2ae35u;
	return static_cast<double>(N ^ (N >> 16)) / 4294967296.0;
}

FName UBasouAnimInstance::StandName(int32 N)
{
	static const FName Plain(TEXT("idle"));
	if (bHolding || Stands.Num() == 0) { return Plain; }
	const FName Id = Stands[(static_cast<int32>(BasouHash(Seed + 11u) * Stands.Num()) + N) % Stands.Num()];
	return Clip(Id) ? Id : Plain;
}

void UBasouAnimInstance::AddStand(TArray<FBasouAnimSample>& Out, float Idle, float DeltaSeconds)
{
	if (Idle <= 0.001f) { StandTime = 0.0; StandNow = NAME_None; return; }
	static const FName Fidget(TEXT("idle2"));
	StandTime += DeltaSeconds * (0.92 + BasouHash(Seed + 4u) * 0.16);
	// 21〜38秒ごとに身じろぎ(idle2)をはさみ、そのまん中で次の立ち姿へ替える
	const double Every = 21.0 + BasouHash(Seed + 6u) * 17.0;
	const UAnimSequence* Seq = Clip(Fidget);
	const double Len = Seq ? FMath::Max(0.05, static_cast<double>(Seq->GetPlayLength())) : 0.0;
	const double T = FMath::Fmod(StandTime, Every);
	const double Left = Every - T;
	const float Move = Left < Len ? static_cast<float>(FMath::Clamp(FMath::Min(Len - Left, Left) / 0.4, 0.0, 1.0)) : 0.f;
	const FName Want = StandName(static_cast<int32>(StandTime / Every) + (Left < Len * 0.5 ? 1 : 0));
	if (Want != StandNow)
	{
		// 身じろぎで隠れていないとき（物を持った・しまったとき）だけ、前の姿勢から混ぜる
		StandMix = StandNow.IsNone() || Move >= 1.f ? 1.f : 0.f;
		StandPrev = StandNow;
		StandNow = Want;
	}
	StandMix = FMath::Min(1.f, StandMix + DeltaSeconds / 0.35f);
	// 仕上がりの割合を、上から順に重ねるときの重みへ直す
	const float M = FMath::SmoothStep(0.f, 1.f, StandMix);
	const float Prev = Idle * (1.f - Move) * (1.f - M);
	const float Now = Idle * (1.f - Move) * M;
	const float Fid = Idle * Move;
	if (Prev > 0.001f) { AddLoop(Out, StandPrev, IdleTime, Prev / FMath::Max(0.001f, 1.f - Now - Fid)); }
	AddLoop(Out, StandNow, IdleTime, Now / FMath::Max(0.001f, 1.f - Fid));
	AddLoop(Out, Fidget, FMath::Max(0.0, Len - Left), Fid);
}

void UBasouAnimInstance::SetBody(FName Archetype, uint32 InSeed, const TArray<FName>& InGaits)
{
	Seed = InSeed;
	IdleTime = BasouHash(Seed + 7u) * 5.0;      // みんなの息づかいがそろわないように
	StandTime = 0.0;
	StandNow = NAME_None;
	Stands.Reset();
	ArmOpen = 0.f;
	for (const FBasouStance& S : BasouStances)
	{
		if (!(Archetype == S.Who)) { continue; }
		for (const TCHAR* Id : S.Stands) { if (Id) { Stands.Add(FName(Id)); } }
		ArmOpen = S.Arm;
	}
	Gaits = InGaits;
	const UBasouData* Data = UBasouData::Get(this);
	const FBasouBodyMeta M = Data ? Data->BodyMeta(Archetype) : FBasouBodyMeta();
	Leg = M.Leg;
	BodyStoop = M.Stoop;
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
	if (!bUpper && ClipId == TEXT("idle")) { ClipId = StandName(0); }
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

void UBasouAnimInstance::AddLoop(TArray<FBasouAnimSample>& Out, FName Id, double Time, float Weight, bool bPhase)
{
	if (Weight <= 0.001f) { return; }
	const UAnimSequence* Seq = Clip(Id);
	if (!Seq) { return; }
	const UBasouData* Data = UBasouData::Get(this);
	const FBasouClipMeta M = Data ? Data->ClipMeta(Id) : FBasouClipMeta();
	FBasouAnimSample S;
	S.Seq = Seq;
	const double Len = FMath::Max(0.05, static_cast<double>(Seq->GetPlayLength()));
	S.Time = bPhase ? Time * Len : FMath::Fmod(Time, Len);
	S.Weight = Weight;
	S.bAbs = M.bAbs;
	S.Stoop = M.Stoop;
	Out.Add(S);
}

UBasouAnimInstance::FGait UBasouAnimInstance::PickGait(const TArray<FName>& Names, double SpeedCm)
{
	FGait G;
	if (Names.Num() == 0) { return G; }
	const UBasouData* Data = UBasouData::Get(this);
	TArray<double> V;       // それぞれの動きが進む速さ cm/s
	TArray<double> Stride;  // 1周で進む距離 cm
	for (const FName Id : Names)
	{
		const UAnimSequence* Seq = Clip(Id);
		const double Known = Data ? Data->ClipMeta(Id).Speed : 0.0;
		const double Own = (Known > 1.0 ? Known : 130.0) * Leg;
		V.Add(Own);
		Stride.Add(Own * (Seq ? FMath::Max(0.05, static_cast<double>(Seq->GetPlayLength())) : 1.0));
	}
	while (G.A < V.Num() - 1 && SpeedCm > V[G.A + 1]) { ++G.A; }
	G.B = FMath::Min(G.A + 1, V.Num() - 1);
	const double Span = V[G.B] - V[G.A];
	G.Mix = Span > 1.0 ? static_cast<float>(FMath::Clamp((SpeedCm - V[G.A]) / Span, 0.0, 1.0)) : 0.f;
	G.Idle = 1.f - FMath::SmoothStep(0.f, 1.f, static_cast<float>(SpeedCm / (V[0] * 0.55)));
	const double L = FMath::Lerp(Stride[G.A], Stride[G.B], static_cast<double>(G.Mix));
	G.Rate = SpeedCm < 2.0 ? 0.0 : FMath::Min(3.4, FMath::Max(SpeedCm, V[0] * 0.4) / L);
	return G;
}

void UBasouAnimInstance::NativeUpdateAnimation(float DeltaSeconds)
{
	Super::NativeUpdateAnimation(DeltaSeconds);

	SmoothSpeed = FMath::FInterpTo(SmoothSpeed, Speed, DeltaSeconds, 12.f);
	CrouchWeight = FMath::FInterpTo(CrouchWeight, bCrouch ? 1.f : 0.f, DeltaSeconds, 9.f);
	AirWeight = FMath::FInterpTo(AirWeight, bAir ? 1.f : 0.f, DeltaSeconds, 12.f);
	IdleTime += DeltaSeconds;

	static const TArray<FName> CrouchGait = { FName(TEXT("crouch_walk")) };
	const FGait G = PickGait(Gaits, SmoothSpeed);
	const FGait C = PickGait(CrouchGait, SmoothSpeed);
	// 足運びの位相(0..1)は全部の動きで共有する
	Phase = FMath::Frac(Phase + DeltaSeconds * (CrouchWeight > 0.5f ? C.Rate : G.Rate));

	TArray<FBasouAnimSample> Out;
	if (Gaits.Num() > 0)
	{
		AddLoop(Out, Gaits[G.A], Phase, 1.f, true);
		if (G.B != G.A) { AddLoop(Out, Gaits[G.B], Phase, G.Mix, true); }
	}
	AddStand(Out, G.Idle, DeltaSeconds);
	if (CrouchWeight > 0.01f)
	{
		AddLoop(Out, TEXT("crouch_walk"), Phase, CrouchWeight, true);
		AddLoop(Out, TEXT("crouch_idle"), IdleTime, CrouchWeight * C.Idle);
	}
	if (AirWeight > 0.01f) { AddLoop(Out, TEXT("fall"), IdleTime, AirWeight); }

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
	const UBasouData* Data = UBasouData::Get(this);
	for (const FLayer& L : Layers)
	{
		const FBasouClipMeta M = Data ? Data->ClipMeta(L.Clip) : FBasouClipMeta();
		FBasouAnimSample S;
		S.bAbs = M.bAbs;
		S.Stoop = M.Stoop;
		S.Seq = L.Seq.Get();
		S.Time = L.bLoop ? FMath::Fmod(L.Time, static_cast<double>(L.Length)) : FMath::Clamp(L.Time, 0.0, static_cast<double>(L.Length));
		S.Weight = FMath::SmoothStep(0.f, 1.f, L.Weight);
		S.bLoop = L.bLoop;
		S.bUpper = L.bUpper;
		Out.Add(S);
	}

	float Open = StandNow.IsNone() ? 0.f : G.Idle * (1.f - CrouchWeight) * (1.f - AirWeight);
	for (const FLayer& L : Layers) { if (L.Target > 0.f) { Open = !L.bUpper && L.Clip.ToString().StartsWith(TEXT("idle")) ? 1.f : 0.f; } }

	FBasouAnimProxy& Proxy = GetProxyOnGameThread<FBasouAnimProxy>();
	Proxy.ArmOpen = FMath::FInterpTo(Proxy.ArmOpen, ArmOpen * Open, DeltaSeconds, 8.f);
	Proxy.Samples = MoveTemp(Out);
	Proxy.AnimPelvis = Data ? Data->AnimPelvis : FVector::ZeroVector;
	Proxy.AnimUp = Data ? Data->AnimUp : 0.0;
	Proxy.Leg = Leg;
	Proxy.BodyStoop = BodyStoop;
	Proxy.AimPitch = FMath::FInterpTo(Proxy.AimPitch, AimPitch, DeltaSeconds, 14.f);
}
