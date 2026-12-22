#pragma once
#include "Dom/JsonObject.h"
template <class C> class TJsonReader { };
template <class C = TCHAR> struct TJsonReaderFactory { static TSharedRef<TJsonReader<C>> Create(const FString&); static TSharedRef<TJsonReader<C>> Create(FString&&); };
