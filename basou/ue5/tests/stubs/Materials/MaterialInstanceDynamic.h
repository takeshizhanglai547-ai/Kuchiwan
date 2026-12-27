// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Materials/MaterialInterface.h"
class UMaterialInterface;

class UMaterialInstanceDynamic : public UMaterialInterface
{
public:
	using Super = UMaterialInterface;
public:
	UMaterialInstanceDynamic(const FObjectInitializer&);
	void SetScalarParameterValue(FName ParameterName, float Value);
	void SetVectorParameterValue(FName ParameterName, FLinearColor Value);
	void SetVectorParameterValue(FName ParameterName, const FVector& Value);
	void SetVectorParameterValue(FName ParameterName, const FVector4& Value);
	static UMaterialInstanceDynamic * Create(UMaterialInterface* ParentMaterial, UObject* InOuter, FName Name = FName{});
	UMaterialInstanceDynamic();
	static UClass* StaticClass();
};
