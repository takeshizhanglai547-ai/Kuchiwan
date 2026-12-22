// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/PrimitiveComponent.h"
class UMaterialInterface;

class UMeshComponent : public UPrimitiveComponent
{
public:
	using Super = UPrimitiveComponent;
public:
	virtual void SetMaterial(int32 ElementIndex, UMaterialInterface* Material);
	virtual void BeginPlay();
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
	virtual UMaterialInterface * GetMaterial(int32 ElementIndex) const;
	virtual int32 GetNumMaterials() const;
	UMeshComponent();
	static UClass* StaticClass();
};
