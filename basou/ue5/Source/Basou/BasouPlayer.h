#pragma once

#include "CoreMinimal.h"
#include "BasouCharacter.h"
#include "BasouPlayer.generated.h"

class UCameraComponent;
class USpringArmComponent;
struct FBasouWeaponDef;

/** 鬼塚ウメ（82）。移動・格闘・投げ物・銃・乗り物・カメラ */
UCLASS()
class BASOU_API ABasouPlayer : public ABasouCharacter
{
	GENERATED_BODY()
public:
	ABasouPlayer();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;
	virtual void ReceiveHit(const FBasouHit& Hit) override;
	virtual void OnDowned(const FBasouHit& Hit) override;
	virtual void GetUp() override;

	// ── 操作（BasouPlayerController から呼ばれる）──
	void SetMoveInput(const FVector2D& In) { MoveInput = In; }
	void AddLook(const FVector2D& Degrees);
	void SetSprint(bool bOn) { bSprint = bOn; }
	void PressJump();
	void ReleaseJump() { bHandbrake = false; }
	void PressCrouch();
	void SetAttack(bool bOn);
	void SetAim(bool bOn) { bAim = bOn; }
	void Dodge();
	void Taunt();
	void Reload();
	void DropWeapon();
	void EnterExit();
	void SetHornHeld(bool bOn);
	void CycleWeapon(int32 Step);
	void SelectSlot(int32 Slot);
	/** 会話・メニュー中は操作を受け付けない */
	void SetControl(bool bOn);
	bool HasControl() const { return bControl; }

	// ── 状態 ──
	float StaminaRatio() const { return Stamina / 100.f; }
	void AddStamina(float V) { Stamina = FMath::Clamp(Stamina + V, 0.f, 100.f); }
	/** 弾0なら最初の弾数を入れる。bSelect なら持ち替える */
	void GiveWeapon(FName Id, int32 Ammo, bool bSelect);
	FName CurrentWeapon() const { return Weapon; }
	const FBasouWeaponDef* CurrentWeaponDef() const;
	int32 AmmoOf(FName Id) const;
	bool IsAiming() const { return bAim && !Vehicle; }
	bool IsAttacking() const { return SinceAttack < 1.2f; }
	/** しゃがんで物陰にいる */
	bool IsHiding() const;
	bool IsRespawning() const { return bRespawning; }
	void BeArrested();
	void Revive(const FVector& Feet, double Yaw);
	/** 別の場所へ移す（任務・バス・睡眠） */
	void Relocate(const FVector& Feet, double Yaw);
	void AddShake(float A) { Shake = FMath::Min(1.f, Shake + A); }
	FVector ViewDir() const;
	UCameraComponent* GetCamera() const { return Camera; }

private:
	void TickMove(float DeltaSeconds);
	void TickDrive(float DeltaSeconds);
	void TickCamera(float DeltaSeconds);
	void TickAttack(float DeltaSeconds);
	void StartAttack();
	void MeleeHit();
	void FireGun(const FBasouWeaponDef& W);
	void ThrowWeapon(const FBasouWeaponDef& W);
	FVector AimPoint() const;
	void EquipModel();
	/** 目の前の岸や縁へよじ登る。登れる所が無ければ false */
	bool ClimbOut();
	void TickClimb(float DeltaSeconds);

	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<USpringArmComponent> Arm;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UCameraComponent> Camera;

	FVector2D MoveInput = FVector2D::ZeroVector;
	bool bSprint = false;
	bool bAim = false;
	bool bAttackHeld = false;
	bool bHandbrake = false;
	bool bControl = true;
	bool bRespawning = false;
	float Stamina = 100.f;
	bool bWinded = false;
	float LookIdle = 0.f;
	float Shake = 0.f;
	float DodgeCool = 0.f;
	/** カメラが水にもぐらないよう持ち上げる高さ */
	float CamLift = 0.f;
	float FarSeaWait = 0.f;
	float ClimbTime = -1.f;
	FVector ClimbFrom = FVector::ZeroVector;
	FVector ClimbTo = FVector::ZeroVector;

	/** 岩のすき間などで宙づりになったら、最後に立てた場所へ戻す */
	void TickHang(float DeltaSeconds);
	FVector SafeAt[2] = { FVector::ZeroVector, FVector::ZeroVector };   // 新しい順
	int32 SafeNum = 0;
	FVector HangFrom = FVector::ZeroVector;
	float HangTime = 0.f;
	float StandTime = 0.f;
	float SinceSafe = 100.f;

	FName Weapon = TEXT("fist");
	int32 Combo = 0;
	float ComboTime = 0.f;
	float Cool = 0.f;
	float StrikeTime = -1.f;
	bool bQueued = false;
	int32 MagLeft = 0;
	float ReloadTime = 0.f;
	float SinceAttack = 100.f;
	FRandomStream Rng;
};
