#pragma once

#include "CoreMinimal.h"
#include "BasouCharacter.h"
#include "BasouJson.h"
#include "BasouNpc.generated.h"

struct FBasouCrime;

/** 村人・警官・任務の相手。やることは EBasouNpcMode で切り替える */
UCLASS()
class BASOU_API ABasouNpc : public ABasouCharacter
{
	GENERATED_BODY()
public:
	ABasouNpc();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void ReceiveHit(const FBasouHit& Hit) override;
	virtual void OnDowned(const FBasouHit& Hit) override;
	virtual void GetUp() override;

	/** npcs.json の villagers の1人として設定（性格・一日の予定・台詞） */
	void SetupVillager(const FBasouJson& InDef);
	void SetMode(EBasouNpcMode InMode);
	EBasouNpcMode GetMode() const { return NpcMode; }
	void SetTarget(AActor* T) { Target = T; }
	AActor* GetTarget() const { return Target; }
	void GoTo(const FVector& P, bool bRun);
	bool HasArrived() const { return bArrived; }
	void SetHome(const FVector& P) { Home = P; }
	/** ふきだしでしゃべる（HUDが頭の上に出す） */
	void Speak(const FString& Text, float Seconds = 0.f);
	void SpeakFrom(const TCHAR* Key);
	const FString& GetSpeech() const { return Speech; }
	bool IsSpeaking() const { return SpeechTime > 0.f; }
	/** 事件を見た。性格によって 通報・逃げる・立ち向かう が変わる */
	void Witness(const FBasouCrime& Crime, double Dist);
	/** 話しかけられた */
	void Talk(ABasouCharacter* With);
	/** 電話中を驚かせて通報をやめさせる */
	bool CancelCall();
	bool IsPolice() const { return Archetype == TEXT("police") || Archetype == TEXT("riot"); }

	/** 任務や台帳で使う印 */
	FName Faction = TEXT("villager");
	bool bPersistent = false;
	bool bMissionActor = false;
	/** 気絶したら起きてこない（任務の敵） */
	bool bStayDown = false;
	bool bBeaten = false;
	FName LoopAnim = NAME_None;
	FName FightWeapon = NAME_None;
	float Power = 1.f;
	/** 逃げる速さ cm/s */
	float RunSpeed = 480.f;
	FBasouJson Villager;
	FName VillagerId;

private:
	void TickRoutine(float DeltaSeconds);
	void TickWander(float DeltaSeconds);
	void TickFlee(float DeltaSeconds);
	void TickFight(float DeltaSeconds);
	void TickFollow(float DeltaSeconds);
	void TickCall(float DeltaSeconds);
	/** 目的地へ歩く。着いたら true */
	bool MoveTo(const FVector& P, float Speed, double StopDist, float DeltaSeconds);
	void Stand(FName Clip);
	void NewPathTo(const FVector& P);

	UPROPERTY() TObjectPtr<AActor> Target;
	EBasouNpcMode NpcMode = EBasouNpcMode::Idle;
	EBasouNpcMode ResumeMode = EBasouNpcMode::Wander;
	FVector Home = FVector::ZeroVector;
	FVector Goal = FVector::ZeroVector;
	FVector Threat = FVector::ZeroVector;
	bool bArrived = true;
	bool bRunGoal = false;
	TArray<FVector> PathPoints;
	int32 PathIndex = 0;
	FVector PathGoal = FVector::ZeroVector;
	float ModeTime = 0.f;
	float HopPhase = 0.f;
	float ThinkTime = 0.f;
	float AvoidTime = 0.f;
	float AvoidYaw = 0.f;
	float StuckTime = 0.f;
	float AttackCool = 0.f;
	float SwingTime = -1.f;
	float CallNeed = 4.f;
	int32 CallSeverity = 1;
	FVector CallPos = FVector::ZeroVector;
	FString Speech;
	float SpeechTime = 0.f;
	float TalkCool = 0.f;
	FName StandClip = NAME_None;
	int32 RoutineIndex = INDEX_NONE;
	FName RoutineAct;
	float Brave = 0.3f;
	float Phone = 0.5f;
	float Nosy = 0.3f;
	bool bStrong = false;
	FRandomStream Rng;
};
