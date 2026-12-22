#pragma once

#include "CoreMinimal.h"
#include "GameFramework/PlayerController.h"
#include "InputActionValue.h"
#include "InputCoreTypes.h"
#include "BasouPlayerController.generated.h"

class ABasouPlayer;
class UInputAction;
class UInputMappingContext;
struct FInputActionInstance;

/** 入力の受け口。Enhanced Input の「操作」と「キー割り当て」を、素材を作らず C++ だけで組み立てる */
UCLASS()
class BASOU_API ABasouPlayerController : public APlayerController
{
	GENERATED_BODY()
public:
	ABasouPlayerController();
	virtual void BeginPlay() override;
	virtual void SetupInputComponent() override;
	virtual void PlayerTick(float DeltaTime) override;

private:
	enum class EAct : uint8
	{
		Jump, Sprint, Interact, Enter, Attack, Aim, Crouch, Dodge, Horn, Taunt, Reload, Drop, WeaponNext, WeaponPrev,
		Slot1, Slot2, Slot3, Slot4, Slot5, Slot6, Slot7, Slot8, Pause, Map, Phone, Items, Kiyo, Confirm, Back, COUNT
	};
	void BuildInput();
	UInputAction* MakeButton(EAct A);
	void OnMove(const FInputActionValue& Value);
	void OnMoveEnd(const FInputActionValue& Value);
	void OnLook(const FInputActionValue& Value);
	void OnStick(const FInputActionValue& Value);
	void OnButton(const FInputActionInstance& Instance);
	void OnButtonUp(const FInputActionInstance& Instance);
	void Press(EAct A);
	void Unpress(EAct A);
	ABasouPlayer* Ume() const;
	EAct ActOf(const UInputAction* A) const;

	UPROPERTY() TObjectPtr<UInputMappingContext> Context;
	UPROPERTY() TObjectPtr<UInputAction> MoveAction;
	UPROPERTY() TObjectPtr<UInputAction> LookAction;
	UPROPERTY() TObjectPtr<UInputAction> StickAction;
	UPROPERTY() TArray<TObjectPtr<UInputAction>> Buttons;
	FVector2D LastMove = FVector2D::ZeroVector;
	FIntPoint LastStep = FIntPoint::ZeroValue;
	float RepeatTime = 0.f;
	double AutoSaveTime = 0.0;
};
