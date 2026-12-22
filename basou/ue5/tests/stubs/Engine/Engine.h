// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"

class UEngine : public UObject
{
public:
	using Super = UObject;
public:
	virtual void Init(IEngineLoop* InEngineLoop);
	virtual bool IsInitialized() const;
	virtual void Start();
	virtual void Tick(float DeltaSeconds, bool bIdleMode);
	UEngine();
	static UClass* StaticClass();
};
