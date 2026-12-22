// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Pawn.h"
class UCapsuleComponent;
class UCharacterMovementComponent;
class USkeletalMeshComponent;

class ACharacter : public APawn
{
public:
	using Super = APawn;
public:
	ACharacter(const FObjectInitializer&);
	UCapsuleComponent * GetCapsuleComponent() const;
	template <class T> T * GetCharacterMovement() const;
	UCharacterMovementComponent * GetCharacterMovement() const;
	USkeletalMeshComponent * GetMesh() const;
	bool IsCrouched() const;
	virtual void Crouch(bool bClientSimulation = bool{});
	virtual void Jump();
	virtual void LaunchCharacter(FVector LaunchVelocity, bool bXYOverride, bool bZOverride);
	virtual void UnCrouch(bool bClientSimulation = bool{});
	virtual void BeginPlay();
	ACharacter();
	static UClass* StaticClass();
protected:
	TObjectPtr< UCapsuleComponent > CapsuleComponent;
	TObjectPtr< USkeletalMeshComponent > Mesh;
};
