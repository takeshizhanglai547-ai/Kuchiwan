#pragma once
#include "EngineEnums.h"
void DrawDebugLine(const UWorld*, FVector const&, FVector const&, FColor const&, bool = false, float = -1.f, uint8 = 0, float = 0.f);
void DrawDebugSphere(const UWorld*, FVector const&, float, int32, FColor const&, bool = false, float = -1.f, uint8 = 0, float = 0.f);
