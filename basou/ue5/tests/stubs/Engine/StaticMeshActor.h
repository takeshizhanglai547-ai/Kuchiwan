// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Actor.h"
class UStaticMeshComponent;

class AStaticMeshActor : public AActor
{
public:
	using Super = AActor;
public:
	AStaticMeshActor(const FObjectInitializer&);
	UStaticMeshComponent * GetStaticMeshComponent() const;
	void SetMobility(EComponentMobility::Type InMobility);
	AStaticMeshActor();
	static UClass* StaticClass();
protected:
	TObjectPtr< UStaticMeshComponent > StaticMeshComponent;
};
