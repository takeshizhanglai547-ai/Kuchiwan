// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "AI/Navigation/NavigationTypes.h"
#include "GameFramework/MovementComponent.h"

class UNavMovementComponent : public UMovementComponent
{
public:
	using Super = UMovementComponent;
public:
	FVector GetActorLocation() const;
	FTransform GetActorTransform() const;
	virtual void StopMovementImmediately();
	virtual FVector GetLocation() const;
	virtual FNavAgentProperties & GetNavAgentPropertiesRef() const;
	virtual bool IsFalling() const;
	virtual bool IsFlying() const;
	virtual bool IsMovingOnGround() const;
	virtual bool IsSwimming() const;
	UNavMovementComponent();
	static UClass* StaticClass();
};
