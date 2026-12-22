// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "Components/SceneComponent.h"
#include "GameFramework/Actor.h"

class USkyAtmosphereComponent : public USceneComponent
{
public:
	using Super = USceneComponent;
public:
	USkyAtmosphereComponent();
	static UClass* StaticClass();
};

class ASkyAtmosphere : public AActor
{
public:
	using Super = AActor;
public:
	ASkyAtmosphere(const FObjectInitializer&);
	USkyAtmosphereComponent * GetComponent() const;
	ASkyAtmosphere();
	static UClass* StaticClass();
protected:
	TObjectPtr< USkyAtmosphereComponent > SkyAtmosphereComponent;
};
