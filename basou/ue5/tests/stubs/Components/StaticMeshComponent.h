// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/MeshComponent.h"
class UBodySetup;
class UMaterialInterface;
class UStaticMesh;

class UStaticMeshComponent : public UMeshComponent
{
public:
	using Super = UMeshComponent;
public:
	UStaticMeshComponent(const FObjectInitializer&);
	TObjectPtr< UStaticMesh > GetStaticMesh() const;
	virtual bool SetStaticMesh(UStaticMesh* NewMesh);
	virtual UBodySetup * GetBodySetup() const;
	virtual void SetCollisionProfileName(FName InCollisionProfileName, bool bUpdateOverlaps = bool{});
	virtual UMaterialInterface * GetMaterial(int32 ElementIndex) const;
	virtual int32 GetNumMaterials() const;
	virtual void BeginPlay();
	UStaticMeshComponent();
	static UClass* StaticClass();
protected:
	TObjectPtr< UStaticMesh > StaticMesh;
};
