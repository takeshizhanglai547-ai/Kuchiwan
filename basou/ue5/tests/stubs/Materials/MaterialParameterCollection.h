// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"

class UMaterialParameterCollection : public UObject
{
public:
	using Super = UObject;
public:
	UMaterialParameterCollection(const FObjectInitializer&);
	int32 GetScalarParameterIndexByName(FName ParameterName) const;
	int32 GetVectorParameterIndexByName(FName ParameterName) const;
	UMaterialParameterCollection();
	static UClass* StaticClass();
protected:
	TObjectPtr< UMaterialParameterCollection > Base;
};
