#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouPopulation.generated.h"

class ABasouNpc;
class ABasouVehicle;
struct FBasouCrime;

/** 村の人口と交通量の管理。ウメの近くだけに人と車を出し、遠くなったら片付ける */
UCLASS()
class BASOU_API ABasouPopulation : public AActor
{
	GENERATED_BODY()
public:
	ABasouPopulation();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	void OnCrime(const FBasouCrime& Crime);
	/** 大きな音など。Severity 1 は振り向く程度 */
	void Alarm(const FVector& At, double Radius, int32 Severity);
	/** 名前のある村人。いなければその場に出す */
	ABasouNpc* FindOrSpawnVillager(FName VillagerId, const FVector& At, double Yaw);
	ABasouNpc* GetKiyo() const { return Kiyo; }
	/** 相棒キヨを呼ぶ／帰す */
	void ToggleKiyo();

private:
	void UpdateVillagers();
	void UpdateAmbient();
	void UpdateTraffic();
	void UpdateParking();
	void UpdateAnimals();
	double Curve(const TCHAR* Group, const TCHAR* Key, float Hour, double Default) const;

	struct FParkingSpot { FVector Pos; double Yaw = 0.0; TArray<FName> Types; TWeakObjectPtr<ABasouVehicle> Vehicle; bool bTaken = false; };
	TArray<FParkingSpot> Parking;
	UPROPERTY() TMap<FName, TObjectPtr<ABasouNpc>> Villagers;
	UPROPERTY() TArray<TObjectPtr<ABasouNpc>> Ambient;
	UPROPERTY() TArray<TObjectPtr<ABasouVehicle>> Traffic;
	UPROPERTY() TArray<TObjectPtr<ABasouNpc>> Animals;
	UPROPERTY() TObjectPtr<ABasouNpc> Kiyo;
	float SlowTime = 0.f;
	int32 Phase = 0;
	FRandomStream Rng;
};
