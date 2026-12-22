#pragma once
#include "CoreMinimal.h"
struct FMovementProperties { uint8 bCanCrouch : 1; uint8 bCanJump : 1; uint8 bCanWalk : 1; uint8 bCanSwim : 1; uint8 bCanFly : 1; };
struct FNavAgentProperties : FMovementProperties { float AgentRadius, AgentHeight; };
