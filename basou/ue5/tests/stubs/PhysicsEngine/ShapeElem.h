// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"

struct FKShapeElem
{
public:
	const FName & GetName() const;
	void SetCollisionEnabled(ECollisionEnabled::Type InCollisionEnabled);
	FKShapeElem();
protected:
	FName Name;
};
