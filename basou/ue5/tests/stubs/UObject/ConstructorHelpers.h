#pragma once
#include "CoreMinimal.h"
struct ConstructorHelpers { template <class T> struct FObjectFinder { T* Object; FObjectFinder(const TCHAR*); bool Succeeded() const; }; template <class T> struct FClassFinder { TSubclassOf<T> Class; FClassFinder(const TCHAR*); bool Succeeded() const; }; };
