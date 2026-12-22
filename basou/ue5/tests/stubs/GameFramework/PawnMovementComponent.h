// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/NavMovementComponent.h"
class AController;

class UPawnMovementComponent : public UNavMovementComponent
{
public:
	using Super = UNavMovementComponent;
public:
	UPawnMovementComponent();
	static UClass* StaticClass();
protected:
	virtual AController * GetController() const;
};
