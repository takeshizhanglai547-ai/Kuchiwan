// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Actor.h"
class AController;
class AHUD;
class APawn;
class APlayerController;

class AGameModeBase : public AActor
{
public:
	using Super = AActor;
public:
	AGameModeBase(const FObjectInitializer&);
	TSubclassOf< APawn > DefaultPawnClass;
	TSubclassOf< AHUD > HUDClass;
	TSubclassOf< APlayerController > PlayerControllerClass;
	virtual void RestartPlayer(AController* NewPlayer);
	virtual void RestartPlayerAtTransform(AController* NewPlayer, const FTransform& SpawnTransform);
	virtual void Reset();
	AGameModeBase();
	static UClass* StaticClass();
};
