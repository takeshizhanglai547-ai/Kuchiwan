// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Controller.h"
class AActor;
class AHUD;
class APlayerCameraManager;
class UDamageType;
class ULocalPlayer;

class APlayerController : public AController
{
public:
	using Super = AController;
public:
	APlayerController(const FObjectInitializer&);
	uint32 bShowMouseCursor;
	TObjectPtr< APlayerCameraManager > PlayerCameraManager;
	AHUD * GetHUD() const;
	template <class T> T * GetHUD() const;
	ULocalPlayer * GetLocalPlayer() const;
	virtual void Camera(FName NewMode);
	virtual void Pause();
	virtual void PlayerTick(float DeltaTime);
	virtual void SetInputMode(const FInputModeDataBase& InData);
	virtual void SetViewTargetWithBlend(AActor* NewViewTarget, float BlendTime = float{}, EViewTargetBlendFunction BlendFunc = EViewTargetBlendFunction{}, float BlendExp = float{}, bool bLockOutgoing = bool{});
	virtual void EndPlay(const EEndPlayReason::Type EndPlayReason);
	virtual void FellOutOfWorld(const UDamageType& dmgType);
	virtual void Reset();
	virtual void BeginPlay();
	APlayerController();
	static UClass* StaticClass();
protected:
	virtual void SetupInputComponent();
};
struct FInputModeGameOnly : FInputModeDataBase {};
