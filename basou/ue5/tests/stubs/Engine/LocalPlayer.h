// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Engine/Player.h"
class UGameInstance;
class UWorld;

class ULocalPlayer : public UPlayer
{
public:
	using Super = UPlayer;
public:
	ULocalPlayer(const FObjectInitializer&);
	FVector2D Origin;
	FVector2D Size;
	UGameInstance * GetGameInstance() const;
	template <class TSubsystemClass> TSubsystemClass * GetSubsystem() const;
	virtual UWorld * GetWorld() const;
	ULocalPlayer();
	static UClass* StaticClass();
};
