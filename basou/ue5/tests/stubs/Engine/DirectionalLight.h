// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Engine/Light.h"
class UDirectionalLightComponent;

class ADirectionalLight : public ALight
{
public:
	using Super = ALight;
public:
	ADirectionalLight(const FObjectInitializer&);
	UDirectionalLightComponent * GetComponent() const;
	ADirectionalLight();
	static UClass* StaticClass();
protected:
	TObjectPtr< UDirectionalLightComponent > DirectionalLightComponent;
};
