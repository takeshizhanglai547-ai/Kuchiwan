#pragma once
#include "CoreMinimal.h"
enum class EInputActionValueType : uint8 { Boolean, Axis1D, Axis2D, Axis3D };
struct FInputActionValue { FInputActionValue(); explicit FInputActionValue(bool); template <class T> T Get() const; EInputActionValueType GetValueType() const; };
