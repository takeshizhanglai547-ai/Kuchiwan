#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouJson.h"
#include "BasouMissionRun.h"
#include "BasouMissionRunner.generated.h"

class ABasouActivities;
class ABasouCharacter;
class ABasouVehicle;
class ACameraActor;

/** 任務・頼まれごと・街の出来事・会話劇をまとめて動かす */
UCLASS()
class BASOU_API ABasouMissionRunner : public AActor
{
	GENERATED_BODY()
public:
	ABasouMissionRunner();
	virtual ~ABasouMissionRunner() override;
	virtual void BeginPlay() override;
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason) override;
	virtual void Tick(float DeltaSeconds) override;

	bool IsRunning() const { return Active.IsValid(); }
	FString ActiveTitle() const;
	bool StartMission(FName Id, int32 From, bool bIntro);
	/** 幕開け（はじめて遊ぶときの会話と手ほどき）。無ければ何もせず false */
	bool StartOpening();
	void Abandon();
	void FailActive(const FString& Reason);

	void NotifyDown(ABasouCharacter* Who);
	void NotifyDestroyed(ABasouVehicle* V);
	void NotifyCrash(ABasouVehicle* V, float DeltaV);

	// ── 会話劇 ──
	void PlayCut(const TArray<FBasouJson>& Lines, FBasouRun* Run, TFunction<void()> OnDone);
	void EndCut();
	void SkipCut();
	bool IsCutscene() const { return bCut; }

	ABasouActivities* GetActivities() const;
	/** 進み具合（メニュー用） */
	void CountStory(int32& OutDone, int32& OutTotal) const;

private:
	struct FDef { FName Id; FBasouJson Json; int32 Kind = 0; int32 No = 0; };   // Kind 0=物語 1=頼まれごと 2=計測 3=出来事 4=幕開け
	void LoadDefs();
	const FDef* Find(FName Id) const;
	bool IsAvailable(const FDef& M) const;
	bool InHours(const FBasouJson& M) const;
	FVector MarkerPos(const FBasouJson& M) const;
	void Refresh();
	void OnPassed();
	void OnFailed();
	void OfferRetry();
	void TickCut(float Dt);
	void ShowLine();
	void TickEvents(float Dt);
	void StartEvent(const FDef& M);

	TArray<FDef> Defs;
	TUniquePtr<FBasouRun> Active;
	FName ActiveId;
	TUniquePtr<FBasouRun> Event;
	FName LastEvent;
	float EventCool = 45.f;
	TArray<FName> Offers;
	bool bDirty = true;
	float FailWait = -1.f;
	FBasouCheckpoint Saved;
	FString FailReason;

	bool bCut = false;
	TArray<FBasouJson> CutLines;
	FBasouRun* CutRun = nullptr;
	TFunction<void()> CutDone;
	int32 CutIndex = 0;
	float CutTime = 0.f;
	FString LastOther;
	/** データで決められたカメラ（from → to へゆっくり動く） */
	bool bShotMove = false;
	FVector ShotFrom = FVector::ZeroVector;
	FVector ShotTo = FVector::ZeroVector;
	FVector ShotLook = FVector::ZeroVector;
	float ShotLen = 1.f;
	UPROPERTY() TObjectPtr<ACameraActor> CutCamera;
	FRandomStream Rng;
};
