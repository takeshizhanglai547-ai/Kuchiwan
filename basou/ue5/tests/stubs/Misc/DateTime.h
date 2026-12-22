// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
struct FStringBuilderBase;

struct FDateTime
{
public:
	FDateTime(int32 Year, int32 Month, int32 Day, int32 Hour, int32 Minute, int32 Second, int32 Millisecond);
	FDateTime(int64 InTicks);
	FDateTime();
	int32 GetDay() const;
	int32 GetHour() const;
	int64 GetTicks() const;
	FString ToString();
	void ToString(const TCHAR* Format, FStringBuilderBase& Result) const;
	FString ToString(const TCHAR* Format) const;
	static FDateTime Now();
	static bool Parse(const FString& DateTimeString, FDateTime& OutDateTime);
};
