// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/ActorComponent.h"
#include "Engine/HitResult.h"
struct FAttachmentTransformRules;

class USceneComponent : public UActorComponent
{
public:
	using Super = UActorComponent;
public:
	USceneComponent(const FObjectInitializer&);
	FBoxSphereBounds Bounds;
	TEnumAsByte< EComponentMobility::Type > Mobility;
	const FBoxSphereBounds & GetBounds() const;
	FVector GetComponentLocation() const;
	const FTransform & GetComponentTransform() const;
	FVector GetRelativeLocation() const;
	void SetRelativeLocation(FVector NewLocation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetRelativeLocationAndRotation(FVector NewLocation, FRotator NewRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetRelativeLocationAndRotation(FVector NewLocation, const FQuat& NewRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetRelativeRotation(FRotator NewRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetRelativeRotation(const FQuat& NewRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetRelativeScale3D(FVector NewScale3D);
	void SetupAttachment(USceneComponent* InParent, FName InSocketName = FName{});
	void SetVisibility(bool bNewVisibility, bool bPropagateToChildren = bool{});
	void SetWorldLocation(FVector NewLocation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetWorldRotation(FRotator NewRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	void SetWorldRotation(const FQuat& NewRotation, bool bSweep = bool{}, FHitResult* OutSweepHitResult = nullptr, ETeleportType Teleport = ETeleportType{});
	virtual bool AttachToComponent(USceneComponent* InParent, const FAttachmentTransformRules& AttachmentRules, FName InSocketName = FName{});
	virtual FVector GetSocketLocation(FName InSocketName) const;
	virtual void SetMobility(EComponentMobility::Type NewMobility);
	virtual void EndPlay(EEndPlayReason::Type EndPlayReason);
	USceneComponent();
	static UClass* StaticClass();
};
