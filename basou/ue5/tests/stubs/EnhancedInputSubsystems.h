#pragma once
#include "Subsystems/Subsystem.h"
class UInputMappingContext;
struct FModifyContextOptions {};
class UEnhancedInputLocalPlayerSubsystem : public USubsystem { public: static UClass* StaticClass(); virtual void AddMappingContext(const UInputMappingContext* MappingContext, int32 Priority, const FModifyContextOptions& Options = FModifyContextOptions()); };
