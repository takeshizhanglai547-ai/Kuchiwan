// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/SceneComponent.h"
#include "Engine/HitResult.h"
class AActor;
class UBodySetup;
class UMaterialInstanceDynamic;
class UMaterialInterface;
class USceneComponent;

class UPrimitiveComponent : public USceneComponent
{
public:
	using Super = USceneComponent;
public:
	FBoxSphereBounds Bounds; // USceneComponent
	TDynamicMulticast<UPrimitiveComponent*, AActor*, UPrimitiveComponent*, FVector, const FHitResult&> OnComponentHit;
	FVector GetCenterOfMass(FName BoneName) const;
	FVector GetPhysicsAngularVelocityInRadians(FName BoneName = FName{}) const;
	FVector GetPhysicsLinearVelocity(FName BoneName = FName{}) const;
	FVector GetPhysicsLinearVelocityAtPoint(FVector Point, FName BoneName = FName{}) const;
	void SetCastShadow(bool NewCastShadow);
	void SetCenterOfMass(FVector CenterOfMassOffset, FName BoneName = FName{});
	void SetPhysicsAngularVelocityInDegrees(FVector NewAngVel, bool bAddToCurrent = bool{}, FName BoneName = FName{});
	virtual void AddForce(FVector Force, FName BoneName = FName{}, bool bAccelChange = bool{});
	virtual void AddForceAtLocation(FVector Force, FVector Location, FName BoneName = FName{});
	virtual void AddImpulse(FVector Impulse, FName BoneName = FName{}, bool bVelChange = bool{});
	virtual void AddTorqueInRadians(FVector Torque, FName BoneName = FName{}, bool bAccelChange = bool{});
	virtual UMaterialInstanceDynamic * CreateAndSetMaterialInstanceDynamic(int32 ElementIndex);
	virtual UBodySetup * GetBodySetup() const;
	virtual void SetAllPhysicsLinearVelocity(FVector NewVel, bool bAddToCurrent = bool{});
	virtual void SetAngularDamping(float InDamping);
	virtual void SetCollisionEnabled(ECollisionEnabled::Type NewType);
	virtual void SetCollisionProfileName(FName InCollisionProfileName, bool bUpdateOverlaps = bool{});
	virtual void SetCollisionResponseToChannel(ECollisionChannel Channel, ECollisionResponse NewResponse);
	virtual void SetLinearDamping(float InDamping);
	virtual void SetMassOverrideInKg(FName BoneName, float MassInKg = float{}, bool bOverrideMass = bool{});
	virtual void SetMaterial(int32 ElementIndex, UMaterialInterface* Material);
	virtual void SetNotifyRigidBodyCollision(bool bNewNotifyRigidBodyCollision);
	virtual void SetPhysicsAngularVelocityInRadians(FVector NewAngVel, bool bAddToCurrent, FName BoneName);
	virtual void SetPhysicsLinearVelocity(FVector NewVel, bool bAddToCurrent = bool{}, FName BoneName = FName{});
	virtual void SetSimulatePhysics(bool bSimulate);
	virtual void BeginPlay();
	virtual UMaterialInterface * GetMaterial(int32 ElementIndex) const;
	virtual int32 GetNumMaterials() const;
	UPrimitiveComponent();
	static UClass* StaticClass();
};
