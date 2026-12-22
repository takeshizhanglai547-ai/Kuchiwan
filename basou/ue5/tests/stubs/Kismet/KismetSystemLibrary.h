// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Kismet/BlueprintFunctionLibrary.h"
class APlayerController;

class UKismetSystemLibrary : public UBlueprintFunctionLibrary
{
public:
	using Super = UBlueprintFunctionLibrary;
public:
	UKismetSystemLibrary(const FObjectInitializer&);
	static void DrawDebugLine(const UObject* WorldContextObject, const FVector LineStart, const FVector LineEnd, FLinearColor LineColor, float Duration = float{}, float Thickness = float{}, EDrawDebugSceneDepthPriorityGroup DepthPriority = EDrawDebugSceneDepthPriorityGroup{});
	static bool IsValid(const UObject* Object);
	static void QuitGame(const UObject* WorldContextObject, APlayerController* SpecificPlayer, TEnumAsByte< EQuitPreference::Type > QuitPreference, bool bIgnorePlatformRestrictions);
	UKismetSystemLibrary();
	static UClass* StaticClass();
};
