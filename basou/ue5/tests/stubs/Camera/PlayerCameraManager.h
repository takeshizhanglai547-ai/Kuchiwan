// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Actor.h"
class APlayerController;

class APlayerCameraManager : public AActor
{
public:
	using Super = AActor;
public:
	APlayerCameraManager(const FObjectInitializer&);
	virtual FVector GetCameraLocation() const;
	virtual APlayerController * GetOwningPlayerController() const;
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
	APlayerCameraManager();
	static UClass* StaticClass();
};
