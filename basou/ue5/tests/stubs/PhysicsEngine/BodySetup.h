// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "BodySetupCore.h"
#include "PhysicsEngine/AggregateGeom.h"

class UBodySetup : public UBodySetupCore
{
public:
	using Super = UBodySetupCore;
public:
	UBodySetup(const FObjectInitializer&);
	FKAggregateGeom AggGeom;
	void RemoveSimpleCollision();
	virtual void CreatePhysicsMeshes();
	virtual void InvalidatePhysicsData();
	UBodySetup();
	static UClass* StaticClass();
	ECollisionTraceFlag CollisionTraceFlag;
};
