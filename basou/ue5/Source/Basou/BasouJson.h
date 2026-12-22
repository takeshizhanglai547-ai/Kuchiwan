#pragma once

#include "CoreMinimal.h"
#include "Dom/JsonObject.h"
#include "Dom/JsonValue.h"

/** JSONを「無ければ既定値」で読むための小さな包み。ほかのファイルはJSONのAPIを直接さわらない */
struct FBasouJson
{
	TSharedPtr<FJsonValue> Value;

	FBasouJson() {}
	explicit FBasouJson(const TSharedPtr<FJsonValue>& In) : Value(In) {}

	static FBasouJson LoadFile(const FString& Path);
	/** 文字列（{ で始まるJSON）から作る。壊れていれば空 */
	static FBasouJson Parse(const FString& Text);

	bool IsValid() const { return Value.IsValid(); }
	bool IsObject() const { return Value.IsValid() && Value->Type == EJson::Object; }
	bool IsArray() const { return Value.IsValid() && Value->Type == EJson::Array; }
	bool IsString() const { return Value.IsValid() && Value->Type == EJson::String; }
	bool IsNumber() const { return Value.IsValid() && Value->Type == EJson::Number; }

	/** 子要素（無ければ空の値） */
	FBasouJson Get(const TCHAR* Key) const;
	bool Has(const TCHAR* Key) const { return Get(Key).IsValid(); }

	FString AsStr(const FString& Default = FString()) const;
	double AsNum(double Default = 0.0) const;
	bool AsBool(bool bDefault = false) const;
	TArray<FBasouJson> AsArray() const;
	TArray<FString> Keys() const;

	FString Str(const TCHAR* Key, const FString& Default = FString()) const { return Get(Key).AsStr(Default); }
	double Num(const TCHAR* Key, double Default = 0.0) const { return Get(Key).AsNum(Default); }
	bool Bool(const TCHAR* Key, bool bDefault = false) const { return Get(Key).AsBool(bDefault); }
	TArray<FBasouJson> Arr(const TCHAR* Key) const { return Get(Key).AsArray(); }
};
