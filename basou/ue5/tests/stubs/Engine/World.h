// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Engine/HitResult.h"
class AActor;
class AGameModeBase;
class APawn;
struct FCollisionObjectQueryParams;
class UGameInstance;
class ULayer;
class ULevel;

struct FActorSpawnParameters
{
public:
	FActorSpawnParameters();
	FName Name;
	AActor * Owner;
	ESpawnActorCollisionHandlingMethod SpawnCollisionHandlingOverride;
};

class UWorld : public UObject
{
public:
	using Super = UObject;
public:
	UWorld(const FObjectInitializer&);
	TArray< TObjectPtr< ULayer > > Layers;
	void BeginPlay();
	bool EndPlay(EEndPlayReason::Type EndPlayReason);
	AGameModeBase * GetAuthGameMode() const;
	template <class T> T * GetAuthGameMode() const;
	float GetDeltaSeconds() const;
	UGameInstance * GetGameInstance() const;
	template <class T> T * GetGameInstance() const;
	ULevel * GetLevel(int32 InLevelIndex) const;
	template <class TSubsystemClass> TSubsystemClass * GetSubsystem() const;
	double GetTimeSeconds() const;
	bool IsInitialized() const;
	bool LineTraceSingleByChannel(FHitResult& OutHit, const FVector& Start, const FVector& End, ECollisionChannel TraceChannel, const FCollisionQueryParams& Params = FCollisionQueryParams(), const FCollisionResponseParams& ResponseParam = FCollisionResponseParams()) const;
	bool LineTraceSingleByObjectType(FHitResult& OutHit, const FVector& Start, const FVector& End, const FCollisionObjectQueryParams& ObjectQueryParams, const FCollisionQueryParams& Params = FCollisionQueryParams()) const;
	bool OverlapBlockingTestByChannel(const FVector& Pos, const FQuat& Rot, ECollisionChannel TraceChannel, const FCollisionShape& CollisionShape, const FCollisionQueryParams& Params = FCollisionQueryParams(), const FCollisionResponseParams& ResponseParam = FCollisionResponseParams()) const;
	template <class T> T * SpawnActor(UClass* Class, FVector const& Location, FRotator const& Rotation, const FActorSpawnParameters& SpawnParameters = FActorSpawnParameters());
	AActor * SpawnActor(UClass* InClass, FVector const* Location, FRotator const* Rotation, const FActorSpawnParameters& SpawnParameters = FActorSpawnParameters());
	template <class T> T * SpawnActor(const FActorSpawnParameters& SpawnParameters = FActorSpawnParameters());
	template <class T> T * SpawnActor(UClass* Class, const FActorSpawnParameters& SpawnParameters = FActorSpawnParameters());
	AActor * SpawnActor(UClass* Class, FTransform const* Transform, const FActorSpawnParameters& SpawnParameters = FActorSpawnParameters());
	template <class T> T * SpawnActor(UClass* Class, FTransform const& Transform, const FActorSpawnParameters& SpawnParameters = FActorSpawnParameters());
	template <class T> T * SpawnActor(FVector const& Location, FRotator const& Rotation, const FActorSpawnParameters& SpawnParameters = FActorSpawnParameters());
	template <class T> T * SpawnActorDeferred(UClass* Class, FTransform const& Transform, AActor* Owner = nullptr, APawn* Instigator = nullptr, ESpawnActorCollisionHandlingMethod CollisionHandlingOverride = ESpawnActorCollisionHandlingMethod{}, ESpawnActorScaleMethod TransformScaleMethod = ESpawnActorScaleMethod{});
	bool SweepMultiByObjectType(TArray< FHitResult >& OutHits, const FVector& Start, const FVector& End, const FQuat& Rot, const FCollisionObjectQueryParams& ObjectQueryParams, const FCollisionShape& CollisionShape, const FCollisionQueryParams& Params = FCollisionQueryParams()) const;
	bool SweepSingleByChannel(FHitResult& OutHit, const FVector& Start, const FVector& End, const FQuat& Rot, ECollisionChannel TraceChannel, const FCollisionShape& CollisionShape, const FCollisionQueryParams& Params = FCollisionQueryParams(), const FCollisionResponseParams& ResponseParam = FCollisionResponseParams()) const;
	bool SweepSingleByObjectType(FHitResult& OutHit, const FVector& Start, const FVector& End, const FQuat& Rot, const FCollisionObjectQueryParams& ObjectQueryParams, const FCollisionShape& CollisionShape, const FCollisionQueryParams& Params = FCollisionQueryParams()) const;
	void Tick(ELevelTick TickType, float DeltaSeconds);
	virtual UWorld * GetWorld() const;
	UWorld();
	static UClass* StaticClass();
};
