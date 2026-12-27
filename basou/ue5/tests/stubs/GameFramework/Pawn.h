// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "AI/Navigation/NavigationTypes.h"
#include "GameFramework/Actor.h"
class AController;

class APawn : public AActor
{
public:
	using Super = AActor;
public:
	APawn(const FObjectInitializer&);
	EAutoPossessAI AutoPossessAI;
	uint32 bUseControllerRotationYaw;
	AController * GetController() const;
	template <class T> T * GetController() const;
	FRotator GetControlRotation() const;
	virtual void AddMovementInput(FVector WorldDirection, float ScaleValue = float{}, bool bForce = bool{});
	virtual bool IsPlayerControlled() const;
	virtual void BeginPlay();
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
	virtual FVector GetVelocity() const;
	virtual void Reset();
	virtual const FNavAgentProperties & GetNavAgentPropertiesRef() const;
	APawn();
	static UClass* StaticClass();
};
