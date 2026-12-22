// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/ActorComponent.h"

class UMovementComponent : public UActorComponent
{
public:
	using Super = UActorComponent;
public:
	FVector Velocity;
	virtual void StopMovementImmediately();
	UMovementComponent();
	static UClass* StaticClass();
};
