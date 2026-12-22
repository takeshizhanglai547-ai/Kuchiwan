#pragma once

#include "CoreMinimal.h"
#include "BasouTypes.generated.h"

class AActor;

/** ウェブ版と同じ座標（メートル・Y上・+X東・+Z南）と、UEの座標（cm・Z上）の変換。
 *  glTF(x,y,z) → UE(X=x*100, Y=z*100, Z=y*100)。向き h（前=(sin h, 0, cos h)）→ UEのYaw = 90 - h(度)。 */
namespace BasouMath
{
	inline FVector ToUE(double X, double Y, double Z) { return FVector(X * 100.0, Z * 100.0, Y * 100.0); }
	inline double HeadingToYaw(double HeadingRad) { return 90.0 - FMath::RadiansToDegrees(HeadingRad); }
	/** メッシュの「前」はUEでは +Y。部品だけを直接置くときの Yaw */
	inline double HeadingToMeshYaw(double HeadingRad) { return -FMath::RadiansToDegrees(HeadingRad); }
	inline FVector YawDir(double YawDeg) { const double R = FMath::DegreesToRadians(YawDeg); return FVector(FMath::Cos(R), FMath::Sin(R), 0.0); }
	inline double YawOf(const FVector& Dir) { return FMath::RadiansToDegrees(FMath::Atan2(Dir.Y, Dir.X)); }
}

UENUM(BlueprintType)
enum class EBasouHitType : uint8
{
	Blunt, Shot, Blast, Vehicle, Fall, Bite
};

/** 1回の攻撃や衝突の情報 */
USTRUCT(BlueprintType)
struct FBasouHit
{
	GENERATED_BODY()

	UPROPERTY() float Damage = 10.f;
	/** 押される向き（長さ1） */
	UPROPERTY() FVector Dir = FVector::ForwardVector;
	/** 飛ばされる速さ cm/s */
	UPROPERTY() float Force = 200.f;
	UPROPERTY() FVector Point = FVector::ZeroVector;
	UPROPERTY() TObjectPtr<AActor> From = nullptr;
	UPROPERTY() FName Weapon = NAME_None;
	UPROPERTY() EBasouHitType Type = EBasouHitType::Blunt;
};

UENUM(BlueprintType)
enum class EBasouNpcMode : uint8
{
	Idle, Wander, Routine, Sit, Work, Flee, Cower, Attack, Follow, Guard, Pursue, Call, GoTo
};

/** 地図やマーカー表示に使う */
struct FBasouMarker
{
	FName Id;
	FVector Pos = FVector::ZeroVector;
	FLinearColor Color = FLinearColor(1.f, 0.75f, 0.1f);
	FString Label;
	bool bWorldBeam = true;
};
