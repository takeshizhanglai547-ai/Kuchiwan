#pragma once
#include "EngineEnums.h"
template <class T> class TActorIterator { public: explicit TActorIterator(const UWorld*, TSubclassOf<T> = T::StaticClass(), EActorIteratorFlags = EActorIteratorFlags::OnlyActiveLevels); TActorIterator& operator++(); T* operator*() const; T* operator->() const; explicit operator bool() const; };
