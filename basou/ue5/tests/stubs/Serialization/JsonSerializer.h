#pragma once
#include "Serialization/JsonReader.h"
#include "Dom/JsonValue.h"
struct FJsonSerializer { template <class C> static bool Deserialize(const TSharedRef<TJsonReader<C>>&, TSharedPtr<FJsonObject>&); template <class C> static bool Deserialize(const TSharedRef<TJsonReader<C>>&, TSharedPtr<FJsonValue>&); };
