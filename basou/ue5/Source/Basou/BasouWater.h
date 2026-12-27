#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouWater.generated.h"

class ABasouFx;
class ABasouGameMode;
class ABasouInstanceGroup;
class UAudioComponent;
class UBasouData;
class UMaterialParameterCollection;
class UPrimitiveComponent;

/** 水の係。水の時計を進めて材質へ伝え、船・ブイ・落ちた小物を浮かべ、滝・瀬・磯のしぶきと音を出す。
 *  水面の高さや流れの答えは UBasouData（計算は BasouWaves.h）が持つ */
UCLASS()
class BASOU_API ABasouWater : public AActor
{
	GENERATED_BODY()
public:
	ABasouWater();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	/** はね飛ばした小物を、水に落ちたら浮く（石や金物なら沈む）ようにする */
	void AddFloating(UPrimitiveComponent* Body, FName ModelId);

private:
	/** 音の元（ひとつの川の流れ、滝など） */
	struct FSource { FVector Pos; double Weight; };
	static constexpr int32 SoundNum = 4;
	/** 滝と段差。しぶきと霧を出す */
	struct FPlunge { FVector Pos; FVector Dir; double Width; double Height; double SprayDue = 0.0; double MistDue = 0.0; };
	/** 瀬。流れの速い白い所 */
	struct FRapid { FVector Pos; FVector Flow; };
	/** 磯。波が当たると砕ける */
	struct FReef { double X; double Z; double T; double Strength; double Radius; double Turn = 0.0; };
	struct FDebris { TWeakObjectPtr<UPrimitiveComponent> Body; bool bSinks = false; float SplashWait = 0.f; };

	void CollectSources(const UBasouData& D);
	void PushParameters(const UBasouData& D);
	void TickDebris(const UBasouData& D, float DeltaSeconds);
	void TickSounds(const UBasouData& D, float DeltaSeconds);
	void TickSpray(const UBasouData& D, float DeltaSeconds);
	bool IsIndoors(const UBasouData& D) const;
	ABasouGameMode* Mode() const;

	UPROPERTY() TObjectPtr<UMaterialParameterCollection> Params;
	UPROPERTY() TArray<TObjectPtr<UAudioComponent>> Audio;
	UPROPERTY() TArray<TObjectPtr<ABasouInstanceGroup>> Boats;

	/** 水の時計（秒）。ゲームを止めると止まる */
	double Clock = 0.0;
	bool bHasParams = false;
	bool bHasPrevious = false;
	FVector Eye = FVector::ZeroVector;

	TArray<FSource> Sources[SoundNum];
	float Volume[SoundNum] = { 0.f, 0.f, 0.f, 0.f };
	float WantVolume[SoundNum] = { 0.f, 0.f, 0.f, 0.f };
	FVector SoundAt[SoundNum];
	float SoundWait = 0.f;

	TArray<FPlunge> Plunges;
	TArray<FRapid> Rapids;
	TArray<int32> NearRapids;
	FVector RapidsAt = FVector(1.0e9);
	TArray<FReef> Reefs;
	TArray<FDebris> Debris;
	FRandomStream Rng;
};
