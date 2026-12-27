// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/PawnMovementComponent.h"

class UCharacterMovementComponent : public UPawnMovementComponent
{
public:
	using Super = UPawnMovementComponent;
public:
	UCharacterMovementComponent(const FObjectInitializer&);
	float AirControl;
	uint8 bOrientRotationToMovement;
	float BrakingDecelerationFlying;
	float BrakingDecelerationWalking;
	uint8 bRunPhysicsWithNoController;
	uint8 bUseControllerDesiredRotation;
	float JumpZVelocity;
	float Mass;
	float MaxAcceleration;
	float MaxFlySpeed;
	float MaxStepHeight;
	float MaxWalkSpeed;
	float MaxWalkSpeedCrouched;
	FRotator RotationRate;
	void SetWalkableFloorAngle(float InWalkableFloorAngle);
	virtual void AddForce(FVector Force);
	virtual void AddImpulse(FVector Impulse, bool bVelocityChange);
	virtual void Crouch(bool bClientSimulation = bool{});
	virtual void DisableMovement();
	virtual void Launch(FVector const& LaunchVel);
	virtual void SetMovementMode(EMovementMode NewMovementMode, uint8 NewCustomMode = uint8{});
	virtual void UnCrouch(bool bClientSimulation = bool{});
	virtual void BeginPlay();
	virtual bool IsFalling() const;
	virtual bool IsFlying() const;
	virtual bool IsMovingOnGround() const;
	virtual bool IsSwimming() const;
	UCharacterMovementComponent();
	static UClass* StaticClass();
};
