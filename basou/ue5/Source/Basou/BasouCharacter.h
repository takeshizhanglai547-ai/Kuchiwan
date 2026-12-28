#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Character.h"
#include "BasouTypes.h"
#include "BasouCharacter.generated.h"

class UBasouAnimInstance;
class UStaticMeshComponent;
class ABasouVehicle;
class ABasouGameMode;
class UBasouData;

/** ウメ・村人・警官に共通の体。体力、気絶(ラグドール)、武器を手に持つ、乗り物に座る */
UCLASS(Abstract)
class BASOU_API ABasouCharacter : public ACharacter
{
	GENERATED_BODY()
public:
	ABasouCharacter();

	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void FellOutOfWorld(const UDamageType& DmgType) override;

	/** 見た目を切り替える（ume, kiyo, jiji, baba, oyaji, okami, wakamono, musume, police, riot, saionji, worker, jockey） */
	void SetArchetype(FName InArchetype);

	/** 攻撃を受ける。体力が尽きたら気絶（死なない） */
	virtual void ReceiveHit(const FBasouHit& Hit);
	virtual void KnockDown(const FVector& Velocity, float Seconds);
	virtual void GetUp();
	virtual void OnDowned(const FBasouHit& Hit) {}

	/** 気絶中か（倒れて動けない） */
	bool IsDown() const { return bDown; }
	bool IsBusy() const { return bDown || ActionTime > 0.f || StunTime > 0.f; }
	bool IsSwimming() const { return bSwim; }
	/** 足もとから水面までの深さ（cm）。水が無ければ 0 */
	float GetWade() const { return Wade; }
	float HpRatio() const { return MaxHp > 0.f ? Hp / MaxHp : 0.f; }
	void Heal(float Amount) { Hp = FMath::Min(MaxHp, Hp + Amount); }
	/** 体の本当の位置（ラグドール中は腰、乗車中は車） */
	FVector BodyLocation() const;
	FVector FeetLocation() const;
	void Stun(float Seconds);
	void FaceTo(const FVector& Target, float DeltaSeconds, float DegPerSec = 540.f);

	UBasouAnimInstance* Anim() const;
	/** 1回きりの動き。長さ（秒）を返す */
	float PlayClip(FName Clip, float Fade = 0.12f, bool bLoop = false, float Rate = 1.f, bool bUpper = false);
	void StopClip(float Fade = 0.2f);

	/** 手に持つ物。None で空にする */
	void HoldModel(FName ModelId);
	FName HeldModel() const { return Held; }
	FVector HandLocation() const;

	/** 乗り物から呼ばれる */
	void SeatIn(ABasouVehicle* InVehicle, int32 Seat, const FVector& SeatPos, FName SitClip);
	/** 座面の位置（車の中の座標）を変える。馬の背の上下に使う */
	void SetSeatOffset(const FVector& SeatPos);
	void Unseat(const FVector& At, double Yaw);
	ABasouVehicle* GetVehicle() const { return Vehicle; }
	int32 GetSeat() const { return SeatIndex; }

	UBasouData* Data() const;
	ABasouGameMode* Mode() const;

	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Basou") FName Archetype = TEXT("jiji");
	/** 服の色違い。-1 なら自動（主役は0、ほかは人ごとに違う色） */
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Basou") int32 Variant = -1;
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Basou") FString DisplayName;
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Basou") float MaxHp = 100.f;
	UPROPERTY(EditAnywhere, BlueprintReadWrite, Category = "Basou") float Hp = 100.f;
	/** 倒れている秒数の倍率（機動隊は短い） */
	float DownScale = 1.f;
	/** 人ではなく動物（猪・猿・鶏など） */
	bool IsAnimal() const { return bAnimal; }
	static bool IsAnimalId(FName Id);
	/** 0..1 衝撃の受けにくさ */
	float Toughness = 0.f;

protected:
	void UpdateDown(float DeltaSeconds);
	/** 水の中: 深ければ泳ぎ、浅ければ足をとられ、流れに押される */
	void TickWater(float DeltaSeconds);
	void TickSteps(float DeltaSeconds);
	/** 足が水につかって遅くなる割合 0.5..1 */
	float WadeSlow() const;
	/** 泳ぐ速さ cm/s */
	float SwimSpeed = 190.f;

	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> HandMesh;
	/** 人物モデルが無いときに代わりに見せる円柱 */
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UStaticMeshComponent> Placeholder;
	UPROPERTY() TObjectPtr<ABasouVehicle> Vehicle;

	int32 SeatIndex = INDEX_NONE;
	FName Held = NAME_None;
	bool bAnimal = false;
	bool bDown = false;
	bool bRagdoll = false;
	bool bGettingUp = false;
	bool bSwim = false;
	/** よじ登りなど、決まった道すじで体を動かしている間は水の処理を休む */
	bool bScripted = false;
	float Wade = 0.f;
	float WaterWait = 0.f;
	float SprayWait = 0.f;
	float StepRun = 0.f;
	FVector Drift = FVector::ZeroVector;
	float DownTime = 0.f;
	float RagdollAge = 0.f;
	float StunTime = 0.f;
	/** 攻撃などの動作中（動けない）残り秒 */
	float ActionTime = 0.f;
	FVector MeshRelLoc = FVector::ZeroVector;
	FRotator MeshRelRot = FRotator(0.f, -90.f, 0.f);
};
