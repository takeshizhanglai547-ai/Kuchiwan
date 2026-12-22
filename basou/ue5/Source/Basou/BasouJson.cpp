#include "BasouJson.h"
#include "Basou.h"
#include "Misc/FileHelper.h"
#include "Misc/Paths.h"
#include "Serialization/JsonReader.h"
#include "Serialization/JsonSerializer.h"

FBasouJson FBasouJson::LoadFile(const FString& Path)
{
	FString Text;
	if (!FFileHelper::LoadFileToString(Text, *Path))
	{
		UE_LOG(LogBasou, Warning, TEXT("データファイルが読めません: %s"), *Path);
		return FBasouJson();
	}
	const FBasouJson Out = Parse(Text);
	if (!Out.IsValid()) { UE_LOG(LogBasou, Error, TEXT("JSONの書き方が壊れています: %s"), *Path); }
	return Out;
}

FBasouJson FBasouJson::Parse(const FString& Text)
{
	TSharedPtr<FJsonObject> Root;
	const TSharedRef<TJsonReader<TCHAR>> Reader = TJsonReaderFactory<TCHAR>::Create(Text);
	if (!FJsonSerializer::Deserialize(Reader, Root) || !Root.IsValid()) { return FBasouJson(); }
	return FBasouJson(MakeShared<FJsonValueObject>(Root));
}

FBasouJson FBasouJson::Get(const TCHAR* Key) const
{
	if (!IsObject()) { return FBasouJson(); }
	const TSharedPtr<FJsonObject> Obj = Value->AsObject();
	if (!Obj.IsValid()) { return FBasouJson(); }
	return FBasouJson(Obj->TryGetField(FStringView(Key)));
}

FString FBasouJson::AsStr(const FString& Default) const
{
	FString Out;
	return (Value.IsValid() && Value->Type != EJson::Null && Value->TryGetString(Out)) ? Out : Default;
}

double FBasouJson::AsNum(double Default) const
{
	double Out = 0.0;
	return (IsNumber() && Value->TryGetNumber(Out)) ? Out : Default;
}

bool FBasouJson::AsBool(bool bDefault) const
{
	if (!Value.IsValid()) { return bDefault; }
	if (IsNumber()) { return AsNum(0.0) != 0.0; }
	bool bOut = false;
	return (Value->Type == EJson::Boolean && Value->TryGetBool(bOut)) ? bOut : bDefault;
}

TArray<FBasouJson> FBasouJson::AsArray() const
{
	TArray<FBasouJson> Out;
	if (IsArray())
	{
		for (const TSharedPtr<FJsonValue>& V : Value->AsArray()) { Out.Add(FBasouJson(V)); }
	}
	return Out;
}

TArray<FString> FBasouJson::Keys() const
{
	TArray<FString> Out;
	if (IsObject())
	{
		const TSharedPtr<FJsonObject> Obj = Value->AsObject();
		if (Obj.IsValid())
		{
			// 鍵の一覧を得る公式の口は RemoveIf だけなので、「何も消さない」条件で全部を見て回る
			Obj->RemoveIf([&Out](const auto& Key, const auto&) { Out.Add(FString(*Key)); return false; });
		}
	}
	return Out;
}
