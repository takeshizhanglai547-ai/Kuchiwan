// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "BodyInstanceCore.h"
class UBodySetup;
class UWorld;

struct FBodyInstance : public FBodyInstanceCore
{
public:
	UBodySetup * GetBodySetup() const;
	UWorld * GetWorld() const;
	void SetCollisionEnabled(ECollisionEnabled::Type NewType, bool bUpdatePhysicsFilterData);
	void SetCollisionProfileName(FName InCollisionProfileName);
	FBodyInstance();
};
