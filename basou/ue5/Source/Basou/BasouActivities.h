#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouJson.h"
#include "BasouActivities.generated.h"

class ABasouPickup;

/** 遊びの結果 */
struct FBasouMiniResult
{
	bool bWin = false;
	int32 Score = 0;
	FString Reason;
};

/** HUDに渡す、いま遊んでいる遊びの見た目 */
struct FBasouMiniView
{
	struct FNote { int32 Dir = 0; float X = 0.f; bool bHit = false; };   // Dir 0=← 1=↓ 2=↑ 3=→、X: 0=判定位置
	struct FLane { FString Name; float Pos = 0.f; FLinearColor Color = FLinearColor::White; bool bMine = false; };
	bool bOn = false;
	FString Title;
	FString Info;
	FString Help;
	float TimeLeft = -1.f;
	TArray<FNote> Notes;
	TArray<FLane> Lanes;
	/** 左右に振れる針 0..1（負なら無し）と当たりの範囲 */
	float Needle = -1.f;
	float ZoneA = 0.f;
	float ZoneB = 0.f;
	/** 力やスタミナのゲージ 0..1（負なら無し） */
	float Gauge = -1.f;
	FString GaugeLabel;
};

enum class EBasouMiniKey : uint8 { Left, Down, Up, Right, Ok, Cancel };

/** 店・寝床・電話・地蔵・秘密の場所・自販機・大ジャンプと、5つの遊び（体操・競馬・ゲートボール・釣り・大根抜き） */
UCLASS()
class BASOU_API ABasouActivities : public AActor
{
	GENERATED_BODY()
public:
	ABasouActivities();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	/** Name: taiso / horserace / gateball / fishing / daikon */
	bool PlayMini(FName Name, const FBasouJson& Opts, TFunction<void(const FBasouMiniResult&)> OnDone);
	void StopMini();
	bool IsPlaying() const { return View.bOn; }
	const FBasouMiniView& GetView() const { return View; }
	void MiniKey(EBasouMiniKey Key, bool bDown);

	void OpenShop(FName Shop);
	void SleepMenu();
	void BusMenu(FName From);

private:
	void RegisterPlaces();
	void ShopSell(FName Shop);
	void DoService(FName Shop, FName Service, int32 Cost);
	void Finish(bool bWin, const FString& Reason);
	void TickRhythm(float Dt);
	void TickRace(float Dt);
	void TickSwing(float Dt);
	void TickFish(float Dt);
	void TickPull(float Dt);
	void TickStunts(float Dt);
	void NextSwing();

	FBasouMiniView View;
	FName Mini;
	FBasouJson MiniOpts;
	TFunction<void(const FBasouMiniResult&)> MiniDone;
	float MiniTime = 0.f;
	int32 Score = 0;
	int32 Need = 0;
	int32 Combo = 0;
	int32 Turn = 0;
	int32 Turns = 0;
	int32 RivalScore = 0;
	float StageTime = 0.f;
	int32 Stage = 0;
	float Power = 0.f;
	bool bHeld = false;
	float EndWait = -1.f;
	bool bEndWin = false;
	FString EndReason;
	struct FNote { int32 Dir; float Time; bool bDone; };
	TArray<FNote> Notes;
	TArray<FString> Moves;
	struct FHorse { FString Name; float Ability; float Style; float Pos; float Burst; float Finish; FLinearColor Color; };
	TArray<FHorse> Horses;
	int32 MyHorse = INDEX_NONE;
	bool bRide = false;
	FString FishId;
	float FishPull = 0.f;

	int32 JizoTotal = 0;
	bool bInAir = false;
	FVector JumpFrom = FVector::ZeroVector;
	float AirTime = 0.f;
	FRandomStream Rng;
};
