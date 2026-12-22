// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Subsystems/Subsystem.h"
class UGameInstance;

class UGameInstanceSubsystem : public USubsystem
{
public:
	using Super = USubsystem;
public:
	UGameInstance * GetGameInstance() const;
	UGameInstanceSubsystem();
	static UClass* StaticClass();
};
