#pragma once
#include "CoreMinimal.h"
struct FFileHelper { static bool LoadFileToString(FString& Result, const TCHAR* Filename, uint32 = 0, uint32 = 0); static bool LoadFileToArray(TArray<uint8>& Result, const TCHAR* Filename, uint32 = 0); };
