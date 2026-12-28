#include "BasouMissionRun.h"
#include "Basou.h"
#include "BasouActivities.h"
#include "BasouData.h"
#include "BasouFx.h"
#include "BasouGameInstance.h"
#include "BasouGameMode.h"
#include "BasouHUD.h"
#include "BasouInteract.h"
#include "BasouMissionRunner.h"
#include "BasouNpc.h"
#include "BasouPlayer.h"
#include "BasouPolice.h"
#include "BasouPopulation.h"
#include "BasouSky.h"
#include "BasouVehicle.h"
#include "BasouWorldActors.h"
#include "Engine/World.h"

namespace
{
	const FLinearColor ColGoal(1.f, 0.42f, 0.03f);
	const FLinearColor ColCar(0.1f, 0.5f, 1.f);
	const FLinearColor ColEnemy(1.f, 0.05f, 0.03f);
	const FLinearColor ColFriend(0.2f, 0.75f, 0.22f);

	FString Plain(const FString& In) { return In.Replace(TEXT("[["), TEXT("")).Replace(TEXT("]]"), TEXT("")); }

	EBasouFx FxOf(const FString& N)
	{
		if (N == TEXT("smoke")) { return EBasouFx::Smoke; }
		if (N == TEXT("fire")) { return EBasouFx::Fire; }
		if (N == TEXT("spark")) { return EBasouFx::Spark; }
		if (N == TEXT("water")) { return EBasouFx::Water; }
		if (N == TEXT("leaf") || N == TEXT("feather")) { return EBasouFx::Leaf; }
		if (N == TEXT("wood")) { return EBasouFx::Wood; }
		if (N == TEXT("glass")) { return EBasouFx::Glass; }
		if (N == TEXT("star")) { return EBasouFx::Star; }
		if (N == TEXT("confetti")) { return EBasouFx::Confetti; }
		return EBasouFx::Dust;
	}
}

ABasouNpc* FBasouEnt::Npc() const { return Cast<ABasouNpc>(Actor.Get()); }
ABasouVehicle* FBasouEnt::Vehicle() const { return Cast<ABasouVehicle>(Actor.Get()); }
FVector FBasouEnt::Pos() const
{
	if (const ABasouNpc* N = Npc()) { return N->BodyLocation(); }
	const AActor* A = Actor.Get();
	return A ? A->GetActorLocation() : SpawnPos;
}

FBasouRun::FBasouRun(ABasouMissionRunner* InOwner, const FBasouJson& InDef, bool bInQuiet)
	: Def(InDef), bQuiet(bInQuiet), Owner(InOwner)
{
	G = InOwner->GetWorld()->GetAuthGameMode<ABasouGameMode>();
	D = UBasouData::Get(InOwner);
	GI = UBasouGameInstance::Get(InOwner);
	Steps = InDef.Arr(TEXT("steps"));
}

FBasouRun::~FBasouRun() { *Alive = false; }

ABasouPlayer* FBasouRun::Ume() const { return G ? G->GetUme() : nullptr; }
ABasouHUD* FBasouRun::Hud() const { return ABasouHUD::Get(Owner); }
FVector FBasouRun::Me() const { const ABasouPlayer* U = Ume(); return U ? U->BodyLocation() : FVector::ZeroVector; }
bool FBasouRun::Near(const FVector& Q, double Cm) const { return FVector::Dist2D(Me(), Q) <= Cm; }

TArray<FBasouJson> FBasouRun::List(const FBasouJson& V)
{
	if (V.IsArray()) { return V.AsArray(); }
	TArray<FBasouJson> Out;
	if (V.IsValid() && (V.IsObject() || V.IsString() || V.IsNumber())) { Out.Add(V); }
	return Out;
}

TArray<FString> FBasouRun::Tags(const FBasouJson& V)
{
	TArray<FString> Out;
	for (const FBasouJson& E : List(V)) { Out.Add(E.AsStr()); }
	return Out;
}

// ── 進行 ───────────────────────────────────────────────

void FBasouRun::Start(int32 From, const TMap<FString, bool>& InFlags, bool bWithIntro)
{
	State = EState::Running;
	Flags = InFlags;
	bReplaying = From > 0;
	SpentTags.Reset();
	if (bReplaying)
	{
		// 途中から始めるとき、もう片づけた相手は出さない
		TSet<FString> Later;
		for (int32 K = 0; K < Steps.Num(); ++K)
		{
			const FString Ty = Steps[K].Str(TEXT("type"));
			const bool bFight = Ty == TEXT("defeat") || Ty == TEXT("chase") || Ty == TEXT("destroy") || Ty == TEXT("defend");
			TArray<FString> T = Tags(Steps[K].Get(TEXT("ent")));
			T.Append(Tags(Steps[K].Get(TEXT("vehicle"))));
			for (const FString& X : T) { if (K < From && bFight) { SpentTags.Add(X); } else if (K >= From) { Later.Add(X); } }
		}
		for (const FString& X : Later) { SpentTags.Remove(X); }
	}
	SpawnAll(Def.Get(TEXT("cast")));
	for (int32 K = 0; K < From && K < Steps.Num(); ++K)
	{
		if (Cond(Steps[K]) && Steps[K].Str(TEXT("type")) != TEXT("place")) { Instant(Steps[K], Steps[K].Str(TEXT("type"))); }
	}
	bReplaying = false;
	const TArray<FBasouJson> Intro = Def.Arr(TEXT("intro"));
	if (!bWithIntro || From > 0 || Intro.Num() == 0) { Go(From); return; }
	if (bQuiet) { SayLines(Def.Get(TEXT("intro"))); Go(From); return; }
	const TArray<FBasouJson> Cast0 = Def.Arr(TEXT("cast"));
	if (Def.Has(TEXT("stage"))) { PlaceUme(Def.Get(TEXT("stage"))); }
	else if (Cast0.Num() > 0)
	{
		if (const FBasouEnt* E = Ent(Cast0[0].Str(TEXT("tag"))))
		{
			// 相手の正面に立たせて向き合わせる
			const double Yaw = E->SpawnYaw;
			if (ABasouPlayer* U = Ume()) { U->Relocate(D->SnapToGround(E->SpawnPos + BasouMath::YawDir(Yaw) * 190.0), Yaw + 180.0); }
		}
	}
	EnsureCast(Intro);
	bIntro = true;
	const TWeakPtr<bool> W = Alive;
	Owner->PlayCut(Intro, this, [this, W, From]() { if (W.IsValid()) { bIntro = false; if (State == EState::Running) { Go(From); } } });
}

bool FBasouRun::Cond(const FBasouJson& S) const
{
	if (S.Has(TEXT("if")) && !HasFlag(S.Str(TEXT("if")))) { return false; }
	if (S.Has(TEXT("unless")) && HasFlag(S.Str(TEXT("unless")))) { return false; }
	return true;
}

void FBasouRun::Go(int32 From)
{
	for (int32 I = From, Guard = 0; Guard < 400; ++Guard)
	{
		if (State != EState::Running) { return; }
		if (I >= Steps.Num()) { Index = I; Pass(); return; }
		const FBasouJson S = Steps[I];
		if (!Cond(S)) { ++I; continue; }
		const FString Type = S.Str(TEXT("type"));
		Index = I;
		St = FStep();
		Jump.Reset();
		if (Instant(S, Type)) { if (S.Has(TEXT("say"))) { SayLines(S.Get(TEXT("say"))); } ++I; continue; }
		if (S.Bool(TEXT("checkpoint"), true) && Type != TEXT("say") && Type != TEXT("cutscene") && Type != TEXT("wait"))
		{
			Checkpoint.Step = I;
			Checkpoint.Flags = Flags;
			Checkpoint.bHasPos = true;
			double Hd = 0.0;
			if (S.Has(TEXT("at0"))) { Checkpoint.Pos = Pos(S.Get(TEXT("at0")), &Hd); Checkpoint.Yaw = BasouMath::HeadingToYaw(Hd); }
			else if (const ABasouPlayer* U = Ume()) { Checkpoint.Pos = U->FeetLocation(); Checkpoint.Yaw = U->GetActorRotation().Yaw; }
		}
		if (S.Has(TEXT("text"))) { Objective(S.Str(TEXT("text"))); }
		if (S.Has(TEXT("help"))) { if (ABasouHUD* H = Hud()) { H->Help(S.Str(TEXT("help")), 7.f); } }
		bInStep = true;
		Enter(S, Type);
		if (State != EState::Running) { return; }
		if (S.Has(TEXT("say")) && Type != TEXT("say")) { SayLines(S.Get(TEXT("say"))); }
		return;
	}
	Fail(TEXT("段取りがこんがらがった"));
}

void FBasouRun::ExitStep()
{
	if (!bInStep) { return; }
	bInStep = false;
	if (ABasouInteractions* In = G->GetInteractions()) { for (const FName& H : Hooks) { In->Remove(H); } }
	Hooks.Reset();
	for (const FPoint& P : St.Points) { if (AActor* A = P.Prop.Get()) { A->Destroy(); } }
	St.Points.Reset();
	const TArray<FName> Old = Marks.Array();
	for (const FName& M : Old) { if (ABasouHUD* H = Hud()) { H->ClearMarker(M); } }
	Marks.Reset();
	NoGuide();
	Count(FString());
	for (const TCHAR* B : { TEXT("chase"), TEXT("hide"), TEXT("defend"), TEXT("detect") }) { Bar(B, FString(), -1.f); }
	if (Owner->GetActivities() && St.MiniState == 0 && Owner->GetActivities()->IsPlaying() && !St.bOn) { Owner->GetActivities()->StopMini(); }
	if (ABasouPlayer* U = Ume()) { if (St.Go > 0.f && !U->IsRespawning()) { U->SetControl(true); } }
}

void FBasouRun::Next()
{
	const FString J = Jump;
	ExitStep();
	int32 I = Index + 1;
	if (!J.IsEmpty()) { for (int32 K = 0; K < Steps.Num(); ++K) { if (Steps[K].Str(TEXT("id")) == J) { I = K; break; } } }
	Go(I);
}

void FBasouRun::Fail(const FString& InReason)
{
	if (State != EState::Running || bOutro) { return; }
	State = EState::Failed;
	Reason = InReason;
	ExitStep();
	Owner->EndCut();
}

void FBasouRun::Pass()
{
	bTimer = false;
	Objective(FString());
	const TArray<FBasouJson> Outro = Def.Arr(TEXT("outro"));
	if (Outro.Num() > 0 && !bQuiet)
	{
		if (Def.Has(TEXT("outroStage"))) { PlaceUme(Def.Get(TEXT("outroStage"))); }
		EnsureCast(Outro);
		bOutro = true;
		const TWeakPtr<bool> W = Alive;
		Owner->PlayCut(Outro, this, [this, W]() { if (W.IsValid()) { State = EState::Passed; } });
		return;
	}
	if (Outro.Num() > 0) { G->Say(Outro.Last().Str(TEXT("who")), Outro.Last().Str(TEXT("text")), 4.f); }
	State = EState::Passed;
}

void FBasouRun::Update(float Dt)
{
	if (State != EState::Running) { return; }
	const bool bCut = Owner->IsCutscene();
	if (!bIntro && !bOutro) { Age += Dt; }
	Result.Seconds = Age;
	CargoCool -= Dt;
	GuideTime -= Dt;
	if (G->GetPolice()) { Result.MaxWanted = FMath::Max(Result.MaxWanted, G->GetPolice()->GetLevel()); }
	TickEnts(Dt);
	if (!bCut) { TickSay(Dt); }
	if (State != EState::Running || bIntro || bOutro || !bInStep || !Steps.IsValidIndex(Index)) { return; }
	const FBasouJson S = Steps[Index];
	const FString Type = S.Str(TEXT("type"));
	St.T += Dt;
	ShowTimer = -1.f;
	if (bTimer && !bCut)
	{
		TimerLeft -= Dt;
		ShowTimer = FMath::Max(0.f, TimerLeft);
		if (TimerLeft <= 0.f) { Fail(TimerReason); return; }
	}
	if (S.Has(TEXT("limit")) && Type != TEXT("race") && Type != TEXT("steal") && !bCut)
	{
		const float Limit = static_cast<float>(S.Num(TEXT("limit")));
		ShowTimer = FMath::Max(0.f, Limit - St.T);
		if (St.T > Limit) { Fail(S.Str(TEXT("limitText"), TEXT("時間切れ"))); return; }
	}
	if (!CheckFails()) { return; }
	if (S.Has(TEXT("detect"))) { TickDetect(S.Get(TEXT("detect")), Dt); }
	if (State != EState::Running) { return; }
	if (S.Has(TEXT("avoid")) && !St.bAvoided)
	{
		for (const FBasouJson& A : S.Arr(TEXT("avoid")))
		{
			if (!Near(Pos(A), A.Num(TEXT("r"), 20.0) * 100.0)) { continue; }
			St.bAvoided = true;
			if (A.Has(TEXT("say"))) { SayLines(A.Get(TEXT("say"))); }
			if (A.Has(TEXT("fail"))) { Fail(A.Str(TEXT("fail"))); return; }
			const int32 Wl = static_cast<int32>(A.Num(TEXT("wanted")));
			if (Wl > 0 && G->GetPolice() && G->GetPolice()->GetLevel() < Wl) { G->GetPolice()->SetLevel(Wl); }
			break;
		}
	}
	const int32 Was = Index;
	const bool bDone = Tick(S, Type, Dt);
	if (ABasouHUD* H = Hud())
	{
		if (ShowTimer >= 0.f) { H->Timer(ShowTimer); bTimerShown = true; }
		else if (bTimerShown) { H->Timer(-1.f); bTimerShown = false; }
	}
	if (bDone && State == EState::Running && Index == Was) { Next(); }
}

bool FBasouRun::CheckFails()
{
	TArray<FString> F = Tags(Def.Get(TEXT("failOn")));
	F.Append(Tags(Steps[Index].Get(TEXT("failOn"))));
	for (const FString& X : F)
	{
		FString Key = X;
		FString Tag;
		X.Split(TEXT(":"), &Key, &Tag);
		if (Key == TEXT("wanted"))
		{
			if (G->GetPolice() && G->GetPolice()->GetLevel() >= FMath::Max(1, FCString::Atoi(*Tag))) { Fail(TEXT("騒ぎになってしまった")); return false; }
			continue;
		}
		FBasouEnt* E = Ent(Tag);
		if (!E) { continue; }
		if (Key == TEXT("npcDown") && Beaten(*E)) { Fail(E->Name + TEXT("が気絶した")); return false; }
		if (Key == TEXT("vehicleDestroyed")) { const ABasouVehicle* V = E->Vehicle(); if (!V || V->IsWrecked()) { Fail(E->Name + TEXT("が壊れた")); return false; } }
	}
	return true;
}

void FBasouRun::TickDetect(const FBasouJson& S, float Dt)
{
	const ABasouPlayer* U = Ume();
	if (!U) { return; }
	const FVector P = Me();
	float See = 0.f;
	const double Low = U->IsCrouched() ? 0.5 : 1.0;
	for (const FString& T : Tags(S.Get(TEXT("ents"))))
	{
		for (FBasouEnt* E : All(T))
		{
			const ABasouNpc* N = E->Npc();
			if (!N || Beaten(*E)) { continue; }
			const FVector To = P - N->GetActorLocation();
			const double Dist = To.Size2D() / 100.0;
			const double R = S.Num(TEXT("r"), 14.0) * Low;
			if (Dist > R) { continue; }
			const double C = FVector::DotProduct(To.GetSafeNormal2D(), N->GetActorForwardVector());
			if (C > FMath::Cos(FMath::DegreesToRadians(S.Num(TEXT("fov"), 100.0) * 0.5)) || Dist < 1.6) { See = FMath::Max(See, static_cast<float>(1.4 - Dist / R)); }
		}
	}
	St.Detect = FMath::Clamp(St.Detect + (See > 0.f ? Dt * See / static_cast<float>(S.Num(TEXT("sec"), 1.6)) : -Dt * 0.35f), 0.f, 1.f);
	Bar(TEXT("detect"), TEXT("気配"), St.Detect > 0.02f ? St.Detect : -1.f);
	if (St.Detect < 1.f || St.bFound) { return; }
	if (S.Has(TEXT("fail"))) { Fail(S.Str(TEXT("fail"))); return; }
	St.bFound = true;
	if (S.Has(TEXT("say"))) { SayLines(S.Get(TEXT("say"))); }
	for (const FString& T : Tags(S.Get(TEXT("ents")))) { for (FBasouEnt* E : All(T)) { Behave(*E, TEXT("attack"), FBasouJson()); } }
	const int32 Wl = static_cast<int32>(S.Num(TEXT("wanted")));
	if (Wl > 0 && G->GetPolice()) { G->GetPolice()->SetLevel(FMath::Max(Wl, G->GetPolice()->GetLevel())); }
}

// ── すぐ終わる手順 ─────────────────────────────────────

bool FBasouRun::Instant(const FBasouJson& S, const FString& Type)
{
	if (Type == TEXT("spawn"))
	{
		SpawnAll(S.Get(TEXT("ents")));
		if (S.Has(TEXT("tag"))) { SpawnSpec(S); }
		return true;
	}
	if (Type == TEXT("despawn")) { for (const FString& T : Tags(S.Get(TEXT("tag")))) { Despawn(FName(*T)); } return true; }
	if (Type == TEXT("place")) { PlaceUme(S.Get(TEXT("at"))); return true; }
	if (Type == TEXT("timer"))
	{
		bTimer = !S.Bool(TEXT("stop"));
		TimerLeft = static_cast<float>(S.Num(TEXT("sec")));
		TimerReason = S.Str(TEXT("reason"), TEXT("時間切れ"));
		return true;
	}
	if (Type == TEXT("take")) { GI->AddItem(FName(*S.Str(TEXT("item"))), -static_cast<int32>(S.Num(TEXT("n"), 1.0))); return true; }
	if (Type == TEXT("give"))
	{
		if (S.Has(TEXT("weapon"))) { if (ABasouPlayer* U = Ume()) { U->GiveWeapon(FName(*S.Str(TEXT("weapon"))), static_cast<int32>(S.Num(TEXT("ammo"))), true); } }
		if (S.Get(TEXT("item")).IsString() && !(bReplaying && GI->ItemCount(FName(*S.Str(TEXT("item")))) > 0)) { GI->AddItem(FName(*S.Str(TEXT("item"))), static_cast<int32>(S.Num(TEXT("n"), 1.0))); }
		if (S.Has(TEXT("yen")) && !bReplaying) { GI->AddYen(static_cast<int64>(S.Num(TEXT("yen")))); }
		if (S.Has(TEXT("toast"))) { G->Toast(S.Str(TEXT("toast"))); }
		return true;
	}
	if (Type == TEXT("set"))
	{
		if (S.Has(TEXT("hour")) && G->GetSky()) { G->GetSky()->SetTime(static_cast<float>(S.Num(TEXT("hour")))); }
		if (S.Has(TEXT("weather")) && G->GetSky()) { G->GetSky()->SetWeatherByName(S.Str(TEXT("weather"))); }
		if (S.Has(TEXT("wanted")) && G->GetPolice()) { G->GetPolice()->SetLevel(static_cast<int32>(S.Num(TEXT("wanted")))); }
		if (S.Has(TEXT("flag"))) { Flags.Add(S.Str(TEXT("flag")), S.Bool(TEXT("value"), true)); }
		if (S.Has(TEXT("rep")) && !bReplaying) { GI->AddReputation(static_cast<float>(S.Num(TEXT("rep")))); }
		if (S.Has(TEXT("hp"))) { if (ABasouPlayer* U = Ume()) { U->Heal(1000.f); } }
		for (const FBasouJson& B : List(S.Get(TEXT("behavior")))) { for (FBasouEnt* E : All(B.Str(TEXT("tag")))) { Behave(*E, B.Str(TEXT("do")), B); } }
		return true;
	}
	return false;
}

// ── 続く手順: 始まり ───────────────────────────────────

void FBasouRun::StartMini(const FBasouJson& S, FName Name)
{
	St.MiniState = 0;
	ABasouActivities* A = Owner->GetActivities();
	const TWeakPtr<bool> W = Alive;
	const int32 At = Index;
	const bool bOk = A && A->PlayMini(Name, S, [this, W, At](const FBasouMiniResult& R)
	{
		if (!W.IsValid() || Index != At) { return; }
		St.MiniState = R.bWin ? 1 : 2;
		St.MiniReason = R.Reason;
	});
	if (!bOk) { UE_LOG(LogBasou, Warning, TEXT("遊び「%s」を始められなかったので、勝った扱いで先へ進めます。"), *Name.ToString()); St.MiniState = 1; }
}

void FBasouRun::EnterDefeat(const FBasouJson& S, bool bAggro)
{
	for (const FString& T : Tags(S.Get(TEXT("ent")))) { for (FBasouEnt* E : All(T)) { ++St.Total; if (bAggro) { Behave(*E, TEXT("attack"), FBasouJson()); } } }
	St.Need = S.Has(TEXT("need")) ? FMath::Min(static_cast<int32>(S.Num(TEXT("need"))), St.Total) : St.Total;
	Count(FString::Printf(TEXT("0/%d"), St.Need));
}

void FBasouRun::Enter(const FBasouJson& S, const FString& Type)
{
	const TWeakPtr<bool> W = Alive;
	if (Type == TEXT("cutscene"))
	{
		if (S.Has(TEXT("place"))) { PlaceUme(S.Get(TEXT("place"))); }
		const TArray<FBasouJson> L = S.Arr(TEXT("lines"));
		EnsureCast(L);
		Owner->PlayCut(L, this, [this, W]() { if (W.IsValid()) { St.bEnd = true; } });
	}
	else if (Type == TEXT("say")) { SayLines(S.Has(TEXT("lines")) ? S.Get(TEXT("lines")) : S.Get(TEXT("say"))); }
	else if (Type == TEXT("choice"))
	{
		TArray<FBasouChoice> O;
		for (const FBasouJson& X : S.Arr(TEXT("options")))
		{
			const int32 Cost = static_cast<int32>(X.Num(TEXT("cost")));
			O.Add({ X.Str(TEXT("label")), X.Str(TEXT("sub")), Cost, GI->GetYen() >= Cost });
		}
		const int32 Default = static_cast<int32>(S.Num(TEXT("default")));
		if (ABasouHUD* H = Hud()) { H->Choice(S.Str(TEXT("title")), O, [this, W, Default](int32 Pick) { if (W.IsValid()) { St.Pick = Pick >= 0 ? Pick : Default; } }); }
		else { St.Pick = Default; }
	}
	else if (Type == TEXT("goto") || Type == TEXT("escort") || Type == TEXT("hide"))
	{
		St.Q = Pos(S.Get(TEXT("at")));
		if (Type == TEXT("escort")) { if (FBasouEnt* E = Ent(S.Str(TEXT("ent")))) { Behave(*E, TEXT("follow"), FBasouJson()); } }
	}
	else if (Type == TEXT("drive"))
	{
		St.bHasQ = S.Has(TEXT("at"));
		if (St.bHasQ) { St.Q = Pos(S.Get(TEXT("at"))); }
		if (S.Has(TEXT("cargo"))) { if (Cargo < 0) { Cargo = static_cast<int32>(S.Get(TEXT("cargo")).Num(TEXT("n"))); } Count(FString::Printf(TEXT("%s %d"), *S.Get(TEXT("cargo")).Str(TEXT("name")), Cargo)); }
	}
	else if (Type == TEXT("race"))
	{
		for (const FBasouJson& C : S.Arr(TEXT("checkpoints"))) { St.Gates.Add(Pos(C)); }
		St.Laps = FMath::Max(1, static_cast<int32>(S.Num(TEXT("laps"), 1.0)));
		if (S.Bool(TEXT("countdown"))) { St.Go = 3.2f; if (ABasouPlayer* U = Ume()) { U->SetControl(false); } }
		for (const FString& T : Tags(S.Get(TEXT("rivals")))) { for (FBasouEnt* E : All(T)) { if (ABasouVehicle* V = E->Vehicle()) { V->bPaused = St.Go > 0.f; } } }
	}
	else if (Type == TEXT("talk"))
	{
		FBasouEnt* E = Ent(S.Str(TEXT("ent")));
		const int32 EntId = E ? E->Id : -1;
		St.Q = S.Has(TEXT("at")) ? Pos(S.Get(TEXT("at"))) : E ? E->Pos() : Me();
		FBasouInteract I;
		I.Id = FName(*FString::Printf(TEXT("ms_talk_%d"), bQuiet ? 1 : 0));
		I.Where = [this, EntId]() { const FBasouEnt* X = EntById(EntId); return X && X->IsAlive() ? X->Pos() : St.Q; };
		I.Radius = static_cast<float>(S.Num(TEXT("r"), 3.0) * 100.0);
		I.Priority = 6;
		I.Label = S.Str(TEXT("label"), S.Str(TEXT("who"), E ? E->Name : FString(TEXT("相手"))) + TEXT("と話す"));
		I.Enabled = [this]() { return !Owner->IsCutscene() && !St.bOn; };
		I.Use = [this, W, S, EntId]()
		{
			St.bOn = true;
			if (FBasouEnt* X = EntById(EntId)) { if (ABasouNpc* N = X->Npc()) { N->FaceTo(Me(), 1.f, 720.f); } }
			Owner->PlayCut(S.Arr(TEXT("lines")), this, [this, W]() { if (W.IsValid()) { St.bEnd = true; } });
		};
		Hooks.Add(I.Id);
		G->GetInteractions()->Register(I);
	}
	else if (Type == TEXT("deliver")) { PointSet(S, S.Arr(TEXT("targets")), Type); }
	else if (Type == TEXT("interact")) { PointSet(S, S.Arr(TEXT("points")), Type); }
	else if (Type == TEXT("collect")) { PointSet(S, S.Arr(TEXT("items")), Type); }
	else if (Type == TEXT("steal"))
	{
		PointSet(S, S.Arr(TEXT("loot")), Type);
		St.bHasExit = S.Has(TEXT("exit"));
		if (St.bHasExit) { St.Exit = Pos(S.Get(TEXT("exit"))); }
		Count(FString::Printf(TEXT("0 / %d円"), static_cast<int32>(S.Num(TEXT("need")))));
	}
	else if (Type == TEXT("chase"))
	{
		if (S.Str(TEXT("mode")) == TEXT("toss"))
		{
			const FBasouEnt* E = Ent(S.Str(TEXT("ent")));
			const int32 EntId = E ? E->Id : -1;
			FBasouInteract I;
			I.Id = FName(TEXT("ms_toss"));
			I.Where = [this, EntId]() { const FBasouEnt* X = EntById(EntId); return X ? X->Pos() : FVector(1.0e9); };
			I.Radius = static_cast<float>(S.Num(TEXT("r"), 8.0) * 100.0);
			I.Priority = 8;
			I.bFromVehicle = true;
			I.Label = S.Str(TEXT("label"), TEXT("投げ込む"));
			I.Enabled = [this]() { return St.Cool <= 0.f; };
			I.Use = [this, S, EntId]()
			{
				++St.N;
				St.Cool = static_cast<float>(S.Num(TEXT("cool"), 1.2));
				Count(FString::Printf(TEXT("%d/%d"), St.N, static_cast<int32>(S.Num(TEXT("n"), 1.0))));
				G->PlayUi(TEXT("throw"), 0.8f);
				if (const FBasouEnt* X = EntById(EntId)) { if (G->GetFx()) { G->GetFx()->Burst(FxOf(S.Str(TEXT("fx"), TEXT("dust"))), X->Pos(), 1.f); } }
				const TArray<FBasouJson> L = S.Arr(TEXT("tossLines"));
				if (L.IsValidIndex(St.N - 1)) { SayQueue.Add(L[St.N - 1]); }
			};
			Hooks.Add(I.Id);
			G->GetInteractions()->Register(I);
			Count(FString::Printf(TEXT("0/%d"), static_cast<int32>(S.Num(TEXT("n"), 1.0))));
		}
	}
	else if (Type == TEXT("defeat")) { EnterDefeat(S, S.Bool(TEXT("aggro"), true)); }
	else if (Type == TEXT("destroy")) { EnterDefeat(S, false); }
	else if (Type == TEXT("defend")) { EnterDefeat(S, false); St.Goal = Pos(S.Get(TEXT("goal"))); }
	else if (Type == TEXT("escape"))
	{
		St.Q = Pos(S.Get(TEXT("from")));
		const int32 Wl = static_cast<int32>(S.Num(TEXT("wanted")));
		if (Wl > 0 && G->GetPolice() && G->GetPolice()->GetLevel() < Wl) { G->GetPolice()->SetLevel(Wl); }
	}
	else if (Type == TEXT("rhythm")) { StartMini(S, TEXT("taiso")); }
	else if (Type == TEXT("gateball")) { StartMini(S, TEXT("gateball")); }
	else if (Type == TEXT("fish")) { StartMini(S, TEXT("fishing")); }
	else if (Type == TEXT("pull")) { StartMini(S, TEXT("daikon")); }
	else if (Type == TEXT("horserace") || Type == TEXT("bet")) { StartMini(S, TEXT("horserace")); }
	else if (Type == TEXT("sell")) { St.Q = Pos(S.Has(TEXT("at")) ? S.Get(TEXT("at")) : S.Get(TEXT("shop"))); St.Value = GI->GetYen(); }
}

// ── 続く手順: 毎フレーム ───────────────────────────────

bool FBasouRun::NeedVehicle(const FBasouJson& S)
{
	if (!S.Has(TEXT("vehicle"))) { return true; }
	const FBasouEnt* E = Ent(S.Str(TEXT("vehicle")));
	const ABasouPlayer* U = Ume();
	if (!E || !U) { return true; }
	if (U->GetVehicle() && U->GetVehicle() == E->Vehicle())
	{
		if (St.bGetIn) { St.bGetIn = false; Objective(S.Str(TEXT("text"))); }
		return true;
	}
	if (!St.bGetIn) { St.bGetIn = true; Objective(S.Str(TEXT("getIn"), FString::Printf(TEXT("[[%s]]に乗れ"), *E->Name))); }
	Mark(TEXT("go"), E->Pos(), ColCar, E->Name);
	Guide(E->Pos());
	return false;
}

bool FBasouRun::Beaten(FBasouEnt& E)
{
	if (E.bBeaten) { return true; }
	if (const ABasouNpc* N = E.Npc()) { if (N->IsDown() && N->Hp <= 0.f) { E.bBeaten = true; } }
	if (const ABasouVehicle* V = E.Vehicle()) { if (V->IsWrecked()) { E.bBeaten = true; } }
	return E.bBeaten;
}

bool FBasouRun::TickDefeat(const FBasouJson& S)
{
	int32 N = 0;
	double BestD = 1.0e12;
	FVector Best = FVector::ZeroVector;
	for (const FString& T : Tags(S.Get(TEXT("ent"))))
	{
		for (FBasouEnt* E : All(T))
		{
			const FString Mk = FString::Printf(TEXT("t_%d"), E->Id);
			if (Beaten(*E) || !E->IsAlive()) { E->bBeaten = true; ++N; Unmark(Mk); continue; }
			const FVector Q = E->Pos();
			Mark(Mk, Q, ColEnemy, FString());
			const double Dist = FVector::Dist2D(Q, Me());
			if (Dist < BestD) { BestD = Dist; Best = Q; }
		}
	}
	if (N != St.N) { St.N = N; Count(FString::Printf(TEXT("%d/%d"), N, St.Need)); }
	if (BestD < 1.0e11 && BestD > 4000.0) { Guide(Best); } else { NoGuide(); }
	return N >= St.Need;
}

bool FBasouRun::Tick(const FBasouJson& S, const FString& Type, float Dt)
{
	ABasouPlayer* U = Ume();
	if (!U) { return false; }
	ABasouVehicle* Car = U->GetVehicle();
	const int32 Wanted = G->GetPolice() ? G->GetPolice()->GetLevel() : 0;
	const double R = S.Num(TEXT("r"), 4.0) * 100.0;

	if (Type == TEXT("cutscene")) { return St.bEnd || (St.T > 0.5f && !Owner->IsCutscene()); }
	if (Type == TEXT("say")) { return true; }
	if (Type == TEXT("wait")) { return St.T >= S.Num(TEXT("sec"), 1.0); }
	if (Type == TEXT("learn"))
	{
		// 操作の手ほどき。やれば進む。やらなくても max 秒で進む（詰まらせない）
		const FString Act = S.Str(TEXT("action"));
		if (Act == TEXT("look"))
		{
			const FVector V = FVector(U->GetControlRotation().Yaw, U->GetControlRotation().Pitch, 0.0);
			if (St.bOn) { St.Race += FMath::Abs(static_cast<float>(FRotator::NormalizeAxis(V.X - St.Q.X))); }
			St.Q = V;
			St.bOk |= St.Race > 40.f;
		}
		else if (Act == TEXT("walk"))
		{
			if (St.bOn) { St.Race += FMath::Min(50.f, static_cast<float>(FVector::Dist2D(St.Q, Me()))); }
			St.Q = Me();
			St.bOk |= St.Race > 500.f;
		}
		else if (Act == TEXT("phone")) { if (const ABasouHUD* H = Hud()) { St.bOk |= H->PhoneCalls() > St.K && St.bOn; if (!St.bOn) { St.K = H->PhoneCalls(); } } }
		else { return true; }
		St.bOn = true;
		St.Cool += Dt;
		if (St.Cool > 6.f && !St.bOk) { St.Cool = 0.f; if (ABasouHUD* H = Hud()) { H->Help(S.Str(TEXT("help")), 6.2f); } }
		if ((St.bOk && St.T > 1.2f) || St.T > S.Num(TEXT("max"), 20.0))
		{
			if (St.bOk) { G->PlayUi(TEXT("confirm"), 0.6f); }
			return true;
		}
		return false;
	}
	if (Type == TEXT("choice"))
	{
		if (St.Pick < 0) { return false; }
		const TArray<FBasouJson> O = S.Arr(TEXT("options"));
		if (!O.IsValidIndex(St.Pick)) { return true; }
		const FBasouJson& X = O[St.Pick];
		if (X.Has(TEXT("flag"))) { Flags.Add(X.Str(TEXT("flag")), X.Bool(TEXT("value"), true)); }
		if (X.Has(TEXT("cost"))) { GI->SpendYen(static_cast<int64>(X.Num(TEXT("cost")))); }
		if (X.Has(TEXT("say"))) { SayLines(X.Get(TEXT("say"))); }
		Jump = X.Str(TEXT("goto"));
		return true;
	}
	if (Type == TEXT("goto"))
	{
		if (S.Get(TEXT("at")).Has(TEXT("ent"))) { St.Q = Pos(S.Get(TEXT("at"))); }
		if (!NeedVehicle(S)) { return false; }
		Mark(TEXT("go"), St.Q, ColGoal, S.Str(TEXT("label")));
		Guide(St.Q);
		return Near(St.Q, R) && (!S.Bool(TEXT("onFoot")) || !Car);
	}
	if (Type == TEXT("drive"))
	{
		if (S.Has(TEXT("cargo")))
		{
			const FBasouJson C = S.Get(TEXT("cargo"));
			if (Cargo < static_cast<int32>(C.Num(TEXT("min"), 1.0))) { Fail(C.Str(TEXT("fail"), TEXT("荷がなくなった"))); return false; }
		}
		if (!NeedVehicle(S)) { return false; }
		if (!St.bHasQ) { return true; }
		Mark(TEXT("go"), St.Q, ColGoal, S.Str(TEXT("label")));
		Guide(St.Q);
		return Near(St.Q, S.Num(TEXT("r"), 7.0) * 100.0) && (!S.Bool(TEXT("stop")) || !Car || FMath::Abs(Car->ForwardSpeed()) < 250.f);
	}
	if (Type == TEXT("race"))
	{
		ABasouHUD* H = Hud();
		if (St.Go > 0.f)
		{
			const int32 A = FMath::CeilToInt(St.Go - 0.2f);
			St.Go -= Dt;
			const int32 B = FMath::CeilToInt(St.Go - 0.2f);
			if (A != B && B >= 0 && H) { H->BigText(B > 0 ? FString::FromInt(B) : FString(TEXT("発進!")), 0.9f); G->PlayUi(B > 0 ? TEXT("count") : TEXT("start"), 0.8f); }
			if (St.Go <= 0.f)
			{
				U->SetControl(true);
				for (const FString& T : Tags(S.Get(TEXT("rivals")))) { for (FBasouEnt* E : All(T)) { if (ABasouVehicle* V = E->Vehicle()) { V->bPaused = false; } } }
			}
			return false;
		}
		St.Race += Dt;
		const float Limit = static_cast<float>(S.Num(TEXT("limit")));
		ShowTimer = Limit > 0.f ? FMath::Max(0.f, Limit - St.Race) : St.Race;
		if (Limit > 0.f && St.Race > Limit) { Fail(S.Str(TEXT("limitText"), TEXT("時間切れ"))); return false; }
		if (St.Gates.Num() == 0) { return true; }
		if (!NeedVehicle(S)) { return false; }
		const double Rg = S.Num(TEXT("r"), 9.0) * 100.0;
		const FVector Q = St.Gates[St.K];
		Mark(TEXT("go"), Q, FLinearColor(1.f, 0.65f, 0.05f), FString::Printf(TEXT("%d/%d"), St.Lap * St.Gates.Num() + St.K + 1, St.Laps * St.Gates.Num()));
		Guide(Q);
		int32 Rank = 1;
		for (const FString& T : Tags(S.Get(TEXT("rivals"))))
		{
			for (FBasouEnt* E : All(T))
			{
				int32& K = St.Rivals.FindOrAdd(E->Id);
				if (FVector::Dist2D(E->Pos(), St.Gates[K % St.Gates.Num()]) < Rg + 300.0) { ++K; }
				if (K >= St.Gates.Num() * St.Laps) { Fail(S.Str(TEXT("loseText"), E->Name + TEXT("に先を越された"))); return false; }
				if (K > St.Lap * St.Gates.Num() + St.K) { ++Rank; }
			}
		}
		if (St.Rivals.Num() > 0) { Count(FString::Printf(TEXT("%d位"), Rank)); }
		if (Near(Q, Rg))
		{
			G->PlayUi(TEXT("checkpoint"), 0.8f);
			if (++St.K >= St.Gates.Num()) { St.K = 0; ++St.Lap; }
			if (St.Lap >= St.Laps) { Result.RaceTime = St.Race; return true; }
		}
		return false;
	}
	if (Type == TEXT("talk"))
	{
		if (St.bOn) { Unmark(TEXT("go")); return St.bEnd || !Owner->IsCutscene(); }
		const FBasouEnt* E = Ent(S.Str(TEXT("ent")));
		const FVector Q = E && E->IsAlive() ? E->Pos() : St.Q;
		Mark(TEXT("go"), Q, ColGoal, S.Str(TEXT("who")));
		Guide(Q);
		return false;
	}
	if (Type == TEXT("deliver") || Type == TEXT("interact"))
	{
		MarkPoints();
		return PointsDone() >= static_cast<int32>(S.Num(TEXT("need"), St.Points.Num()));
	}
	if (Type == TEXT("collect"))
	{
		MarkPoints();
		for (int32 I = 0; I < St.Points.Num(); ++I)
		{
			if (!St.Points[I].bDone && Near(St.Points[I].Q, S.Num(TEXT("r"), 1.7) * 100.0 + (Car ? 120.0 : 0.0))) { UsePoint(I, Type); }
		}
		return PointsDone() >= static_cast<int32>(S.Num(TEXT("need"), St.Points.Num()));
	}
	if (Type == TEXT("steal"))
	{
		const int64 NeedYen = static_cast<int64>(S.Num(TEXT("need")));
		if (S.Has(TEXT("limit")))
		{
			const float L = static_cast<float>(S.Num(TEXT("limit")));
			ShowTimer = FMath::Max(0.f, L - St.T);
			if (St.T >= L)
			{
				if (St.Value >= NeedYen) { Flags.Add(TEXT("caught"), true); return true; }
				Fail(S.Str(TEXT("limitText"), TEXT("持ち主が戻ってきた")));
				return false;
			}
		}
		MarkPoints();
		if (St.Value >= NeedYen)
		{
			if (!St.bOk) { St.bOk = true; Objective(S.Str(TEXT("exitText"), TEXT("欲ばらずに[[外へ出ろ]]"))); }
			if (!St.bHasExit) { return true; }
			Mark(TEXT("go"), St.Exit, ColGoal, TEXT("出口"));
			return Near(St.Exit, S.Num(TEXT("exitR"), 4.0) * 100.0);
		}
		return PointsDone() >= St.Points.Num();
	}
	if (Type == TEXT("chase"))
	{
		FBasouEnt* E = Ent(S.Str(TEXT("ent")));
		if (!E || !E->IsAlive()) { return true; }
		St.Cool -= Dt;
		const FVector Q = E->Pos();
		const double Dist = FVector::Dist2D(Q, Me());
		Mark(TEXT("go"), Q, ColEnemy, E->Name);
		if (Dist > 3000.0) { Guide(Q); } else { NoGuide(); }
		const float LostSec = static_cast<float>(S.Num(TEXT("lostSec"), 14.0));
		if (Dist > S.Num(TEXT("lost"), 170.0) * 100.0)
		{
			St.Far += Dt;
			if (St.Far > 1.f) { if (ABasouHUD* H = Hud()) { H->Help(FString::Printf(TEXT("離されている　あと%d秒"), FMath::CeilToInt(LostSec - St.Far)), 0.6f); } }
			if (St.Far > LostSec) { Fail(S.Str(TEXT("lostText"), E->Name + TEXT("を見失った"))); return false; }
		}
		else { St.Far = 0.f; }
		const FString Mode = S.Str(TEXT("mode"), TEXT("down"));
		if (Mode == TEXT("toss")) { return St.N >= static_cast<int32>(S.Num(TEXT("n"), 1.0)); }
		if (Mode == TEXT("near"))
		{
			const float Sec = static_cast<float>(S.Num(TEXT("sec"), 10.0));
			St.Near = FMath::Max(0.f, St.Near + (Dist < S.Num(TEXT("r"), 9.0) * 100.0 ? Dt : -Dt * 0.4f));
			Bar(TEXT("chase"), S.Str(TEXT("label"), TEXT("追跡")), FMath::Clamp(St.Near / Sec, 0.f, 1.f));
			return St.Near >= Sec;
		}
		return Beaten(*E);
	}
	if (Type == TEXT("defeat") || Type == TEXT("destroy")) { return TickDefeat(S); }
	if (Type == TEXT("defend"))
	{
		Mark(TEXT("goal"), St.Goal, ColFriend, S.Str(TEXT("goalLabel"), TEXT("守れ")));
		double Min = 1.0e12;
		for (const FString& T : Tags(S.Get(TEXT("ent"))))
		{
			for (FBasouEnt* E : All(T))
			{
				if (Beaten(*E)) { continue; }
				const double Dist = FVector::Dist2D(E->Pos(), St.Goal);
				Min = FMath::Min(Min, Dist);
				if (Dist < S.Num(TEXT("goalR"), 14.0) * 100.0 && !E->bThrough)
				{
					E->bThrough = E->bBeaten = true;
					if (ABasouVehicle* V = E->Vehicle()) { V->DriveStop(); }
					if (++St.Through > static_cast<int32>(S.Num(TEXT("allow")))) { Fail(S.Str(TEXT("failText"), TEXT("突破された"))); return false; }
				}
			}
		}
		if (Min < 1.0e11) { Bar(TEXT("defend"), S.Str(TEXT("barLabel"), TEXT("村までの距離")), static_cast<float>(FMath::Clamp(Min / (S.Num(TEXT("span"), 300.0) * 100.0), 0.0, 1.0))); }
		return TickDefeat(S);
	}
	if (Type == TEXT("survive"))
	{
		const float Sec = static_cast<float>(S.Num(TEXT("sec"), 30.0));
		ShowTimer = FMath::Max(0.f, Sec - St.T);
		int32 K = 0;
		for (const FBasouJson& Wv : S.Arr(TEXT("waves"))) { if (St.T >= Wv.Num(TEXT("t")) && !St.Waves.Contains(K)) { St.Waves.Add(K); SpawnAll(Wv.Get(TEXT("spawn"))); } ++K; }
		return St.T >= Sec;
	}
	if (Type == TEXT("escape"))
	{
		const bool bFar = FVector::Dist2D(Me(), St.Q) >= S.Num(TEXT("dist"), 90.0) * 100.0;
		const bool bClear = !S.Bool(TEXT("wantedClear"), true) || Wanted == 0;
		if (S.Has(TEXT("to")))
		{
			const FVector Q = Pos(S.Get(TEXT("to")));
			Mark(TEXT("go"), Q, ColGoal, S.Str(TEXT("toLabel")));
			Guide(Q);
			return Near(Q, S.Num(TEXT("r"), 6.0) * 100.0) && bClear;
		}
		if (bFar && !bClear && !St.bOk) { St.bOk = true; Objective(TEXT("[[手配]]が消えるまで隠れろ（銭湯か塗り替えでも消える）")); }
		return bFar && bClear;
	}
	if (Type == TEXT("hide"))
	{
		const bool bSeen = Wanted > 0 && G->GetPolice()->IsSeen();
		const bool bIn = Near(St.Q, S.Num(TEXT("r"), 5.0) * 100.0);
		Mark(TEXT("go"), St.Q, ColGoal, S.Str(TEXT("label"), TEXT("隠れ場所")));
		if (!bIn) { Guide(St.Q); }
		if (bIn && !bSeen) { St.Near += Dt; } else if (bSeen) { St.Near = FMath::Max(0.f, St.Near - Dt * 0.7f); }
		const float Sec = static_cast<float>(S.Num(TEXT("sec"), 10.0));
		Bar(TEXT("hide"), bSeen ? FString(TEXT("見られている")) : S.Str(TEXT("label"), TEXT("息をひそめる")), FMath::Clamp(St.Near / Sec, 0.f, 1.f));
		return St.Near >= Sec;
	}
	if (Type == TEXT("escort"))
	{
		const double Rr = S.Num(TEXT("r"), 6.0) * 100.0;
		Mark(TEXT("go"), St.Q, ColGoal, S.Str(TEXT("label")));
		Guide(St.Q);
		FBasouEnt* E = Ent(S.Str(TEXT("ent")));
		ABasouNpc* N = E ? E->Npc() : nullptr;
		if (!N) { return Near(St.Q, Rr); }
		if (Beaten(*E)) { Fail(E->Name + TEXT("が気絶した")); return false; }
		const double Dist = FVector::Dist2D(N->BodyLocation(), Me());
		if (Dist > 900.0) { Mark(TEXT("esc"), N->BodyLocation(), ColFriend, E->Name); } else { Unmark(TEXT("esc")); }
		const bool bWith = Dist < Rr + 600.0 || (Car && N->GetVehicle() == Car);
		return Near(St.Q, Rr) && bWith && (!Car || FMath::Abs(Car->ForwardSpeed()) < 250.f);
	}
	if (Type == TEXT("bet")) { return St.MiniState != 0; }
	if (Type == TEXT("rhythm") || Type == TEXT("gateball") || Type == TEXT("fish") || Type == TEXT("pull") || Type == TEXT("horserace"))
	{
		if (St.MiniState == 0) { return false; }
		if (St.MiniState == 1 || !S.Bool(TEXT("mustWin"), true)) { return true; }
		Fail(S.Str(TEXT("loseText"), St.MiniReason.IsEmpty() ? FString(TEXT("負けた")) : St.MiniReason));
		return false;
	}
	if (Type == TEXT("sell"))
	{
		Mark(TEXT("go"), St.Q, ColGoal, S.Str(TEXT("label")));
		Guide(St.Q);
		if (GI->SellList(FName(*S.Str(TEXT("shop"), TEXT("pawn")))).Num() == 0) { return true; }
		return GI->GetYen() - St.Value >= static_cast<int64>(S.Num(TEXT("need"), 1.0));
	}
	UE_LOG(LogBasou, Warning, TEXT("知らない手順「%s」を飛ばします（%s）。"), *Type, *Def.Str(TEXT("id")));
	return true;
}

// ── 複数地点 ───────────────────────────────────────────

void FBasouRun::PointSet(const FBasouJson& S, const TArray<FBasouJson>& Pts, const FString& Type)
{
	for (int32 I = 0; I < Pts.Num(); ++I)
	{
		FPoint P;
		P.T = Pts[I];
		P.Id = FName(*FString::Printf(TEXT("ms_%s_%d_%d"), bQuiet ? TEXT("e") : TEXT("s"), Index, I));
		if (P.T.Has(TEXT("ent"))) { if (const FBasouEnt* E = Ent(P.T.Str(TEXT("ent")), static_cast<int32>(P.T.Num(TEXT("i"))))) { P.EntId = E->Id; } }
		P.Q = Pos(P.T.Has(TEXT("at")) ? P.T.Get(TEXT("at")) : P.T);
		const FString Model = P.T.Str(TEXT("model"), S.Str(TEXT("model")));
		if (!Model.IsEmpty() && (Type == TEXT("collect") || Type == TEXT("steal")))
		{
			if (ABasouPickup* K = Owner->GetWorld()->SpawnActor<ABasouPickup>(ABasouPickup::StaticClass(), FTransform(P.Q)))
			{
				K->Setup(FName(*Model), TEXT("mission"), P.Id, static_cast<float>(P.T.Num(TEXT("scale"), S.Num(TEXT("scale"), 1.0))), Type == TEXT("collect"));
				P.Prop = K;
			}
		}
		St.Points.Add(P);
	}
	if (Type != TEXT("steal")) { Count(FString::Printf(TEXT("0/%d"), static_cast<int32>(S.Num(TEXT("need"), St.Points.Num())))); }
	if (Type == TEXT("collect")) { return; }
	for (int32 I = 0; I < St.Points.Num(); ++I)
	{
		const FPoint& P = St.Points[I];
		FBasouInteract N;
		N.Id = P.Id;
		N.Where = [this, I]() { return St.Points.IsValidIndex(I) ? PointPos(St.Points[I]) : FVector(1.0e9); };
		N.Radius = static_cast<float>(P.T.Num(TEXT("r"), S.Num(TEXT("r"), 2.4)) * 100.0);
		N.Priority = 5;
		N.Hold = static_cast<float>(P.T.Num(TEXT("hold"), S.Num(TEXT("hold"), Type == TEXT("steal") ? 0.45 : 0.0)));
		N.Label = P.T.Str(TEXT("label"), S.Str(TEXT("label"), TEXT("調べる")));
		N.HoldLabel = P.T.Str(TEXT("holdLabel"), S.Str(TEXT("holdLabel")));
		if (Type == TEXT("steal"))
		{
			const FBasouItemDef* It = GI->ItemDef(FName(*P.T.Str(TEXT("item"))));
			N.Radius = 190.f;
			N.Label = (It ? It->Name : FString(TEXT("金目の物"))) + TEXT("を拝借する");
			N.HoldLabel = TEXT("拝借中");
		}
		N.bFromVehicle = S.Bool(TEXT("fromVehicle"));
		N.Enabled = [this, I]() { return St.Points.IsValidIndex(I) && !St.Points[I].bDone && !Owner->IsCutscene(); };
		N.Use = [this, I, Type]() { UsePoint(I, Type); };
		Hooks.Add(N.Id);
		G->GetInteractions()->Register(N);
	}
}

FVector FBasouRun::PointPos(const FPoint& P)
{
	if (P.EntId >= 0) { if (const FBasouEnt* E = EntById(P.EntId)) { return E->Pos(); } }
	return P.Q;
}

int32 FBasouRun::PointsDone() const
{
	int32 N = 0;
	for (const FPoint& P : St.Points) { if (P.bDone) { ++N; } }
	return N;
}

void FBasouRun::UsePoint(int32 I, FString Type)
{
	if (!St.Points.IsValidIndex(I) || St.Points[I].bDone || !Steps.IsValidIndex(Index)) { return; }
	const FBasouJson S = Steps[Index];
	FPoint& P = St.Points[I];
	P.bDone = true;
	const FBasouJson T = P.T;
	const FVector Q = PointPos(P);
	if (AActor* A = P.Prop.Get()) { A->Destroy(); }
	Unmark(P.Id.ToString());
	G->PlayUi(Type == TEXT("collect") ? TEXT("pickup") : TEXT("confirm"), 0.8f);
	ABasouPlayer* U = Ume();
	if (U && !U->GetVehicle()) { U->PlayClip(Type == TEXT("deliver") ? TEXT("bow") : TEXT("pickup"), 0.12f); }
	if (Type == TEXT("steal"))
	{
		const FName ItemId(*T.Str(TEXT("item")));
		const FBasouItemDef* It = GI->ItemDef(ItemId);
		St.Value += It && It->Sell > 0 ? It->Sell : 1000;
		Result.Stolen = St.Value;
		GI->AddItem(ItemId, 1);
		if (It) { G->Toast(FString::Printf(TEXT("%s（%d円相当）"), *It->Name, It->Sell)); }
		Count(FString::Printf(TEXT("%lld / %d円"), St.Value, static_cast<int32>(S.Num(TEXT("need")))));
	}
	else
	{
		Count(FString::Printf(TEXT("%d/%d"), PointsDone(), static_cast<int32>(S.Num(TEXT("need"), St.Points.Num()))));
		if (Type == TEXT("deliver") && S.Get(TEXT("item")).IsString()) { GI->AddItem(FName(*S.Str(TEXT("item"))), -1); }
		if (Type == TEXT("collect") && S.Has(TEXT("give"))) { GI->AddItem(FName(*S.Str(TEXT("give"))), 1); }
		if (T.Has(TEXT("give"))) { GI->AddItem(FName(*T.Str(TEXT("give"))), 1); }
		const FString Fx = T.Str(TEXT("fx"), S.Str(TEXT("fx"), Type == TEXT("collect") ? TEXT("star") : TEXT("")));
		if (!Fx.IsEmpty() && G->GetFx()) { G->GetFx()->Burst(FxOf(Fx), Q + FVector(0.0, 0.0, 60.0), 0.8f); }
		const FString Sfx = T.Str(TEXT("sfx"), S.Str(TEXT("sfx")));
		if (!Sfx.IsEmpty()) { G->PlaySfx(FName(*Sfx), Q, 1.f); }
	}
	if (T.Has(TEXT("lines"))) { SayLines(T.Get(TEXT("lines"))); }
	if (T.Has(TEXT("spawn"))) { SpawnAll(T.Get(TEXT("spawn"))); }
	if (T.Has(TEXT("breakEnt")))
	{
		if (FBasouEnt* E = Ent(T.Str(TEXT("breakEnt")), static_cast<int32>(T.Num(TEXT("bi")))))
		{
			E->bBeaten = true;
			if (G->GetFx()) { G->GetFx()->Burst(EBasouFx::Smoke, E->Pos(), 1.f); G->GetFx()->Burst(EBasouFx::Spark, E->Pos(), 1.f); }
			if (ABasouVehicle* V = E->Vehicle()) { V->DriveStop(); }
			else if (AActor* A = E->Actor.Get()) { A->Destroy(); }
		}
	}
	if (T.Has(TEXT("crime"))) { G->ReportCrime(TEXT("property"), Q, static_cast<int32>(T.Num(TEXT("crime")))); }
	if (T.Bool(TEXT("explode"))) { G->Explode(Q + FVector(0.0, 0.0, 50.0), 400.f, 30.f, 1200.f, U); }
}

void FBasouRun::MarkPoints()
{
	double BestD = 1.0e12;
	FVector Best = FVector::ZeroVector;
	for (const FPoint& P : St.Points)
	{
		if (P.bDone) { continue; }
		const FVector Q = PointPos(P);
		Mark(P.Id.ToString(), Q, ColGoal, P.T.Str(TEXT("name")));
		const double Dist = FVector::Dist2D(Q, Me());
		if (Dist < BestD) { BestD = Dist; Best = Q; }
	}
	if (BestD < 1.0e11) { Guide(Best); }
}

// ── 場所と登場物 ───────────────────────────────────────

FVector FBasouRun::Pos(const FBasouJson& Spec, double* OutHeading) const
{
	FVector P = FVector::ZeroVector;
	double H = 0.0;
	const bool bPlayer = !Spec.IsValid() || (Spec.IsString() && Spec.AsStr() == TEXT("player")) || Spec.Bool(TEXT("player"));
	const bool bHere = Spec.IsString() && Spec.AsStr() == TEXT("@here");
	if (bPlayer || bHere || Spec.Has(TEXT("ent")))
	{
		if (bHere) { P = Here; }
		else if (bPlayer)
		{
			P = Me();
			if (const ABasouPlayer* U = Ume()) { P = U->FeetLocation(); H = FMath::DegreesToRadians(90.0 - U->GetActorRotation().Yaw); }
		}
		else
		{
			const FName Tag(*Spec.Str(TEXT("ent")));
			int32 Skip = static_cast<int32>(Spec.Num(TEXT("i")));
			bool bFound = false;
			for (const TUniquePtr<FBasouEnt>& E : Ents)
			{
				if (E->Tag != Tag || Skip-- > 0) { continue; }
				P = E->Pos();
				if (const AActor* A = E->Actor.Get()) { H = FMath::DegreesToRadians(90.0 - A->GetActorRotation().Yaw); }
				bFound = true;
				break;
			}
			if (!bFound) { P = Me(); }
		}
		const double F = Spec.Num(TEXT("front")) * 100.0;
		const double Sd = Spec.Num(TEXT("side")) * 100.0;
		P.X += FMath::Sin(H) * F + FMath::Cos(H) * Sd + Spec.Num(TEXT("dx")) * 100.0;
		P.Y += FMath::Cos(H) * F - FMath::Sin(H) * Sd + Spec.Num(TEXT("dz")) * 100.0;
		const double Up = Spec.Num(TEXT("up")) * 100.0;      // UBasouData::ResolvePlace と同じ決まり
		P = Up != 0.0 ? FVector(P.X, P.Y, D->GroundZ(P.X, P.Y) + Up) : D->SnapToGround(P);
		H = Spec.Has(TEXT("h")) ? Spec.Num(TEXT("h")) : H + Spec.Num(TEXT("turn"));
	}
	else if (!D->ResolvePlace(Spec, P, H))
	{
		UE_LOG(LogBasou, Warning, TEXT("任務「%s」の場所の指定が読めません。ウメの位置で代用します。"), *Def.Str(TEXT("id")));
		P = Me();
	}
	if (OutHeading) { *OutHeading = H; }
	return P;
}

FBasouEnt* FBasouRun::EntById(int32 Id)
{
	for (const TUniquePtr<FBasouEnt>& E : Ents) { if (E->Id == Id) { return E.Get(); } }
	return nullptr;
}

FBasouEnt* FBasouRun::Ent(const FString& Tag, int32 I)
{
	const TArray<FBasouEnt*> L = All(Tag);
	return L.IsValidIndex(I) ? L[I] : nullptr;
}

TArray<FBasouEnt*> FBasouRun::All(const FString& Tag)
{
	TArray<FBasouEnt*> Out;
	if (Tag.IsEmpty()) { return Out; }
	const FName T(*Tag);
	for (const TUniquePtr<FBasouEnt>& E : Ents) { if (E->Tag == T) { Out.Add(E.Get()); } }
	return Out;
}

void FBasouRun::SpawnAll(const FBasouJson& L) { for (const FBasouJson& E : List(L)) { SpawnSpec(E); } }

void FBasouRun::SpawnSpec(const FBasouJson& Spec)
{
	if (bReplaying && SpentTags.Contains(Spec.Str(TEXT("tag")))) { return; }
	double H = 0.0;
	const FVector P = Pos(Spec.Get(TEXT("at")), &H);
	const int32 N = FMath::Max(1, static_cast<int32>(Spec.Num(TEXT("n"), 1.0)));
	for (int32 K = 0; K < N; ++K)
	{
		FVector Q = P;
		if (N > 1)
		{
			const double A = static_cast<double>(K) / N * UE_DOUBLE_TWO_PI + 0.4;
			const double R = Spec.Num(TEXT("spread"), 2.5) * 100.0;
			Q = D->SnapToGround(P + FVector(FMath::Sin(A) * R, FMath::Cos(A) * R, 0.0));
		}
		SpawnOne(Spec, Q, H, K);
	}
}

void FBasouRun::SpawnOne(const FBasouJson& Spec, const FVector& P, double Heading, int32 K)
{
	TUniquePtr<FBasouEnt> E = MakeUnique<FBasouEnt>();
	E->Id = NextId++;
	E->Tag = FName(*Spec.Str(TEXT("tag"), TEXT("_")));
	E->Spec = Spec;
	E->Name = Spec.Str(TEXT("name"));
	const TArray<FBasouJson> Names = Spec.Arr(TEXT("names"));
	if (Names.Num() > 0) { E->Name = Names[K % Names.Num()].AsStr(); }
	E->SpawnPos = P;
	E->SpawnYaw = BasouMath::HeadingToYaw(Heading);
	const float Hp = static_cast<float>(Spec.Num(TEXT("hp")));

	if (Spec.Has(TEXT("vehicle")))
	{
		E->Kind = FBasouEnt::EKind::Vehicle;
		const FName Type(*Spec.Str(TEXT("vehicle")));
		if (Spec.Bool(TEXT("own"))) { G->RemoveParked(Type); }   // 自分の車は1台だけ。前のを片づけて出し直す
		ABasouVehicle* V = G->SpawnVehicle(Type, P, E->SpawnYaw);
		if (!V) { return; }
		if (E->Name.IsEmpty()) { E->Name = V->GetDef().Name; }
		V->bPersistent = true;
		if (Hp > 0.f) { V->SetMaxHp(Hp); }
		if (Spec.Has(TEXT("color"))) { V->SetPaint(UBasouData::ParseColor(Spec.Str(TEXT("color")), FLinearColor::White)); }
		E->Actor = V;
		if (Spec.Has(TEXT("driver")))
		{
			if (ABasouNpc* N = G->SpawnNpc(FName(*Spec.Str(TEXT("driver"))), P + FVector(0.0, 0.0, 200.0), E->SpawnYaw, Spec.Str(TEXT("driverName"), TEXT("運転手"))))
			{
				N->bMissionActor = true;
				N->bPersistent = true;
				N->SetMode(EBasouNpcMode::Idle);
				V->Enter(N, 0);
				E->Driver = N;
				E->bHadDriver = true;
			}
		}
		if (Spec.Has(TEXT("route")) || Spec.Has(TEXT("hunt"))) { Drive(*E, Spec); }
	}
	else if (Spec.Has(TEXT("prop")))
	{
		E->Kind = FBasouEnt::EKind::Prop;
		if (ABasouTarget* T = Owner->GetWorld()->SpawnActor<ABasouTarget>(ABasouTarget::StaticClass(), FTransform(FRotator(0.0, BasouMath::HeadingToMeshYaw(Heading), 0.0), P)))
		{
			T->Setup(FName(*Spec.Str(TEXT("prop"))), Hp, static_cast<float>(Spec.Num(TEXT("scale"), 1.0)));
			E->Actor = T;
		}
	}
	else
	{
		ABasouNpc* N = nullptr;
		const FString Vid = Spec.Str(TEXT("villager"));
		if (!Vid.IsEmpty() && G->GetPopulation())
		{
			N = G->GetPopulation()->FindOrSpawnVillager(FName(*Vid), P, E->SpawnYaw);
			if (N)
			{
				E->bBorrowed = true;
				if (N->GetVehicle()) { N->GetVehicle()->Exit(N, true); }
				N->SetActorHiddenInGame(false);
				N->SetActorEnableCollision(true);
				N->SetActorLocationAndRotation(P + FVector(0.0, 0.0, 90.0), FRotator(0.0, E->SpawnYaw, 0.0), false, nullptr, ETeleportType::TeleportPhysics);
				if (E->Name.IsEmpty()) { E->Name = N->DisplayName; }
			}
		}
		if (!N) { N = G->SpawnNpc(FName(*Spec.Str(TEXT("animal"), Spec.Str(TEXT("npc"), TEXT("jiji")))), P, E->SpawnYaw, E->Name); }
		if (!N) { return; }
		N->bMissionActor = true;
		N->bPersistent = true;
		N->bBeaten = false;
		if (Hp > 0.f) { N->MaxHp = N->Hp = Hp; }
		const double Sc = Spec.Num(TEXT("scale"), 1.0);
		if (Sc != 1.0) { N->SetActorScale3D(FVector(Sc)); N->Toughness = 0.6f; }
		if (Spec.Has(TEXT("weapon"))) { N->FightWeapon = FName(*Spec.Str(TEXT("weapon"))); }
		if (Spec.Has(TEXT("anim"))) { N->LoopAnim = FName(*Spec.Str(TEXT("anim"))); }
		N->SetMode(EBasouNpcMode::Idle);
		E->Actor = N;
		const FString B = Spec.Str(TEXT("behavior"));
		if (!B.IsEmpty() && B != TEXT("attack")) { Behave(*E, B, Spec); }
		if (B == TEXT("attack") || Spec.Has(TEXT("weapon")) || Spec.Has(TEXT("animal"))) { N->Faction = TEXT("enemy"); N->bStayDown = true; }
	}
	Ents.Add(MoveTemp(E));
}

void FBasouRun::Drive(FBasouEnt& E, const FBasouJson& Spec)
{
	ABasouVehicle* V = E.Vehicle();
	if (!V) { return; }
	const float Speed = static_cast<float>(Spec.Num(TEXT("speed"), 7.0));
	if (Spec.Has(TEXT("hunt")))
	{
		const FString T = Spec.Str(TEXT("hunt"));
		const FBasouEnt* X = T == TEXT("player") ? nullptr : Ent(T);
		AActor* Prey = X ? X->Actor.Get() : static_cast<AActor*>(Ume());
		if (Prey) { V->bRam = true; V->DriveChase(Prey, Speed); }
		return;
	}
	TArray<FVector> Path;
	FVector A = V->GetActorLocation();
	for (const FBasouJson& W : Spec.Arr(TEXT("route")))
	{
		const FVector B = Pos(W);
		if (W.Bool(TEXT("straight")) || D->Roads.IsEmpty()) { Path.Add(B); }
		else { TArray<FVector> Leg = D->Roads.Path(A, B); if (Path.Num() > 0 && Leg.Num() > 0) { Leg.RemoveAt(0); } Path.Append(Leg); Path.Add(B); }
		A = B;
	}
	if (Path.Num() > 0) { V->DriveRoute(Path, Speed, Spec.Bool(TEXT("loop")), static_cast<float>(Spec.Num(TEXT("lookahead")))); }
}

void FBasouRun::Behave(FBasouEnt& E, const FString& What, const FBasouJson& Opts)
{
	if (What == TEXT("leave")) { Release(E); return; }
	if (What == TEXT("drive")) { Drive(E, Opts); return; }
	ABasouNpc* N = E.Npc();
	if (!N || N->IsDown()) { return; }
	ABasouPlayer* U = Ume();
	if (What == TEXT("attack"))
	{
		const FBasouEnt* X = Opts.Has(TEXT("target")) ? Ent(Opts.Str(TEXT("target"))) : nullptr;
		N->Faction = TEXT("enemy");
		N->bStayDown = true;
		N->SetTarget(X ? X->Actor.Get() : static_cast<AActor*>(U));
		N->SetMode(EBasouNpcMode::Attack);
	}
	else if (What == TEXT("follow")) { N->SetTarget(U); N->SetMode(EBasouNpcMode::Follow); }
	else if (What == TEXT("flee")) { N->bStayDown = true; N->RunSpeed = 560.f; N->SetMode(EBasouNpcMode::Flee); }
	else if (What == TEXT("guard")) { N->Faction = TEXT("enemy"); N->bStayDown = true; N->SetMode(EBasouNpcMode::Guard); }
	else if (What == TEXT("cower")) { N->SetMode(EBasouNpcMode::Cower); }
	else if (What == TEXT("wander")) { N->SetMode(EBasouNpcMode::Wander); }
	else if (What == TEXT("goto")) { N->GoTo(Pos(Opts.Get(TEXT("to"))), Opts.Bool(TEXT("run"))); }
	else { N->SetMode(EBasouNpcMode::Idle); }
}

void FBasouRun::Release(FBasouEnt& E)
{
	AActor* A = E.Actor.Get();
	E.Actor.Reset();
	if (ABasouNpc* Dr = E.Driver.Get())
	{
		Dr->bMissionActor = false;
		if (!(A && Cast<ABasouVehicle>(A) && E.Spec.Bool(TEXT("keep")))) { if (Dr->GetVehicle()) { Dr->GetVehicle()->Exit(Dr, true); } Dr->Destroy(); }
	}
	if (!A) { return; }
	if (ABasouNpc* N = Cast<ABasouNpc>(A))
	{
		N->bMissionActor = false;
		N->bStayDown = false;
		N->LoopAnim = NAME_None;
		if (E.bBorrowed)
		{
			N->Faction = TEXT("villager");
			N->SetTarget(nullptr);
			N->SetMode(N->Villager.Has(TEXT("routine")) ? EBasouNpcMode::Routine : EBasouNpcMode::Wander);
		}
		else { if (N->GetVehicle()) { N->GetVehicle()->Exit(N, true); } N->Destroy(); }
		return;
	}
	if (ABasouVehicle* V = Cast<ABasouVehicle>(A))
	{
		const ABasouPlayer* U = Ume();
		if ((U && U->GetVehicle() == V) || E.Spec.Bool(TEXT("keep"))) { V->bPersistent = E.Spec.Bool(TEXT("keep")); V->DriveStop(); return; }
		for (int32 S = 0; S < V->SeatCount(); ++S) { if (ABasouCharacter* C = V->GetOccupant(S)) { V->Exit(C, true); } }
	}
	A->Destroy();
}

void FBasouRun::Despawn(FName Tag)
{
	for (int32 I = Ents.Num() - 1; I >= 0; --I) { if (Ents[I]->Tag == Tag) { Release(*Ents[I]); Ents.RemoveAt(I); } }
}

void FBasouRun::TickEnts(float Dt)
{
	TArray<int32> Remake;
	for (const TUniquePtr<FBasouEnt>& Ptr : Ents)
	{
		FBasouEnt& E = *Ptr;
		if (E.bBeaten) { continue; }
		ABasouVehicle* V = E.Vehicle();
		if (E.Kind == FBasouEnt::EKind::Vehicle)
		{
			const ABasouNpc* Dr = E.Driver.Get();
			// ウメが使う車は、水につかって動かなくなったら壊れたのと同じ扱いで代わりを届ける。敵の車は今までどおり
			if (V && !V->IsWrecked() && (E.bHadDriver || !V->IsFlooded()))
			{
				if (E.bHadDriver && (V->GetDriver() == Ume() || !Dr || Dr->IsDown() || Dr->GetVehicle() != V)) { E.bBeaten = true; V->DriveStop(); continue; }
				if (E.Spec.Has(TEXT("rubber")) && E.Spec.Has(TEXT("route")))
				{
					// 離れすぎたら待ち、近すぎたら急ぐ
					const double Dist = FVector::Dist2D(V->GetActorLocation(), Me()) / 100.0;
					V->SetAutoSpeed(static_cast<float>(E.Spec.Num(TEXT("speed"), 7.0) * FMath::Clamp(1.35 - Dist / E.Spec.Num(TEXT("rubber"), 80.0), 0.45, 1.25)));
				}
				E.GoneTime = 0.f;
				continue;
			}
			if (E.bHadDriver) { E.bBeaten = true; continue; }
			E.GoneTime += Dt;
			if (E.GoneTime > 4.f && E.Spec.Bool(TEXT("respawn"), true)) { Remake.Add(E.Id); }
		}
		else if (E.Kind == FBasouEnt::EKind::Npc && !E.IsAlive())
		{
			E.GoneTime += Dt;
			if (E.GoneTime > 1.5f) { Remake.Add(E.Id); }
		}
		else if (E.Kind == FBasouEnt::EKind::Prop && !E.IsAlive()) { E.bBeaten = true; }
	}
	// 必要な物が消えたら代わりを出して、詰まないようにする
	for (const int32 Id : Remake)
	{
		FBasouEnt* Old = EntById(Id);
		if (!Old) { continue; }
		FVector P = Old->SpawnPos;
		const FBasouJson Spec = Old->Spec;
		const bool bCar = Old->Kind == FBasouEnt::EKind::Vehicle;
		ABasouVehicle* Sunk = Old->Vehicle();
		if (bCar)
		{
			// 近い道ばたから順に、車体の四方まで乾いている所を探す。無ければ最初の置き場所
			FRandomStream R(Id * 31 + static_cast<int32>(Age));
			auto Dry = [this](const FVector& Q)
			{
				for (const FVector& Off : { FVector(0.0, 0.0, 0.0), FVector(260.0, 0.0, 0.0), FVector(-260.0, 0.0, 0.0), FVector(0.0, 260.0, 0.0), FVector(0.0, -260.0, 0.0) })
				{
					if (D->WaterDepth(Q + Off) > 5.0) { return false; }
				}
				return true;
			};
			bool bFound = false;
			for (const double Far : { 2600.0, 2600.0, 2600.0, 5000.0, 5000.0, 9000.0, 9000.0, 15000.0, 22000.0 })
			{
				FVector Q;
				if (D->FindSpawnNear(Me(), 800.0, Far, R, Q) && Dry(Q)) { P = Q; bFound = true; break; }
			}
			if (!bFound && !Dry(P)) { P = D->SnapToGround(D->SpawnPos); }
			// 座ったままだと片づけられないので、先に降ろす
			if (Sunk) { for (int32 I = 0; I < Sunk->SeatCount(); ++I) { if (ABasouCharacter* C = Sunk->GetOccupant(I)) { Sunk->Exit(C, true); } } }
		}
		const FString Name = Old->Name;
		const double Hd = FMath::DegreesToRadians(90.0 - Old->SpawnYaw);
		Release(*Old);
		if (IsValid(Sunk)) { Sunk->bPersistent = false; }   // 「残す車」でも、沈んだ方は後で片づく
		Ents.RemoveAll([Id](const TUniquePtr<FBasouEnt>& X) { return X->Id == Id; });
		SpawnOne(Spec, P, Hd, 0);
		if (Ents.Num() > 0) { Ents.Last()->Id = Id; }
		if (bCar) { G->Toast(TEXT("代わりの") + Name + TEXT("が届いた")); }
	}
}

void FBasouRun::EnsureCast(const TArray<FBasouJson>& Lines)
{
	TSet<FString> Seen;
	int32 K = 0;
	static const double Sides[] = { 0.0, 1.4, -1.4, 2.6 };
	for (const FBasouJson& L : Lines)
	{
		const FString Who = L.Str(TEXT("who"));
		if (Who.IsEmpty() || Who == TEXT("ウメ") || L.Bool(TEXT("off")) || Seen.Contains(Who)) { continue; }
		Seen.Add(Who);
		if (const ABasouCharacter* A = Cast<ABasouCharacter>(FindSpeaker(Who))) { if (!A->IsDown() && FVector::Dist2D(A->BodyLocation(), Me()) < 900.0) { continue; } }
		FString Vid;
		FString Arch = TEXT("oyaji");
		if (Who == TEXT("キヨ")) { Vid = TEXT("kiyo"); Arch = TEXT("kiyo"); }
		for (const FBasouJson& V : D->Npcs.Arr(TEXT("villagers"))) { if (V.Str(TEXT("name")) == Who) { Vid = V.Str(TEXT("id")); Arch = V.Str(TEXT("archetype"), Arch); break; } }
		const FString Vl = Vid.IsEmpty() ? FString() : FString::Printf(TEXT(",\"villager\":\"%s\""), *Vid);
		SpawnSpec(FBasouJson::Parse(FString::Printf(TEXT("{\"tag\":\"_cast\",\"name\":\"%s\",\"npc\":\"%s\"%s,\"at\":{\"player\":true,\"front\":2,\"side\":%.2f,\"turn\":3.14159}}"), *Who, *Arch, *Vl, Sides[K++ % 4])));
	}
}

AActor* FBasouRun::FindSpeaker(const FString& Who) const
{
	if (Who == TEXT("ウメ")) { return Ume(); }
	for (const TUniquePtr<FBasouEnt>& E : Ents)
	{
		if (E->Name == Who && E->IsAlive()) { return E->Actor.Get(); }
		const ABasouNpc* Dr = E->Driver.Get();
		if (Dr && Dr->DisplayName == Who) { return E->Driver.Get(); }
	}
	for (ABasouCharacter* C : G->GetCharacters()) { if (IsValid(C) && C->DisplayName == Who && !C->IsHidden()) { return C; } }
	return nullptr;
}

void FBasouRun::PlaceUme(const FBasouJson& Spec)
{
	double H = 0.0;
	const FVector P = Pos(Spec, &H);
	if (ABasouPlayer* U = Ume()) { U->Relocate(P, BasouMath::HeadingToYaw(H)); }
}

// ── 表示 ───────────────────────────────────────────────

void FBasouRun::Objective(const FString& T)
{
	Text = T;
	Sub.Reset();
	if (ABasouHUD* H = Hud()) { H->Objective(Text); }
}

void FBasouRun::Count(const FString& T)
{
	if (Sub == T) { return; }
	Sub = T;
	if (ABasouHUD* H = Hud()) { H->Objective(Text.IsEmpty() ? FString() : (Sub.IsEmpty() ? Text : Text + TEXT("　") + Sub)); }
}

void FBasouRun::Mark(const FString& Id, const FVector& P, const FLinearColor& C, const FString& Label)
{
	const FName K(*((bQuiet ? TEXT("me_") : TEXT("ms_")) + Id));
	FBasouMarker M;
	M.Id = K;
	M.Pos = P;
	M.Color = C;
	M.Label = Label;
	Marks.Add(K);
	if (ABasouHUD* H = Hud()) { H->SetMarker(M); }
}

void FBasouRun::Unmark(const FString& Id)
{
	const FName K(*((bQuiet ? TEXT("me_") : TEXT("ms_")) + Id));
	if (Marks.Remove(K) > 0) { if (ABasouHUD* H = Hud()) { H->ClearMarker(K); } }
}

void FBasouRun::Guide(const FVector& P)
{
	if (Near(P, 4500.0)) { NoGuide(); return; }
	if (GuideTime > 0.f && FVector::Dist2D(P, GuideAt) < 1200.0) { return; }
	GuideTime = 2.f;
	GuideAt = P;
	if (ABasouHUD* H = Hud()) { H->SetRoute(D->Roads.IsEmpty() ? TArray<FVector>{ Me(), P } : D->Roads.Path(Me(), P)); }
}

void FBasouRun::NoGuide()
{
	if (GuideAt.X > 1.0e8) { return; }
	GuideAt = FVector(1.0e9);
	if (ABasouHUD* H = Hud()) { H->SetRoute(TArray<FVector>()); }
}

void FBasouRun::Bar(const TCHAR* Id, const FString& Label, float Ratio) { if (ABasouHUD* H = Hud()) { H->Bar(FName(Id), Label, Ratio); } }

void FBasouRun::SayLines(const FBasouJson& Lines) { for (const FBasouJson& L : List(Lines)) { SayQueue.Add(L); } }

void FBasouRun::TickSay(float Dt)
{
	SayWait -= Dt;
	if (SayWait > 0.f || SayQueue.Num() == 0) { return; }
	const FBasouJson L = SayQueue[0];
	SayQueue.RemoveAt(0);
	const FString T = L.IsString() ? L.AsStr() : L.Str(TEXT("text"));
	const float Sec = static_cast<float>(L.Num(TEXT("sec"), FMath::Min(6.0, 1.2 + Plain(T).Len() * 0.1)));
	SayWait = Sec + 0.15f;
	const FString Who = L.Str(TEXT("who"));
	G->Say(Who, T, Sec);
	if (ABasouNpc* N = Cast<ABasouNpc>(FindSpeaker(Who))) { if (!N->IsDown() && !N->GetVehicle()) { N->PlayClip(TEXT("talk"), 0.2f, false, 1.f, true); } }
}

// ── 知らせ ─────────────────────────────────────────────

void FBasouRun::NotifyDown(AActor* Who)
{
	for (const TUniquePtr<FBasouEnt>& E : Ents)
	{
		if (E->Actor.Get() != Who || E->bBeaten) { continue; }
		E->bBeaten = true;
		if (E->Spec.Has(TEXT("onDown"))) { SayLines(E->Spec.Get(TEXT("onDown"))); }
	}
}

void FBasouRun::NotifyDestroyed(AActor* V)
{
	for (const TUniquePtr<FBasouEnt>& E : Ents) { if (E->Actor.Get() == V && E->bHadDriver) { E->bBeaten = true; } }
}

void FBasouRun::NotifyCrash(ABasouVehicle* V, float DeltaV)
{
	if (Cargo <= 0 || !Steps.IsValidIndex(Index) || CargoCool > 0.f) { return; }
	const FBasouJson S = Steps[Index];
	const FBasouJson C = S.Get(TEXT("cargo"));
	const FBasouEnt* E = Ent(S.Str(TEXT("vehicle")));
	if (!C.IsObject() || !E || E->Vehicle() != V) { return; }
	CargoCool = 0.8f;
	const double Impulse = DeltaV / 100.0 * V->GetDef().Mass;
	const int32 Lost = FMath::Min(Cargo, FMath::Clamp(FMath::RoundToInt(static_cast<float>(Impulse / C.Num(TEXT("k"), 2500.0))), 1, 5));
	Cargo -= Lost;
	G->Toast(FString::Printf(TEXT("%sが%d%s落ちた"), *C.Str(TEXT("name"), TEXT("荷")), Lost, *C.Str(TEXT("unit"), TEXT("本"))));
	Count(FString::Printf(TEXT("%s %d"), *C.Str(TEXT("name")), Cargo));
}

void FBasouRun::Cleanup()
{
	ExitStep();
	for (const TUniquePtr<FBasouEnt>& E : Ents) { Release(*E); }
	Ents.Reset();
	SayQueue.Reset();
	Text.Reset();
	if (ABasouHUD* H = Hud())
	{
		H->Objective(FString());
		if (bTimerShown) { H->Timer(-1.f); bTimerShown = false; }
	}
}
