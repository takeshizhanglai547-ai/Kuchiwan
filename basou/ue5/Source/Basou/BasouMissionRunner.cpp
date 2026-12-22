#include "BasouMissionRunner.h"
#include "Basou.h"
#include "BasouActivities.h"
#include "BasouData.h"
#include "BasouGameInstance.h"
#include "BasouGameMode.h"
#include "BasouHUD.h"
#include "BasouInteract.h"
#include "BasouNpc.h"
#include "BasouPlayer.h"
#include "BasouPolice.h"
#include "BasouSky.h"
#include "BasouVehicle.h"
#include "Camera/CameraActor.h"
#include "Camera/CameraComponent.h"
#include "CollisionQueryParams.h"
#include "Components/SceneComponent.h"
#include "Engine/HitResult.h"
#include "Engine/World.h"
#include "Misc/DateTime.h"
#include "GameFramework/PlayerController.h"
#include "Kismet/GameplayStatics.h"

ABasouMissionRunner::ABasouMissionRunner()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

ABasouMissionRunner::~ABasouMissionRunner() {}

ABasouActivities* ABasouMissionRunner::GetActivities() const
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	return G ? G->GetActivities() : nullptr;
}

void ABasouMissionRunner::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(static_cast<int32>(FDateTime::Now().GetTicks() & 0x7fffffff));
	LoadDefs();
}

void ABasouMissionRunner::EndPlay(const EEndPlayReason::Type EndPlayReason)
{
	// ゲーム終了時は片付けをせずに手放すだけ（相手のアクターも一緒に消えるため）
	bCut = false;
	CutDone = nullptr;
	Active.Reset();
	Event.Reset();
	Super::EndPlay(EndPlayReason);
}

void ABasouMissionRunner::LoadDefs()
{
	const UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	auto Add = [this](const TArray<FBasouJson>& L, int32 Kind)
	{
		int32 No = 1;
		for (const FBasouJson& M : L)
		{
			FDef X;
			X.Id = FName(*M.Str(TEXT("id")));
			X.Json = M;
			X.Kind = Kind;
			X.No = No++;
			Defs.Add(X);
		}
	};
	Add(D->Missions.Arr(TEXT("missions")), 0);
	Add(D->Missions.Arr(TEXT("sides")), 1);
	Add(D->Activities.Arr(TEXT("gp")), 2);
	Add(D->Missions.Arr(TEXT("events")), 3);
	if (D->Missions.Get(TEXT("opening")).IsObject())
	{
		FDef X;
		X.Id = TEXT("opening");
		X.Json = D->Missions.Get(TEXT("opening"));
		X.Kind = 4;
		Defs.Add(X);
	}
	UE_LOG(LogBasou, Log, TEXT("任務の定義を %d 件読みました。"), Defs.Num());
	if (Defs.Num() == 0) { UE_LOG(LogBasou, Error, TEXT("任務が1件もありません。Content/Data/missions.json を確認してください。")); }
}

const ABasouMissionRunner::FDef* ABasouMissionRunner::Find(FName Id) const
{
	return Defs.FindByPredicate([Id](const FDef& M) { return M.Id == Id; });
}

bool ABasouMissionRunner::IsAvailable(const FDef& M) const
{
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (!GI || M.Kind >= 3) { return false; }
	if (GI->IsMissionDone(M.Id) && !(M.Kind != 0 && M.Json.Bool(TEXT("repeat")))) { return false; }
	if (M.Json.Has(TEXT("rep")) && GI->GetReputation() < M.Json.Num(TEXT("rep"))) { return false; }
	for (const FBasouJson& R : M.Json.Arr(TEXT("requires"))) { if (!GI->IsMissionDone(FName(*R.AsStr()))) { return false; } }
	return true;
}

bool ABasouMissionRunner::InHours(const FBasouJson& M) const
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const TArray<FBasouJson> H = M.Arr(TEXT("hours"));
	if (H.Num() < 2 || !G || !G->GetSky()) { return true; }
	const double N = G->GetSky()->GetHour();
	const double A = H[0].AsNum();
	const double B = H[1].AsNum();
	return A <= B ? (N >= A && N < B) : (N >= A || N < B);
}

FVector ABasouMissionRunner::MarkerPos(const FBasouJson& M) const
{
	const UBasouData* D = UBasouData::Get(this);
	FVector P = FVector::ZeroVector;
	double H = 0.0;
	if (D && M.Has(TEXT("at")) && D->ResolvePlace(M.Get(TEXT("at")), P, H)) { return P; }
	if (D && D->ResolvePlace(M.Get(TEXT("poi")), P, H)) { return D->SnapToGround(P + FVector(FMath::Sin(H), FMath::Cos(H), 0.0) * 1000.0); }
	return P;
}

void ABasouMissionRunner::Refresh()
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouHUD* H = ABasouHUD::Get(this);
	ABasouInteractions* I = G ? G->GetInteractions() : nullptr;
	if (!H || !I) { return; }
	bDirty = false;
	for (const FName& O : Offers) { I->Remove(O); H->ClearMarker(O); }
	Offers.Reset();
	if (Active) { return; }
	for (const FDef& M : Defs)
	{
		if (!IsAvailable(M)) { continue; }
		const FVector P = MarkerPos(M.Json);
		const FName Hook(*(TEXT("give_") + M.Id.ToString()));
		const FString Title = M.Json.Str(TEXT("title"));
		FBasouMarker K;
		K.Id = Hook;
		K.Pos = P;
		K.Label = Title;
		K.Color = M.Kind == 0 ? FLinearColor(1.f, 0.42f, 0.03f) : M.Kind == 1 ? FLinearColor(0.3f, 0.8f, 0.25f) : FLinearColor(0.1f, 0.5f, 1.f);
		H->SetMarker(K);
		FBasouInteract N;
		N.Id = Hook;
		N.Where = [P]() { return P; };
		N.Radius = 350.f;
		N.Priority = M.Kind == 0 ? 4 : 2;
		N.bFromVehicle = true;
		N.Label = FString::Printf(TEXT("%s「%s」を始める"), M.Kind == 2 ? TEXT("タイム計測") : TEXT("任務"), *Title);
		N.Enabled = [this]() { return !Active && FailWait < 0.f && !bCut; };
		const FName Id = M.Id;
		N.Use = [this, G, Id]()
		{
			const FDef* X = Find(Id);
			if (!X) { return; }
			if (!InHours(X->Json))
			{
				const TArray<FBasouJson> Hs = X->Json.Arr(TEXT("hours"));
				const float From = Hs.Num() > 0 ? static_cast<float>(Hs[0].AsNum()) : 8.f;
				TArray<FBasouChoice> O;
				O.Add({ TEXT("その時間まで待つ"), TEXT("縁石に座って待つ"), 0, true });
				O.Add({ TEXT("やめておく"), TEXT(""), 0, true });
				if (ABasouHUD* Hd = ABasouHUD::Get(this)) { Hd->Choice(FString::Printf(TEXT("%.0f時から"), From), O, [this, G, Id, From](int32 Pick) { if (Pick == 0) { if (G->GetSky()) { G->GetSky()->SetTime(From + 0.05f); } StartMission(Id, 0, true); } }); }
				return;
			}
			StartMission(Id, 0, true);
		};
		I->Register(N);
		Offers.Add(Hook);
	}
}

FString ABasouMissionRunner::ActiveTitle() const { return Active ? Active->Def.Str(TEXT("title")) : FString(); }

void ABasouMissionRunner::CountStory(int32& OutDone, int32& OutTotal) const
{
	OutDone = OutTotal = 0;
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	for (const FDef& M : Defs) { if (M.Kind == 0) { ++OutTotal; if (GI && GI->IsMissionDone(M.Id)) { ++OutDone; } } }
}

bool ABasouMissionRunner::StartOpening()
{
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	for (const FDef& M : Defs) { if (GI && M.Kind == 0 && GI->IsMissionDone(M.Id)) { return false; } }
	return StartMission(TEXT("opening"), 0, true);
}

bool ABasouMissionRunner::StartMission(FName Id, int32 From, bool bIntro)
{
	const FDef* M = Find(Id);
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouHUD* H = ABasouHUD::Get(this);
	if (!M || !G || Active) { return false; }
	if (Event) { Event->Cleanup(); Event.Reset(); }
	EndCut();
	if (G->GetPolice()) { G->GetPolice()->Clear(); }
	if (From == 0)
	{
		if (H && M->Kind != 4) { H->MissionTitle(M->Json.Str(TEXT("title")), M->Kind == 0 ? FString::Printf(TEXT("任務 %d"), M->No) : FString(M->Kind == 1 ? TEXT("村の頼まれごと") : TEXT("タイム計測"))); }
		if (M->Json.Has(TEXT("hour")) && G->GetSky()) { G->GetSky()->SetTime(static_cast<float>(M->Json.Num(TEXT("hour")))); }
	}
	if (M->Json.Has(TEXT("weather")) && G->GetSky()) { G->GetSky()->SetWeatherByName(M->Json.Str(TEXT("weather"))); }
	ActiveId = Id;
	Active = MakeUnique<FBasouRun>(this, M->Json, false);
	Refresh();
	UE_LOG(LogBasou, Log, TEXT("任務開始: %s（手順%dから）"), *Id.ToString(), From);
	const TMap<FString, bool> Flags = From > 0 ? Saved.Flags : TMap<FString, bool>();
	Active->Start(From, Flags, bIntro);
	return true;
}

void ABasouMissionRunner::OnPassed()
{
	const FDef* M = Find(ActiveId);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouHUD* H = ABasouHUD::Get(this);
	const FBasouRunResult R = Active->Result;
	Active->Cleanup();
	Active.Reset();
	EndCut();
	bDirty = true;
	EventCool = FMath::Max(EventCool, 40.f);
	if (!M || !GI || !G) { return; }
	if (M->Kind == 4)
	{
		if (H) { H->Help(TEXT("橙の印に近づいて[[E]]。村の用事は、だいたいこれで始まる。"), 8.f); }
		return;
	}
	const FBasouJson& J = M->Json;
	const bool bFirst = !GI->IsMissionDone(ActiveId);
	const double Base = J.Num(TEXT("reward"));
	int64 Yen = bFirst ? static_cast<int64>(Base) : static_cast<int64>(FMath::RoundToInt(static_cast<float>(Base * J.Num(TEXT("repeatRate"), 0.6) / 10.0))) * 10;
	TArray<FString> Lines;
	const TArray<FBasouJson> Medals = J.Arr(TEXT("medals"));
	if (Medals.Num() >= 3)
	{
		static const TCHAR* Names[] = { TEXT("金"), TEXT("銀"), TEXT("銅") };
		static const double Rate[] = { 1.0, 0.5, 0.25 };
		int32 K = 3;
		for (int32 I = 2; I >= 0; --I) { if (R.RaceTime <= Medals[I].AsNum()) { K = I; } }
		int32 Was = 3;
		if (const float* Best = GI->State->BestTimes.Find(ActiveId)) { for (int32 I = 2; I >= 0; --I) { if (*Best <= Medals[I].AsNum()) { Was = I; } } }
		Yen = K < Was ? static_cast<int64>(Base * Rate[K]) : 0;
		Lines.Add(FString::Printf(TEXT("記録　%.2f秒　%s"), R.RaceTime, K < 3 ? Names[K] : TEXT("メダルなし")));
		float& Bt = GI->State->BestTimes.FindOrAdd(ActiveId, 9999.f);
		Bt = FMath::Min(Bt, R.RaceTime);
	}
	for (const FBasouJson& B : J.Arr(TEXT("bonus")))
	{
		const FString Kind = B.Str(TEXT("kind"));
		const bool bOk = Kind == TEXT("time") ? R.Seconds <= B.Num(TEXT("sec")) : Kind == TEXT("noHurt") ? !R.bHurt : Kind == TEXT("noWanted") ? R.MaxWanted == 0 : Kind == TEXT("stolen") ? R.Stolen >= B.Num(TEXT("yen")) : false;
		const int32 Bonus = static_cast<int32>(B.Num(TEXT("reward")));
		Lines.Add(B.Str(TEXT("text")) + (bOk ? FString::Printf(TEXT("　+%d円"), Bonus) : FString(TEXT("　×"))));
		if (bOk) { Yen += Bonus; }
	}
	GI->AddYen(Yen);
	GI->AddReputation(static_cast<float>(J.Num(TEXT("repGain")) * (bFirst ? 1.0 : 0.4)));
	if (bFirst)
	{
		for (const FBasouJson& I : J.Arr(TEXT("items"))) { GI->GrantItem(FName(*I.AsStr())); }
		if (J.Has(TEXT("flag"))) { GI->SetFlag(FName(*J.Str(TEXT("flag")))); }
	}
	GI->MarkMissionDone(ActiveId);
	G->PlayUi(TEXT("mission_pass"), 0.9f);
	if (H) { H->MissionPassed(J.Str(TEXT("title")), Yen, Lines); }
	G->SaveNow();
}

void ABasouMissionRunner::OnFailed()
{
	Saved = Active->Checkpoint;
	FailReason = Active->Reason;
	Active->Cleanup();
	Active.Reset();
	EndCut();
	const FDef* M = Find(ActiveId);
	if (M && M->Kind == 4) { bDirty = true; return; }   // 幕開けは失敗にしない
	FailWait = 3.2f;
	if (ABasouHUD* H = ABasouHUD::Get(this)) { H->MissionFailed(FailReason); }
	if (ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>()) { G->PlayUi(TEXT("mission_fail"), 0.9f); }
}

void ABasouMissionRunner::OfferRetry()
{
	ABasouHUD* H = ABasouHUD::Get(this);
	if (!H) { return; }
	TArray<FBasouChoice> O;
	O.Add({ TEXT("さっきの所からやり直す"), TEXT(""), 0, Saved.Step > 0 });
	O.Add({ TEXT("最初からやり直す"), TEXT(""), 0, true });
	O.Add({ TEXT("あきらめて帰る"), TEXT("受けた場所でまた始められる"), 0, true });
	const FName Id = ActiveId;
	H->Choice(TEXT("任務失敗 ― ") + FailReason, O, [this, Id](int32 Pick)
	{
		const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
		ABasouPlayer* U = G ? G->GetUme() : nullptr;
		if (!U || Pick < 0 || Pick > 1) { bDirty = true; return; }
		U->Heal(1000.f);
		U->AddStamina(100.f);
		if (Pick == 0)
		{
			if (Saved.bHasPos) { U->Relocate(Saved.Pos, Saved.Yaw); }
			StartMission(Id, Saved.Step, false);
			return;
		}
		if (const FDef* M = Find(Id)) { U->Relocate(MarkerPos(M->Json), 0.0); }
		StartMission(Id, 0, false);
	});
}

void ABasouMissionRunner::Abandon()
{
	if (!Active) { return; }
	EndCut();
	Active->Cleanup();
	Active.Reset();
	bDirty = true;
}

void ABasouMissionRunner::FailActive(const FString& Reason)
{
	if (Active) { Active->Fail(Reason); }
	if (Event) { Event->Cleanup(); Event.Reset(); EventCool = 60.f; }
}

void ABasouMissionRunner::NotifyDown(ABasouCharacter* Who)
{
	if (Active) { Active->NotifyDown(Who); }
	if (Event) { Event->NotifyDown(Who); }
}

void ABasouMissionRunner::NotifyDestroyed(ABasouVehicle* V)
{
	if (Active) { Active->NotifyDestroyed(V); }
	if (Event) { Event->NotifyDestroyed(V); }
}

void ABasouMissionRunner::NotifyCrash(ABasouVehicle* V, float DeltaV) { if (Active) { Active->NotifyCrash(V, DeltaV); } }

// ── 会話劇 ─────────────────────────────────────────────

void ABasouMissionRunner::PlayCut(const TArray<FBasouJson>& Lines, FBasouRun* Run, TFunction<void()> OnDone)
{
	EndCut();
	if (Lines.Num() == 0) { if (OnDone) { OnDone(); } return; }
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouPlayer* U = G ? G->GetUme() : nullptr;
	bCut = true;
	CutLines = Lines;
	CutRun = Run;
	CutDone = MoveTemp(OnDone);
	CutIndex = 0;
	LastOther.Reset();
	for (const FBasouJson& L : Lines) { const FString W = L.Str(TEXT("who")); if (!W.IsEmpty() && W != TEXT("ウメ")) { LastOther = W; break; } }
	if (U) { U->SetControl(false); }
	if (!CutCamera)
	{
		CutCamera = GetWorld()->SpawnActor<ACameraActor>();
		if (CutCamera) { CutCamera->GetCameraComponent()->SetConstraintAspectRatio(false); }
	}
	if (ABasouHUD* H = ABasouHUD::Get(this)) { H->Letterbox(true); }
	ShowLine();
}

void ABasouMissionRunner::ShowLine()
{
	const FBasouJson L = CutLines[CutIndex];
	const FString Who = L.Str(TEXT("who"));
	const FString T = L.Str(TEXT("text"));
	CutTime = static_cast<float>(L.Num(TEXT("sec"), FMath::Clamp(1.3 + T.Len() * 0.11, 1.8, 7.0)));
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	if (!G) { return; }
	G->Say(Who, T, CutTime);
	if (L.Has(TEXT("sfx"))) { G->PlayUi(FName(*L.Str(TEXT("sfx"))), 0.8f); }
	if (!Who.IsEmpty() && Who != TEXT("ウメ")) { LastOther = Who; }

	ABasouPlayer* U = G->GetUme();
	ABasouCharacter* A = CutRun ? Cast<ABasouCharacter>(CutRun->FindSpeaker(Who)) : nullptr;
	ABasouCharacter* B = Who == TEXT("ウメ") ? (CutRun ? Cast<ABasouCharacter>(CutRun->FindSpeaker(LastOther)) : nullptr) : U;
	APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0);
	bShotMove = false;
	const FBasouJson Shot = L.Get(TEXT("shot"));
	if (Shot.IsObject() && CutRun && PC && CutCamera && Shot.Has(TEXT("from")) && Shot.Has(TEXT("look")))
	{
		ShotFrom = CutRun->Pos(Shot.Get(TEXT("from")));
		ShotTo = Shot.Has(TEXT("to")) ? CutRun->Pos(Shot.Get(TEXT("to"))) : ShotFrom;
		ShotLook = CutRun->Pos(Shot.Get(TEXT("look")));
		ShotLen = FMath::Max(0.5f, CutTime);
		bShotMove = true;
		CutCamera->SetActorLocationAndRotation(ShotFrom, (ShotLook - ShotFrom).Rotation());
		CutCamera->GetCameraComponent()->SetFieldOfView(static_cast<float>(Shot.Num(TEXT("fov"), 42.0)) * 1.4f);   // データは縦の画角。UEは横
		PC->SetViewTargetWithBlend(CutCamera, 0.f);
		return;
	}
	if (!A || !U || !PC || !CutCamera || A->IsDown() || A->GetVehicle()) { return; }
	A->PlayClip(CutIndex % 2 ? TEXT("talk2") : TEXT("talk"), 0.25f, false, 1.f, true);
	const FVector Face = A->GetActorLocation() + FVector(0.0, 0.0, 58.0);
	FVector Dir = B && B != A ? (B->GetActorLocation() - A->GetActorLocation()).GetSafeNormal2D() : A->GetActorForwardVector();
	if (Dir.IsNearlyZero()) { Dir = A->GetActorForwardVector(); }
	if (B && B != A && !B->GetVehicle()) { A->FaceTo(B->GetActorLocation(), 1.f, 720.f); if (!B->IsDown()) { B->FaceTo(A->GetActorLocation(), 1.f, 720.f); } }
	// 相手の肩ごし、少し横から。3つに1つは引きの絵
	const bool bWide = CutIndex % 3 == 2;
	const FVector Side = FVector(-Dir.Y, Dir.X, 0.0) * (CutIndex % 2 ? 1.0 : -1.0);
	const FVector Look = bWide && B ? (Face + B->GetActorLocation()) * 0.5 : Face;
	FVector Cam = bWide ? Look + Side * 330.0 + FVector(0.0, 0.0, 45.0) : Face + Dir * 165.0 + Side * 62.0 + FVector(0.0, 0.0, 6.0);
	FHitResult Hit;
	FCollisionQueryParams Params(FName(TEXT("BasouCut")), false);
	if (GetWorld()->LineTraceSingleByObjectType(Hit, Look, Cam, FCollisionObjectQueryParams(ECC_WorldStatic), Params)) { Cam = Hit.ImpactPoint + (Look - Cam).GetSafeNormal() * 25.0; }
	CutCamera->SetActorLocationAndRotation(Cam, (Look - Cam).Rotation());
	CutCamera->GetCameraComponent()->SetFieldOfView(bWide ? 52.f : 38.f);
	PC->SetViewTargetWithBlend(CutCamera, 0.f);
}

void ABasouMissionRunner::SkipCut() { if (bCut) { CutTime = 0.f; } }

void ABasouMissionRunner::TickCut(float Dt)
{
	CutTime -= Dt;
	if (bShotMove && CutCamera)
	{
		const FVector P = FMath::Lerp(ShotFrom, ShotTo, static_cast<double>(FMath::SmoothStep(0.f, 1.f, 1.f - CutTime / ShotLen)));
		CutCamera->SetActorLocationAndRotation(P, (ShotLook - P).Rotation());
	}
	if (CutTime > 0.f) { return; }
	if (++CutIndex < CutLines.Num()) { ShowLine(); return; }
	const TFunction<void()> Fn = CutDone;
	EndCut();
	if (Fn) { Fn(); }
}

void ABasouMissionRunner::EndCut()
{
	if (!bCut) { return; }
	bCut = false;
	bShotMove = false;
	CutDone = nullptr;
	CutRun = nullptr;
	CutLines.Reset();
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouPlayer* U = G ? G->GetUme() : nullptr;
	APlayerController* PC = UGameplayStatics::GetPlayerController(this, 0);
	if (PC && U) { PC->SetViewTargetWithBlend(U, 0.35f); }
	if (U && !U->IsRespawning()) { U->SetControl(true); }
	if (ABasouHUD* H = ABasouHUD::Get(this)) { H->Letterbox(false); }
}

// ── 街の出来事 ─────────────────────────────────────────

void ABasouMissionRunner::StartEvent(const FDef& M)
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	FVector P;
	if (!U || !D || !D->FindSpawnNear(U->BodyLocation(), 1600.0, 3400.0, Rng, P)) { return; }
	LastEvent = M.Id;
	Event = MakeUnique<FBasouRun>(this, M.Json, true);
	Event->Here = P;
	if (ABasouHUD* H = ABasouHUD::Get(this)) { H->Toast(M.Json.Str(TEXT("title"))); }
	Event->Start(0, TMap<FString, bool>(), true);
}

void ABasouMissionRunner::TickEvents(float Dt)
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const UBasouData* D = UBasouData::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !GI || !D) { return; }
	if (Event)
	{
		Event->Update(Dt);
		const FBasouJson J = Event->Def;
		if (Event->State == FBasouRun::EState::Passed)
		{
			const int64 Yen = static_cast<int64>(J.Num(TEXT("reward")));
			Event->Cleanup();
			Event.Reset();
			GI->AddYen(Yen);
			GI->AddReputation(static_cast<float>(J.Num(TEXT("repGain"))));
			G->Toast(J.Str(TEXT("title")) + (Yen > 0 ? FString::Printf(TEXT("　+%lld円"), Yen) : FString(TEXT("　解決"))));
			EventCool = 90.f;
		}
		else if (Event->State == FBasouRun::EState::Failed || Event->Age > J.Num(TEXT("maxSec"), 150.0) || FVector::Dist2D(U->BodyLocation(), Event->Here) > J.Num(TEXT("leash"), 260.0) * 100.0)
		{
			Event->Cleanup();
			Event.Reset();
			EventCool = 50.f;
		}
		return;
	}
	const ABasouActivities* Act = GetActivities();
	if (Active || FailWait >= 0.f || (Act && Act->IsPlaying()) || (G->GetPolice() && G->GetPolice()->GetLevel() > 0)) { return; }
	EventCool -= Dt;
	if (EventCool > 0.f) { return; }
	EventCool = Rng.FRandRange(55.f, 135.f);
	TArray<const FDef*> Can;
	for (const FDef& M : Defs)
	{
		if (M.Kind != 3 || M.Id == LastEvent || !InHours(M.Json)) { continue; }
		if (M.Json.Bool(TEXT("onFoot")) && U->GetVehicle()) { continue; }
		if (GI->GetYen() < static_cast<int64>(M.Json.Num(TEXT("minYen")))) { continue; }
		const TArray<FBasouJson> Nr = M.Json.Arr(TEXT("near"));
		bool bNear = Nr.Num() == 0;
		for (const FBasouJson& N : Nr) { if (const FBasouPoi* P = D->FindPoi(FName(*N.AsStr()))) { bNear |= FVector::Dist2D(P->Pos, U->BodyLocation()) < 9000.0; } }
		if (bNear) { Can.Add(&M); }
	}
	if (Can.Num() > 0) { StartEvent(*Can[Rng.RandRange(0, Can.Num() - 1)]); }
}

void ABasouMissionRunner::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	if (bDirty) { Refresh(); }
	if (bCut) { TickCut(DeltaSeconds); }
	if (Active)
	{
		const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
		const ABasouPlayer* U = G ? G->GetUme() : nullptr;
		if (U && U->IsDown()) { Active->Result.bHurt = true; }
		Active->Update(DeltaSeconds);
		if (Active->State == FBasouRun::EState::Passed) { OnPassed(); }
		else if (Active->State == FBasouRun::EState::Failed) { OnFailed(); }
	}
	else if (FailWait >= 0.f)
	{
		const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
		const ABasouPlayer* U = G ? G->GetUme() : nullptr;
		if (U && !U->IsRespawning() && !U->IsDown()) { FailWait -= DeltaSeconds; if (FailWait < 0.f) { OfferRetry(); } }
	}
	TickEvents(DeltaSeconds);
}
