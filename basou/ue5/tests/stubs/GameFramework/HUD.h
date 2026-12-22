// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"
#include "GameFramework/Actor.h"
class APlayerController;
class UCanvas;

class AHUD : public AActor
{
public:
	using Super = AActor;
public:
	TObjectPtr<UCanvas> Canvas; // 5.9のページに載らない（HUD.h の protected メンバー）
	AHUD(const FObjectInitializer&);
	APlayerController * GetOwningPlayerController() const;
	FVector Project(FVector Location, bool bClampToZeroPlane = bool{}) const;
	virtual void DrawHUD();
	AHUD();
	static UClass* StaticClass();
};
