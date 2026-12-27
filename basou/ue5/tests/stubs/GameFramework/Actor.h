// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Engine/HitResult.h"
struct FAttachmentTransformRules;
struct FDetachmentTransformRules;
class UDamageType;
class UGameInstance;
class UInputComponent;
class ULevel;
class USceneComponent;
class UWorld;

class AActor : public UObject
{
public:
	using Super = UObject;
public:
	TObjectPtr<USceneComponent> RootComponent;
	AActor();
	AActor(const FObjectInitializer&);
	TObjectPtr< UInputComponent > InputComponent;
	TArray< FName > Layers;
	TObjectPtr< AActor > Owner;
	FActorTickFunction PrimaryActorTick;
	TArray< FName > Tags;
	void AddActorLocalRotation(const FQuat& DeltaRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void AddActorLocalRotation(FRotator DeltaRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void AddActorWorldOffset(FVector DeltaLocation, bool bSweep, FHitResult* OutSweepHitResult, ETeleportType Teleport);
	bool AttachToActor(AActor* ParentActor, const FAttachmentTransformRules& AttachmentRules, FName SocketName = FName{});
	bool AttachToComponent(USceneComponent* Parent, const FAttachmentTransformRules& AttachmentRules, FName SocketName = FName{});
	bool Destroy(bool bNetForce = bool{}, bool bShouldModifyLevel = bool{});
	void DetachFromActor(const FDetachmentTransformRules& DetachmentRules);
	FVector GetActorForwardVector() const;
	FVector GetActorLocation() const;
	FVector GetActorRightVector() const;
	FRotator GetActorRotation() const;
	const FTransform & GetActorTransform() const;
	FVector GetActorUpVector() const;
	template <class T> T * GetGameInstance() const;
	UGameInstance * GetGameInstance() const;
	ULevel * GetLevel() const;
	bool HasActorBegunPlay() const;
	bool IsActorBeingDestroyed() const;
	bool IsHidden() const;
	void SetActorEnableCollision(bool bNewActorEnableCollision);
	bool SetActorLocation(const FVector& NewLocation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	bool SetActorLocationAndRotation(FVector NewLocation, const FQuat& NewRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	bool SetActorLocationAndRotation(FVector NewLocation, FRotator NewRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetActorRelativeLocation(FVector NewRelativeLocation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetActorRelativeRotation(const FQuat& NewRelativeRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetActorRelativeRotation(FRotator NewRelativeRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	bool SetActorRotation(FRotator NewRotation, ETeleportType Teleport = ETeleportType{});
	bool SetActorRotation(const FQuat& NewRotation, ETeleportType Teleport = ETeleportType{});
	void SetActorScale3D(FVector NewScale3D);
	void SetActorTickInterval(float TickInterval);
	virtual void FellOutOfWorld(const UDamageType& dmgType);
	virtual FVector GetVelocity() const;
	virtual UWorld * GetWorld() const;
	virtual void Reset();
	virtual void SetActorHiddenInGame(bool bNewHidden);
	virtual void SetActorTickEnabled(bool bEnabled);
	virtual void SetLifeSpan(float InLifespan);
	virtual void Tick(float DeltaSeconds);
	virtual bool Modify(bool bAlwaysMarkDirty = bool{});
	static UClass* StaticClass();
protected:
	virtual void BeginPlay();
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
};
