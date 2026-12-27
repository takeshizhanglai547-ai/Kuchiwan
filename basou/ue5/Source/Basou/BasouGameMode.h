#pragma once

#include "CoreMinimal.h"
#include "GameFramework/GameModeBase.h"
#include "BasouTypes.h"
#include "BasouGameMode.generated.h"

class ABasouActivities;
class ABasouCharacter;
class ABasouFx;
class ABasouInstanceGroup;
class ABasouInteractions;
class ABasouMissionRunner;
class ABasouNpc;
class ABasouPlayer;
class ABasouPolice;
class ABasouPopulation;
class ABasouSky;
class ABasouTarget;
class ABasouVehicle;
class ABasouWater;

/** 犯罪の記録（目撃者が通報して初めて手配になる） */
struct FBasouCrime
{
	FName Type;
	FVector Pos = FVector::ZeroVector;
	int32 Severity = 1;
	double Time = 0.0;
};

/** 全体の世話役。登場物の台帳、当たりの処理、爆発、音、各担当（空・住民・警察・任務）の起動 */
UCLASS()
class BASOU_API ABasouGameMode : public AGameModeBase
{
	GENERATED_BODY()
public:
	ABasouGameMode();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void RestartPlayer(AController* NewPlayer) override;

	// ── 台帳 ──
	const TArray<TObjectPtr<ABasouCharacter>>& GetCharacters() const { return Characters; }
	const TArray<TObjectPtr<ABasouVehicle>>& GetVehicles() const { return Vehicles; }
	void RegisterCharacter(ABasouCharacter* C) { Characters.AddUnique(C); }
	/** 誰も乗っていない Type の車を片づける（自分の車を出し直すとき用） */
	void RemoveParked(FName Type);
	void RegisterVehicle(ABasouVehicle* V) { Vehicles.AddUnique(V); }
	ABasouPlayer* GetUme() const;
	ABasouFx* GetFx() const { return Fx; }
	ABasouSky* GetSky() const { return Sky; }
	ABasouWater* GetWater() const { return Water; }
	ABasouPopulation* GetPopulation() const { return Population; }
	ABasouPolice* GetPolice() const { return Police; }
	ABasouMissionRunner* GetMissions() const { return Missions; }
	ABasouInteractions* GetInteractions() const { return Interactions; }
	ABasouActivities* GetActivities() const { return Activities; }
	void RegisterTarget(ABasouTarget* T) { Targets.AddUnique(T); }
	ABasouVehicle* NearestVehicle(const FVector& P, double MaxDist, bool bIncludeOccupied) const;
	bool IsNight() const;

	// ── 生成 ──
	ABasouVehicle* SpawnVehicle(FName Type, const FVector& GroundPos, double Yaw);
	ABasouNpc* SpawnNpc(FName Archetype, const FVector& GroundPos, double Yaw, const FString& Name);

	// ── できごと ──
	void ApplyHit(AActor* Target, const FBasouHit& Hit);
	void Explode(const FVector& At, float RadiusCm, float Damage, float Force, AActor* From);
	void ReportCrime(FName Type, const FVector& At, int32 Severity);
	void PlaySfx(FName Id, const FVector& At, float Volume = 1.f, float Pitch = 1.f);
	void PlayUi(FName Id, float Volume = 1.f);
	void Shake(float Amount);
	void OnVehicleCrash(ABasouVehicle* V, float DeltaV);
	void OnVehicleDestroyed(ABasouVehicle* V);
	void OnCharacterDown(ABasouCharacter* Who, const FBasouHit& Hit);
	void OnPropBroken(FName ModelId, FName Kind, const FVector& At);
	void OnChime();

	/** 気絶(診療所) / 逮捕(駐在所) から再開 */
	void PlayerKnockedOut();
	void PlayerArrested();

	/** 画面下の字幕。Text の [[語]] は赤橙で表示 */
	void Say(const FString& Who, const FString& Text, float Seconds = 0.f);
	void Toast(const FString& Text);
	/** いまの状態を書き込む */
	void SaveNow();

private:
	void EnsureGround();
	void Respawn(FName Poi, float Fee, const FString& Big, const FString& Line);

	UPROPERTY() TArray<TObjectPtr<ABasouCharacter>> Characters;
	UPROPERTY() TArray<TObjectPtr<ABasouVehicle>> Vehicles;
	UPROPERTY() TArray<TObjectPtr<ABasouInstanceGroup>> Breakables;
	UPROPERTY() TObjectPtr<ABasouFx> Fx;
	UPROPERTY() TObjectPtr<ABasouSky> Sky;
	UPROPERTY() TObjectPtr<ABasouWater> Water;
	UPROPERTY() TObjectPtr<ABasouPopulation> Population;
	UPROPERTY() TObjectPtr<ABasouPolice> Police;
	UPROPERTY() TObjectPtr<ABasouMissionRunner> Missions;
	UPROPERTY() TObjectPtr<ABasouInteractions> Interactions;
	UPROPERTY() TObjectPtr<ABasouActivities> Activities;
	UPROPERTY() TArray<TObjectPtr<ABasouTarget>> Targets;

	FName RespawnPoi;
	FString RespawnBig;
	FString RespawnLine;
	float RespawnFee = 0.f;
	float RespawnTime = -1.f;
	int32 ExplosionDepth = 0;
	float CleanTime = 0.f;
};
