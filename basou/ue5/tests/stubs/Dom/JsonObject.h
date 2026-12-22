// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class FJsonValue;
struct FStringType;

class FJsonObject
{
public:
	using FStringType = FString;
	void RemoveIf(TFunctionRef< bool(const FStringType&, TSharedPtr< const FJsonValue >)> Predicate);
	TSharedPtr< FJsonValue > TryGetField(FStringView FieldName) const;
	FJsonObject();
};
