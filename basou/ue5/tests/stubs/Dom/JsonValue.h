// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class FJsonObject;

class FJsonValue
{
public:
	FJsonValue(const FJsonValue&);
	FJsonValue(FJsonValue&&);
	FJsonValue();
	EJson Type;
	const TArray< TSharedPtr< FJsonValue > > & AsArray();
	bool AsBool();
	bool IsNull() const;
	virtual const TSharedPtr< FJsonObject > & AsObject();
	virtual bool TryGetBool(bool& OutBool) const;
	virtual bool TryGetNumber(int64& OutNumber) const;
	virtual bool TryGetNumber(int32& OutNumber) const;
	virtual bool TryGetNumber(int16& OutNumber) const;
	virtual bool TryGetNumber(int8& OutNumber) const;
	virtual bool TryGetNumber(double& OutNumber) const;
	virtual bool TryGetNumber(uint32& OutNumber) const;
	virtual bool TryGetNumber(uint8& OutNumber) const;
	virtual bool TryGetNumber(uint64& OutNumber) const;
	virtual bool TryGetNumber(float& OutNumber) const;
	virtual bool TryGetNumber(uint16& OutNumber) const;
	virtual bool TryGetString(FString& OutString) const;
protected:
	FString GetType() const;
};

class FJsonValueObject : public FJsonValue
{
public:
	FJsonValueObject(TSharedPtr< FJsonObject > InObject);
	virtual FString GetType() const;
	FJsonValueObject();
};
