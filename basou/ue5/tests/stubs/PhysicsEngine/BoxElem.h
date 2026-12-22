// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "PhysicsEngine/ShapeElem.h"

struct FKBoxElem : public FKShapeElem
{
public:
	FKBoxElem();
	FKBoxElem(float s);
	FKBoxElem(float InX, float InY, float InZ);
	FVector Center;
	FRotator Rotation;
	float X;
	float Y;
	float Z;
};
