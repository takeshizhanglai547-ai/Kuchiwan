// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
class UBodySetup;
class UMaterialInterface;

class UStaticMesh : public UObject
{
public:
	using Super = UObject;
public:
	UStaticMesh(const FObjectInitializer&);
	void Build(bool bInSilent = bool{}, TArray< FText >* OutErrors = nullptr);
	void CreateBodySetup();
	UBodySetup * GetBodySetup() const;
	FBox GetBoundingBox() const;
	FBoxSphereBounds GetBounds() const;
	UMaterialInterface * GetMaterial(int32 MaterialIndex) const;
	void SetMaterial(int32 MaterialIndex, UMaterialInterface* NewMaterial);
	UStaticMesh();
	static UClass* StaticClass();
protected:
	TObjectPtr< UBodySetup > BodySetup;
};
