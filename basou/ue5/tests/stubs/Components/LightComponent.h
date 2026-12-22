// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/LightComponentBase.h"
class UMaterialInterface;

class ULightComponent : public ULightComponentBase
{
public:
	using Super = ULightComponentBase;
public:
	void SetIntensity(float NewIntensity);
	void SetLightColor(FLinearColor NewLightColor, bool bSRGB = bool{});
	virtual FBox GetBoundingBox() const;
	virtual UMaterialInterface * GetMaterial(int32 ElementIndex) const;
	virtual int32 GetNumMaterials() const;
	virtual void SetMaterial(int32 ElementIndex, UMaterialInterface* InMaterial);
	ULightComponent();
	static UClass* StaticClass();
};
