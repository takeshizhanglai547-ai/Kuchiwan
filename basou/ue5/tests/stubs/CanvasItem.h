// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Fonts/SlateFontInfo.h"
class FTexture;
class UFont;

class FCanvasItem
{
public:
	ESimpleElementBlendMode BlendMode;
	virtual void SetColor(const FLinearColor& InColor);
	FCanvasItem();
};

struct FCanvasTextItemBase : public FCanvasItem
{
public:
	float Depth;
	FVector2D Scale;
	virtual void SetColor(const FLinearColor& InColor);
	FCanvasTextItemBase();
};

class FCanvasTileItem : public FCanvasItem
{
public:
	FCanvasTileItem(const FVector2D& InPosition, const FTexture* InTexture, const FLinearColor& InColor);
	FCanvasTileItem(const FVector2D& InPosition, const FVector2D& InSize, const FLinearColor& InColor);
	FCanvasTileItem(const FVector2D& InPosition, const FTexture* InTexture, const FVector2D& InSize, const FLinearColor& InColor);
	FCanvasTileItem(const FVector2D& InPosition, const FTexture* InTexture, const FVector2D& InUV0, const FVector2D& InUV1, const FLinearColor& InColor);
	FCanvasTileItem(const FVector2D& InPosition, const FTexture* InTexture, const FVector2D& InSize, const FVector2D& InUV0, const FVector2D& InUV1, const FLinearColor& InColor);
	FRotator Rotation;
	FVector2D Size;
	float Z;
	FCanvasTileItem();
};

class FCanvasTriangleItem : public FCanvasItem
{
public:
	FCanvasTriangleItem(FCanvasUVTri InSingleTri, const FTexture* InTexture);
	FCanvasTriangleItem(const TArray< FCanvasUVTri >& InTriangleList, const FTexture* InTexture);
	FCanvasTriangleItem(const FVector2D& InPointA, const FVector2D& InPointB, const FVector2D& InPointC, const FTexture* InTexture);
	FCanvasTriangleItem(const FVector2D& InPointA, const FVector2D& InPointB, const FVector2D& InPointC, const FVector2D& InTexCoordPointA, const FVector2D& InTexCoordPointB, const FVector2D& InTexCoordPointC, const FTexture* InTexture);
	virtual void SetColor(const FLinearColor& InColor);
	FCanvasTriangleItem();
};

class FCanvasTextItem : public FCanvasTextItemBase
{
public:
	FCanvasTextItem(const FVector2D& InPosition, const FText& InText, const UFont* InFont, const FLinearColor& InColor);
	FCanvasTextItem(const FVector2D& InPosition, const FText& InText, const FSlateFontInfo& InFontInfo, const FLinearColor& InColor);
	FText Text;
	FCanvasTextItem();
};
