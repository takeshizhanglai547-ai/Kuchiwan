// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/StaticMeshComponent.h"

class UInstancedStaticMeshComponent : public UStaticMeshComponent
{
public:
	using Super = UStaticMeshComponent;
public:
	UInstancedStaticMeshComponent(const FObjectInitializer&);
	int32 GetInstanceCount() const;
	bool GetInstanceTransform(int32 InstanceIndex, FTransform& OutInstanceTransform, bool bWorldSpace = bool{}) const;
	void SetCullDistances(int32 StartCullDistance, int32 EndCullDistance);
	void SetRemoveSwap();
	virtual TArray< int32 > AddInstances(const TArray< FTransform >& InstanceTransforms, bool bShouldReturnIndices, bool bWorldSpace = bool{}, bool bUpdateNavigation = bool{});
	virtual void ClearInstances();
	virtual bool RemoveInstance(int32 InstanceIndex);
	virtual bool UpdateInstanceTransform(int32 InstanceIndex, const FTransform& NewInstanceTransform, bool bWorldSpace = bool{}, bool bMarkRenderStateDirty = bool{}, bool bTeleport = bool{});
	UInstancedStaticMeshComponent();
	static UClass* StaticClass();
};
