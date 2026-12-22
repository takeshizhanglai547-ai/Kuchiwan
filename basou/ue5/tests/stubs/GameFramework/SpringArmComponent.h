// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/SceneComponent.h"

class USpringArmComponent : public USceneComponent
{
public:
	using Super = USceneComponent;
public:
	USpringArmComponent(const FObjectInitializer&);
	static const FName SocketName;
	uint32 bEnableCameraLag;
	uint32 bUsePawnControlRotation;
	float CameraLagSpeed;
	float ProbeSize;
	FVector SocketOffset;
	float TargetArmLength;
	FVector TargetOffset;
	USpringArmComponent();
	static UClass* StaticClass();
};
