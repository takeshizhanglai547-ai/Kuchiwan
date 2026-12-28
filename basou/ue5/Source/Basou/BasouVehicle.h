#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Pawn.h"
#include "BasouData.h"
#include "BasouHorse.h"
#include "BasouTypes.h"
#include "Engine/HitResult.h"
#include "BasouVehicle.generated.h"

class UBoxComponent;
class UStaticMeshComponent;
class USpotLightComponent;
class UPointLightComponent;
class UAudioComponent;
class UMaterialInstanceDynamic;
class ABasouCharacter;
class ABasouGameMode;

UENUM()
enum class EBasouDrive : uint8
{
	None, Traffic, Route, Chase, Stop
};

/** 車・バイク・トラクター・馬に共通の乗り物。4本の線を落として車体を支える「レイキャスト・サスペンション」方式。
 *  性能はすべて data/vehicles.json から読む */
UCLASS()
class BASOU_API ABasouVehicle : public APawn
{
	GENERATED_BODY()
public:
	ABasouVehicle();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void FellOutOfWorld(const UDamageType& DmgType) override;

	/** SpawnActorDeferred のあと、FinishSpawning の前に呼ぶ */
	void SetType(FName InType) { Type = InType; }
	void SetPaint(const FLinearColor& Color);

	// ── 操作 ──
	void SetControls(float InThrottle, float InBrake, float InSteer, bool bInHandbrake, bool bInBoost);
	void SetHorn(bool bOn);
	void SetSiren(bool bOn);
	void Jump();

	// ── 乗り降り ──
	int32 FreeSeat(bool bDriver) const;
	bool Enter(ABasouCharacter* Who, int32 Seat);
	void Exit(ABasouCharacter* Who, bool bForce);
	/** 運転手を引きずり出す。いれば true */
	bool EjectDriver();
	ABasouCharacter* GetDriver() const;
	ABasouCharacter* GetOccupant(int32 Seat) const;
	int32 SeatCount() const { return Def.Seats.Num(); }

	// ── 状態 ──
	const FBasouVehicleDef& GetDef() const { return Def; }
	FName GetType() const { return Type; }
	/** 前向きの速さ cm/s */
	float ForwardSpeed() const { return FwdSpeed; }
	float SpeedKmh() const { return FMath::Abs(FwdSpeed) * 0.036f; }
	float HpRatio() const { return Def.Hp > 0.0 ? Hp / static_cast<float>(Def.Hp) : 0.f; }
	bool IsWrecked() const { return bWrecked; }
	/** 水につかってエンジンが止まっている */
	bool IsFlooded() const { return bFlooded; }
	/** 追いかけている相手との間に深い水があり、岸で止まっている */
	bool IsHeldByWater() const { return bHeldByWater; }
	bool IsAirborne() const { return Grounded == 0; }
	FVector GroundLocation() const;
	void Repair(float Ratio);
	/** 任務用に頑丈にする */
	void SetMaxHp(float V) { Def.Hp = V; Hp = V; }
	void AddMod(float InPower, float InTop) { PowerMod = InPower; TopMod = InTop; }
	void ReceiveHit(const FBasouHit& Hit);
	void Explode();

	// ── 自動運転 ──
	void DriveTraffic(float SpeedMs);
	void DriveRoute(const TArray<FVector>& Points, float SpeedMs, bool bLoop, float LookAheadM = 0.f);
	void DriveChase(AActor* Target, float SpeedMs);
	void DriveStop();
	void SetAutoSpeed(float SpeedMs) { AutoSpeed = SpeedMs * 100.f; }
	EBasouDrive GetDrive() const { return Drive; }
	bool RouteFinished() const { return bRouteDone; }
	float StuckSeconds() const { return StuckTotal; }

	/** 任務で使う車は片付けない */
	bool bPersistent = false;
	/** ウメが一度でも乗った */
	bool bUsedByPlayer = false;
	bool bIsPolice = false;
	/** 前方の警察車を無視して突っ込む */
	bool bRam = false;
	bool bPaused = false;

private:
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UBoxComponent> Body;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> Shell;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Wheels;
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Legs;
	/** 馬の部品。膝下は Legs と同じ並び。無い物は空 */
	UPROPERTY() TArray<TObjectPtr<UStaticMeshComponent>> Shins;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> NeckPart;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> HeadPart;
	UPROPERTY() TObjectPtr<UStaticMeshComponent> TailPart;
	UPROPERTY() TArray<TObjectPtr<ABasouCharacter>> Occupants;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<USpotLightComponent> HeadLight;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UPointLightComponent> SirenLight;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UAudioComponent> EngineAudio;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UAudioComponent> HornAudio;
	UPROPERTY() TObjectPtr<AActor> ChaseTarget;
	UPROPERTY(EditAnywhere, Category = "Basou") FName Type = TEXT("keitora");

	UFUNCTION()
	void OnBodyHit(UPrimitiveComponent* HitComponent, AActor* OtherActor, UPrimitiveComponent* OtherComp, FVector NormalImpulse, const FHitResult& Hit);

	/** モデル座標（前=+Y）→ この車のローカル座標（前=+X、原点=車体の中心） */
	FVector ModelToLocal(const FVector& P) const { return FVector(P.Y, -P.X, P.Z - CenterZ); }
	void BuildParts();
	void TickAuto(float DeltaSeconds);
	void TickPhysics(float DeltaSeconds);
	void TickHitPeople(float DeltaSeconds);
	/** 水の中: 四すみの浮力、流れ、浸水、しぶき */
	void TickWater(float DeltaSeconds);
	/** その向きに、エンジンが止まる深さの水が始まるまでの距離(cm)。無ければ Len */
	double DryReach(const FVector& Dir, double Len) const;
	void TickVisuals(float DeltaSeconds);
	/** 馬の脚・首・尾。計算は BasouHorse.h */
	void TickHorse(float DeltaSeconds);
	void AdvanceTraffic();
	FVector LanePoint(int32 Edge, bool bForward, double T) const;
	bool FindExitSpot(int32 Seat, FVector& Out) const;
	ABasouGameMode* Mode() const;

	FBasouVehicleDef Def;
	double CenterZ = 80.0;
	float Hp = 100.f;
	float Throttle = 0.f;
	float BrakeInput = 0.f;
	float Steer = 0.f;
	float SteerSmooth = 0.f;
	bool bHandbrake = false;
	bool bBoost = false;
	bool bSiren = false;
	bool bWrecked = false;
	bool bFlooded = false;
	bool bHeldByWater = false;
	float WaterLookTime = 0.f;
	/** 前方と相手の方向の、水までの距離 */
	double ReachFwd = 1.0e9;
	double ReachTo = 1.0e9;
	/** 川向こうの相手へ、まっすぐ行かずに道を回る残り秒数 */
	float DetourTime = 0.f;
	/** 車内に入った水 0..1。増えるほど浮かなくなる */
	double Fill = 0.0;
	float DryTime = 0.f;
	float SprayWait = 0.f;
	float SplashWait = 0.f;
	float BubbleWait = 0.f;
	double SpraySide = 1.0;
	/** 川や海に沈んだまま誰も乗っていない秒数 */
	float SunkTime = 0.f;
	float FwdSpeed = 0.f;
	int32 Grounded = 0;
	float FlipTime = 0.f;
	float BurnTime = 0.f;
	float WreckTime = 0.f;
	float WheelSpin = 0.f;
	float LegPhase = 0.f;
	float Lean = 0.f;
	float HitCooldown = 0.f;
	float PowerMod = 1.f;
	float TopMod = 1.f;
	float WheelDrop[4] = { 0.f, 0.f, 0.f, 0.f };
	TArray<FVector> WheelBase;
	BasouHorse::FGait Gait;
	/** 首・頭（首から見た位置）・尾の根元。モデル座標 cm */
	FVector NeckPos = FVector::ZeroVector;
	FVector HeadOff = FVector::ZeroVector;
	FVector TailPos = FVector::ZeroVector;
	double LegX[4] = { 0.0, 0.0, 0.0, 0.0 };
	double ShinX[4] = { 0.0, 0.0, 0.0, 0.0 };
	float AirTime = 0.f;

	EBasouDrive Drive = EBasouDrive::None;
	float AutoSpeed = 800.f;
	/** 次の目印へ切り替える距離(cm)。0 なら速さから決める */
	double LookFixed = 0.0;
	int32 AutoEdge = INDEX_NONE;
	bool bAutoForward = true;
	TArray<FVector> Route;
	int32 RouteIndex = 0;
	bool bRouteLoop = false;
	bool bRouteDone = false;
	float StuckTime = 0.f;
	float StuckTotal = 0.f;
	float ReverseTime = 0.f;
	float RepathTime = 0.f;
	FRandomStream Rng;
};
