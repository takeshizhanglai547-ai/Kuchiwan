// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/SkinnedMeshComponent.h"
class UAnimInstance;
class UBodySetup;
class USkeletalMesh;

class USkeletalMeshComponent : public USkinnedMeshComponent
{
public:
	using Super = USkinnedMeshComponent;
public:
	USkeletalMeshComponent(const FObjectInitializer&);
	TObjectPtr< UBodySetup > BodySetup;
	void CreateBodySetup();
	UAnimInstance * GetAnimInstance() const;
	USkeletalMesh * GetSkeletalMeshAsset() const;
	bool IsPlaying() const;
	void Play(bool bLooping);
	void Stop();
	virtual void SetAnimInstanceClass(UClass* NewClass);
	virtual void SetSkeletalMesh(USkeletalMesh* NewMesh, bool bReinitPose = bool{});
	virtual UBodySetup * GetBodySetup() const;
	virtual void SetAllPhysicsLinearVelocity(FVector NewVel, bool bAddToCurrent = bool{});
	virtual void SetNotifyRigidBodyCollision(bool bNewNotifyRigidBodyCollision);
	virtual void SetSimulatePhysics(bool bSimulate);
	virtual void BeginPlay();
	USkeletalMeshComponent();
	static UClass* StaticClass();
};
