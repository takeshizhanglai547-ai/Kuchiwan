// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
struct FCanvas;
class FCanvasItem;
struct FSceneView;

class UCanvas : public UObject
{
public:
	using Super = UObject;
public:
	FCanvas * Canvas;
	float ClipX;
	float ClipY;
	void DrawItem(FCanvasItem& Item, float X, float Y);
	void DrawItem(FCanvasItem& Item, const FVector2D& InPosition);
	void DrawItem(FCanvasItem& Item);
	void GetCenter(float& outX, float& outY) const;
	void GetCenter(double& outX, double& outY) const;
	void Init(int32 InSizeX, int32 InSizeY, FSceneView* InSceneView, FCanvas* InCanvas);
	FVector Project(FVector Location, bool bClampToZeroPlane = bool{}) const;
	void Update();
	virtual void Reset(bool bKeepOrigin = bool{});
	UCanvas();
	static UClass* StaticClass();
};
