#pragma once
#include "CoreMinimal.h"
class FSubsystemCollectionBase { public: template <class T> T* InitializeDependency(); };
class USubsystem : public UObject { public: USubsystem(); static UClass* StaticClass(); virtual bool ShouldCreateSubsystem(UObject*) const; virtual void Initialize(FSubsystemCollectionBase&); virtual void Deinitialize(); };
