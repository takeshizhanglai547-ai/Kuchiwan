#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouTypes.h"
#include "BasouWorldActors.generated.h"

class UBoxComponent;
class UInstancedStaticMeshComponent;
class UMaterialInterface;
class USphereComponent;
class UStaticMesh;
class UStaticMeshComponent;
class UAudioComponent;
class ABasouCharacter;

/** 同じモデルをまとめて並べる置き場。basou_build.py が world.json から作る */
UCLASS()
class BASOU_API ABasouInstanceGroup : public AActor
{
	GENERATED_BODY()
public:
	ABasouInstanceGroup();

	/** Pythonから呼ぶ。Transforms は世界座標 */
	UFUNCTION(BlueprintCallable, Category = "Basou")
	void Setup(UStaticMesh* Mesh, const TArray<FTransform>& Transforms, FName InModelId, bool bCollide, float CullDistance);

	/** 小物・ガラスなど、壊れる／はね飛ぶ物にする。Kind: glass, wood, shoji, tile, pot, light */
	UFUNCTION(BlueprintCallable, Category = "Basou")
	void SetBreakable(FName Kind, float MaxMassKg);

	UFUNCTION(BlueprintPure, Category = "Basou")
	int32 GetCount() const;

	/** 指定の1個をはね飛ばす（壊れない物なら false） */
	bool Knock(int32 Index, const FVector& Velocity, double ImpactSpeed);
	/** 半径内の物をまとめて壊す。壊した数を返す */
	int32 BreakAround(const FVector& At, double Radius, const FVector& Velocity);
	bool IsBreakable() const { return !BreakKind.IsNone(); }
	FName GetModelId() const { return ModelId; }
	FName GetBreakKind() const { return BreakKind; }
	/** いちばん近い個体の位置。無ければ false */
	bool Nearest(const FVector& P, double MaxDist, FVector& Out) const;
	/** 船・ブイ: いま海の上にある個体を覚えて、波で揺らせるようにする。1つも無ければ false */
	bool StartFloating();
	/** 覚えた個体を波に合わせる。Eye から遠い物は動かさない */
	void TickFloating(const FVector& Eye);

private:
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UInstancedStaticMeshComponent> Instances;
	UPROPERTY(EditAnywhere, Category = "Basou") FName ModelId;
	UPROPERTY(EditAnywhere, Category = "Basou") FName BreakKind;
	UPROPERTY(EditAnywhere, Category = "Basou") float MassKg = 10.f;
	/** 船やブイの、波が無いときの置き方 */
	struct FMoored { int32 Index = 0; FTransform Rest; };
	TArray<FMoored> Moored;
	/** 水の上に浮く種類のモデルか */
	static bool IsFloater(FName Id);
};

/** 引き戸・開き戸。人が近づくと開く */
UCLASS()
class BASOU_API ABasouDoor : public AActor
{
	GENERATED_BODY()
public:
	ABasouDoor();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	/** SlideLocal: 開いたときのずれ(cm, このドアのローカル座標)。HingeDeg: 開き戸の角度 */
	UFUNCTION(BlueprintCallable, Category = "Basou")
	void Setup(UStaticMesh* Mesh, FVector SlideLocal, float HingeDeg);

private:
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> Panel;
	UPROPERTY(EditAnywhere, Category = "Basou") FVector Slide = FVector::ZeroVector;
	UPROPERTY(EditAnywhere, Category = "Basou") float Hinge = 0.f;
	float Open = 0.f;
	float CheckTime = 0.f;
	bool bWantOpen = false;
};

/** 投げ物とロケット花火。Rocket だけ爆発する */
UCLASS()
class BASOU_API ABasouProjectile : public AActor
{
	GENERATED_BODY()
public:
	ABasouProjectile();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	void Launch(ABasouCharacter* InOwner, FName InWeapon, const FVector& Velocity);

private:
	void Impact(AActor* Other, const FVector& Point);
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> Mesh;
	UPROPERTY() TObjectPtr<ABasouCharacter> Thrower;
	UPROPERTY() TArray<TObjectPtr<AActor>> AlreadyHit;
	FName Weapon;
	FVector Velocity = FVector::ZeroVector;
	float Age = 0.f;
	bool bRocket = false;
	bool bReturning = false;
	bool bDone = false;
};

/** 任務で壊す物（看板・スピーカー・資材など）。たたく・撃つ・ぶつけると壊れる */
UCLASS()
class BASOU_API ABasouTarget : public AActor
{
	GENERATED_BODY()
public:
	ABasouTarget();
	/** Hp が 0 以下なら壊れない置き物 */
	void Setup(FName InModel, float InHp, float Scale);
	void ReceiveHit(const FBasouHit& Hit);
private:
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> Mesh;
	float Hp = 0.f;
};

/** 拾える物・隠し物（地蔵・任務の品） */
UCLASS()
class BASOU_API ABasouPickup : public AActor
{
	GENERATED_BODY()
public:
	ABasouPickup();
	virtual void Tick(float DeltaSeconds) override;
	void Setup(FName InModel, FName InKind, FName InId, float Scale, bool bSpin);
	FName Kind;
	FName ItemId;
private:
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> Mesh;
	bool bSpinning = false;
	float Time = 0.f;
};

/** 単線を往復する1両の気動車。止まらない */
UCLASS()
class BASOU_API ABasouTrain : public AActor
{
	GENERATED_BODY()
public:
	ABasouTrain();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	/** 線路ぎわのこの点へ、列車が近づいているか通っている最中か（踏切を閉める合図） */
	bool IsComing(const FVector& Point) const;
private:
	FVector PointAt(double Dist, FVector& OutDir) const;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UBoxComponent> Box;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> Shell;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UAudioComponent> Sound;
	TArray<FVector> Rail;
	double Total = 0.0;
	double Dist = 0.0;
	double Dir = 1.0;
	float WaitTime = 20.f;
	float Speed = 0.f;
};

class UPointLightComponent;

/** 踏切の遮断機と警報灯の1基。列車が近づくと、赤い灯が左右交互に光り、鐘が鳴り、竿が下りる。向き(+X)=竿が下りたときに延びる向き */
UCLASS()
class BASOU_API ABasouCrossing : public AActor
{
	GENERATED_BODY()
public:
	ABasouCrossing();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	/** LampA・LampB: 警報灯の位置（世界の座標 cm）。bSound: 鐘を鳴らす役（1つの踏切に1基だけ） */
	UFUNCTION(BlueprintCallable, Category = "Basou")
	void Setup(UStaticMesh* BarMesh, FVector LampA, FVector LampB, bool bSound);

private:
	void ShowLamps(bool bA, bool bB);
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> Bar;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> BulbA;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> BulbB;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UPointLightComponent> GlowA;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UPointLightComponent> GlowB;
	UPROPERTY() TObjectPtr<ABasouTrain> Train;
	UPROPERTY(EditAnywhere, Category = "Basou") bool bBell = false;
	float Closed = 0.f;
	float BellTime = 0.f;
	bool bOn = false;
};
