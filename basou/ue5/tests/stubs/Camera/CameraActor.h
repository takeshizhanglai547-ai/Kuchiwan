// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Actor.h"
class UCameraComponent;
class USceneComponent;

class ACameraActor : public AActor
{
public:
	using Super = AActor;
public:
	ACameraActor(const FObjectInitializer&);
	UCameraComponent * GetCameraComponent() const;
	virtual void BeginPlay();
	ACameraActor();
	static UClass* StaticClass();
protected:
	TObjectPtr< UCameraComponent > CameraComponent;
	TObjectPtr< USceneComponent > SceneComponent;
};
