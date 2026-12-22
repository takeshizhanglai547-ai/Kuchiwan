// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class UWorld;

class UActorComponent : public UObject
{
public:
	using Super = UObject;
public:
	uint8 bAutoActivate;
	void MarkRenderStateDirty();
	void RegisterComponent();
	virtual void BeginPlay();
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
	virtual UWorld * GetWorld() const;
	virtual bool Modify(bool bAlwaysMarkDirty);
	UActorComponent();
	static UClass* StaticClass();
};
