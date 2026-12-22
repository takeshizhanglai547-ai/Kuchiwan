// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class UWorld;

class UGameInstance : public UObject
{
public:
	using Super = UObject;
public:
	UGameInstance(const FObjectInitializer&);
	template <class TSubsystemClass> TSubsystemClass * GetSubsystem() const;
	virtual UWorld * GetWorld() const;
	virtual void Init();
	UGameInstance();
	static UClass* StaticClass();
};
