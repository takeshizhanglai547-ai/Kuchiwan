// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/SceneComponent.h"

class UCameraComponent : public USceneComponent
{
public:
	using Super = USceneComponent;
public:
	UCameraComponent(const FObjectInitializer&);
	uint8 bUsePawnControlRotation;
	float FieldOfView;
	void SetConstraintAspectRatio(bool bInConstrainAspectRatio);
	virtual void SetFieldOfView(float InFieldOfView);
	UCameraComponent();
	static UClass* StaticClass();
};
