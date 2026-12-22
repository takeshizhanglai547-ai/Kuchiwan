// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Kismet/BlueprintFunctionLibrary.h"
class AActor;
class APawn;
class APlayerCameraManager;
class APlayerController;
class UGameInstance;
class UInitialActiveSoundParams;
class USaveGame;
class USoundAttenuation;
class USoundBase;
class USoundConcurrency;

class UGameplayStatics : public UBlueprintFunctionLibrary
{
public:
	using Super = UBlueprintFunctionLibrary;
public:
	UGameplayStatics(const FObjectInitializer&);
	static bool DoesSaveGameExist(const FString& SlotName, const int32 UserIndex);
	static AActor * FinishSpawningActor(AActor* Actor, const FTransform& SpawnTransform, ESpawnActorScaleMethod TransformScaleMethod = ESpawnActorScaleMethod{});
	static FString GetCurrentLevelName(const UObject* WorldContextObject, bool bRemovePrefixString = bool{});
	static UGameInstance * GetGameInstance(const UObject* WorldContextObject);
	static APlayerCameraManager * GetPlayerCameraManager(const UObject* WorldContextObject, int32 PlayerIndex);
	static APlayerController * GetPlayerController(const UObject* WorldContextObject, int32 PlayerIndex);
	static APawn * GetPlayerPawn(const UObject* WorldContextObject, int32 PlayerIndex);
	static double GetTimeSeconds(const UObject* WorldContextObject);
	static USaveGame * LoadGameFromSlot(const FString& SlotName, const int32 UserIndex);
	static void OpenLevel(const UObject* WorldContextObject, FName LevelName, bool bAbsolute = bool{}, FString Options = FString{});
	static void PlaySound2D(const UObject* WorldContextObject, USoundBase* Sound, float VolumeMultiplier = float{}, float PitchMultiplier = float{}, float StartTime = float{}, USoundConcurrency* ConcurrencySettings = nullptr, const AActor* OwningActor = nullptr, bool bIsUISound = bool{});
	static void PlaySoundAtLocation(const UObject* WorldContextObject, USoundBase* Sound, FVector Location, float VolumeMultiplier = float{}, float PitchMultiplier = float{}, float StartTime = float{}, USoundAttenuation* AttenuationSettings = nullptr, USoundConcurrency* ConcurrencySettings = nullptr, const UInitialActiveSoundParams* InitialParams = nullptr);
	static void PlaySoundAtLocation(const UObject* WorldContextObject, USoundBase* Sound, FVector Location, FRotator Rotation, float VolumeMultiplier, float PitchMultiplier = float{}, float StartTime = float{}, USoundAttenuation* AttenuationSettings = nullptr, USoundConcurrency* ConcurrencySettings = nullptr, const AActor* OwningActor = nullptr, const UInitialActiveSoundParams* InitialParams = nullptr);
	static bool SaveGameToSlot(USaveGame* SaveGameObject, const FString& SlotName, const int32 UserIndex);
	static bool SetGamePaused(const UObject* WorldContextObject, bool bPaused);
	UGameplayStatics();
	static UClass* StaticClass();
};
