#pragma once

#include "CoreMinimal.h"
#include "Kismet/BlueprintFunctionLibrary.h"
#include "BasouBuildLibrary.generated.h"

class UStaticMesh;

/** 村づくりスクリプト(basou_build.py)が使う補助。Pythonからは触れない当たり判定の細部を設定する */
UCLASS()
class BASOU_API UBasouBuildLibrary : public UBlueprintFunctionLibrary
{
	GENERATED_BODY()
public:
	/** 箱の当たり判定を入れ替える。Centers/HalfExtents は cm（モデル座標）、Yaws は度。3つとも同じ数にする */
	UFUNCTION(BlueprintCallable, Category = "Basou|Build")
	static bool SetBoxCollision(UStaticMesh* Mesh, const TArray<FVector>& Centers, const TArray<FVector>& HalfExtents, const TArray<float>& Yaws);

	/** 見た目の三角形をそのまま当たり判定に使う（地面・道・階段） */
	UFUNCTION(BlueprintCallable, Category = "Basou|Build")
	static bool SetMeshCollision(UStaticMesh* Mesh);

	/** 当たり判定なし */
	UFUNCTION(BlueprintCallable, Category = "Basou|Build")
	static bool ClearCollision(UStaticMesh* Mesh);

	/** 取り込み後の大きさ（cm、中心からの半分）。向きの検算に使う */
	UFUNCTION(BlueprintPure, Category = "Basou|Build")
	static FVector GetMeshExtent(UStaticMesh* Mesh, FVector& OutCenter);
};
