#pragma once

#include "CoreMinimal.h"
#include "BasouJson.h"
#include "BasouTypes.h"

class AActor;
class ABasouGameMode;
class ABasouHUD;
class ABasouMissionRunner;
class ABasouNpc;
class ABasouPlayer;
class ABasouVehicle;
class UBasouData;
class UBasouGameInstance;

/** 任務の登場物1つ */
struct FBasouEnt
{
	enum class EKind : uint8 { Npc, Vehicle, Prop };
	int32 Id = 0;
	FName Tag;
	FString Name;
	EKind Kind = EKind::Npc;
	TWeakObjectPtr<AActor> Actor;
	TWeakObjectPtr<ABasouNpc> Driver;
	FBasouJson Spec;
	bool bHadDriver = false;
	bool bBeaten = false;
	bool bThrough = false;
	bool bBorrowed = false;
	float GoneTime = 0.f;
	FVector SpawnPos = FVector::ZeroVector;
	double SpawnYaw = 0.0;
	ABasouNpc* Npc() const;
	ABasouVehicle* Vehicle() const;
	FVector Pos() const;
	bool IsAlive() const { return Actor.IsValid(); }
};

/** 任務の終わりに集計する記録 */
struct FBasouRunResult
{
	float Seconds = 0.f;
	float RaceTime = 0.f;
	int64 Stolen = 0;
	bool bHurt = false;
	int32 MaxWanted = 0;
};

/** やり直しの地点 */
struct FBasouCheckpoint
{
	int32 Step = 0;
	bool bHasPos = false;
	FVector Pos = FVector::ZeroVector;
	double Yaw = 0.0;
	TMap<FString, bool> Flags;
};

/** 任務・出来事を1本進める。data/missions.json の steps を上から順に実行する（ウェブ版 runner.js / steps.js と同じ文法） */
class FBasouRun
{
public:
	enum class EState : uint8 { Running, Passed, Failed };

	FBasouRun(ABasouMissionRunner* InOwner, const FBasouJson& InDef, bool bInQuiet);
	~FBasouRun();

	void Start(int32 From, const TMap<FString, bool>& InFlags, bool bIntro);
	void Update(float Dt);
	void Fail(const FString& InReason);
	void Cleanup();
	void NotifyDown(AActor* Who);
	void NotifyDestroyed(AActor* V);
	void NotifyCrash(ABasouVehicle* V, float DeltaV);
	bool HasFlag(const FString& F) const { const bool* B = Flags.Find(F); return B && *B; }
	/** 話し手の名前から人物を探す */
	AActor* FindSpeaker(const FString& Who) const;

	EState State = EState::Running;
	FString Reason;
	FBasouJson Def;
	FBasouRunResult Result;
	FBasouCheckpoint Checkpoint;
	/** 街の出来事の中心（"@here"） */
	FVector Here = FVector::ZeroVector;
	float Age = 0.f;
	bool bQuiet = false;

private:
	struct FPoint
	{
		FBasouJson T;
		FVector Q = FVector::ZeroVector;
		int32 EntId = -1;
		FName Id;
		bool bDone = false;
		TWeakObjectPtr<AActor> Prop;
	};
	/** 手順ごとに作り直す一時状態 */
	struct FStep
	{
		float T = 0.f;
		bool bEnd = false;
		bool bOn = false;
		bool bGetIn = false;
		bool bFound = false;
		bool bAvoided = false;
		bool bOk = false;
		FVector Q = FVector::ZeroVector;
		FVector Exit = FVector::ZeroVector;
		FVector Goal = FVector::ZeroVector;
		bool bHasQ = false;
		bool bHasExit = false;
		TArray<FPoint> Points;
		TArray<FVector> Gates;
		TMap<int32, int32> Rivals;
		int32 N = 0;
		int32 Total = 0;
		int32 Need = 0;
		int32 K = 0;
		int32 Lap = 0;
		int32 Laps = 1;
		int32 Through = 0;
		int32 Pick = -1;
		int64 Value = 0;
		float Near = 0.f;
		float Far = 0.f;
		float Detect = 0.f;
		float Cool = 0.f;
		float Go = 0.f;
		float Race = 0.f;
		int32 MiniState = 0;   // 0=進行中 1=勝ち 2=負け
		FString MiniReason;
		FString Msg;
		TSet<int32> Waves;
	};

	// 進行
	bool Cond(const FBasouJson& S) const;
	void Go(int32 Index);
	void Next();
	void ExitStep();
	void Pass();
	bool Instant(const FBasouJson& S, const FString& Type);
	void Enter(const FBasouJson& S, const FString& Type);
	bool Tick(const FBasouJson& S, const FString& Type, float Dt);
	bool CheckFails();
	void TickDetect(const FBasouJson& S, float Dt);
	bool TickDefeat(const FBasouJson& S);
	void EnterDefeat(const FBasouJson& S, bool bAggro);
	void StartMini(const FBasouJson& S, FName Name);

	// 場所と登場物
	FVector Pos(const FBasouJson& Spec, double* OutHeading = nullptr) const;
	void SpawnAll(const FBasouJson& List);
	void SpawnSpec(const FBasouJson& D);
	void SpawnOne(const FBasouJson& D, const FVector& P, double Heading, int32 Index);
	void Drive(FBasouEnt& E, const FBasouJson& D);
	void Behave(FBasouEnt& E, const FString& What, const FBasouJson& Opts);
	void Release(FBasouEnt& E);
	void Despawn(FName Tag);
	void TickEnts(float Dt);
	void EnsureCast(const TArray<FBasouJson>& Lines);
	void PlaceUme(const FBasouJson& Spec);
	FBasouEnt* Ent(const FString& Tag, int32 Index = 0);
	FBasouEnt* EntById(int32 Id);
	TArray<FBasouEnt*> All(const FString& Tag);
	static TArray<FString> Tags(const FBasouJson& V);
	static TArray<FBasouJson> List(const FBasouJson& V);
	static bool Beaten(FBasouEnt& E);

	// 複数地点
	void PointSet(const FBasouJson& S, const TArray<FBasouJson>& Pts, const FString& Type);
	void UsePoint(int32 Index, FString Type);
	void MarkPoints();
	FVector PointPos(const FPoint& P);
	int32 PointsDone() const;

	// 表示
	void Objective(const FString& T);
	void Count(const FString& T);
	void Mark(const FString& Id, const FVector& P, const FLinearColor& C, const FString& Label);
	void Unmark(const FString& Id);
	void Guide(const FVector& P);
	void NoGuide();
	void SayLines(const FBasouJson& Lines);
	void TickSay(float Dt);
	void Bar(const TCHAR* Id, const FString& Label, float Ratio);

	bool NeedVehicle(const FBasouJson& S);
	bool Near(const FVector& Q, double Cm) const;
	FVector Me() const;
	ABasouPlayer* Ume() const;
	ABasouHUD* Hud() const;

	ABasouMissionRunner* Owner = nullptr;
	ABasouGameMode* G = nullptr;
	UBasouData* D = nullptr;
	UBasouGameInstance* GI = nullptr;

	TArray<FBasouJson> Steps;
	int32 Index = -1;
	FStep St;
	bool bInStep = false;
	bool bIntro = false;
	bool bOutro = false;
	bool bReplaying = false;
	TSet<FString> SpentTags;
	TMap<FString, bool> Flags;
	TArray<TUniquePtr<FBasouEnt>> Ents;
	int32 NextId = 1;
	TSet<FName> Marks;
	TSet<FName> Hooks;
	TArray<FBasouJson> SayQueue;
	float SayWait = 0.f;
	FString Text;
	FString Sub;
	FString Jump;
	bool bTimer = false;
	float TimerLeft = 0.f;
	FString TimerReason;
	float ShowTimer = -1.f;
	bool bTimerShown = false;
	int32 Cargo = -1;
	float CargoCool = 0.f;
	float GuideTime = 0.f;
	FVector GuideAt = FVector(1.0e9);
	/** 途中で消えた後にラムダが触らないための印 */
	TSharedRef<bool> Alive = MakeShared<bool>(true);
};
