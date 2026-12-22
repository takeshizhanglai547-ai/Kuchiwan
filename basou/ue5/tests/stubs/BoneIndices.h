#pragma once
#include "CoreMinimal.h"
struct FMeshPoseBoneIndex { explicit FMeshPoseBoneIndex(int32); int32 GetInt() const; };
struct FCompactPoseBoneIndex { explicit FCompactPoseBoneIndex(int32); int32 GetInt() const; bool operator==(const FCompactPoseBoneIndex&) const; };
