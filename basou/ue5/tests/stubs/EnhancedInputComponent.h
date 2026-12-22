#pragma once
#include "Components/InputComponent.h"
#include "InputAction.h"
#include "InputTriggers.h"
struct FEnhancedInputActionEventBinding {};
class UEnhancedInputComponent : public UInputComponent
{
public:
	static UClass* StaticClass();
	template <class U> FEnhancedInputActionEventBinding& BindAction(const UInputAction*, ETriggerEvent, U*, void (U::*)());
	template <class U> FEnhancedInputActionEventBinding& BindAction(const UInputAction*, ETriggerEvent, U*, void (U::*)(const FInputActionValue&));
	template <class U> FEnhancedInputActionEventBinding& BindAction(const UInputAction*, ETriggerEvent, U*, void (U::*)(const FInputActionInstance&));
};
