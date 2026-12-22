// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class APlayerController;
class UWorld;

class UPlayer : public UObject
{
public:
	using Super = UObject;
public:
	TObjectPtr< APlayerController > PlayerController;
	APlayerController * GetPlayerController(const UWorld*const InWorld) const;
	UPlayer();
	static UClass* StaticClass();
};
