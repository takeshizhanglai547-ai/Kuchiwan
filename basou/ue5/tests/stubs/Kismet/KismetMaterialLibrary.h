// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Kismet/BlueprintFunctionLibrary.h"
class UMaterialParameterCollection;

class UKismetMaterialLibrary : public UBlueprintFunctionLibrary
{
public:
	using Super = UBlueprintFunctionLibrary;
public:
	static void SetScalarParameterValue(UObject* WorldContextObject, UMaterialParameterCollection* Collection, FName ParameterName, float ParameterValue);
	static void SetVectorParameterValue(UObject* WorldContextObject, UMaterialParameterCollection* Collection, FName ParameterName, const FLinearColor& ParameterValue);
	UKismetMaterialLibrary();
	static UClass* StaticClass();
};
