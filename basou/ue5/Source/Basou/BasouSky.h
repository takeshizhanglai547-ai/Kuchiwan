#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouSky.generated.h"

class UDirectionalLightComponent;
class USkyLightComponent;
class UExponentialHeightFogComponent;
class UInstancedStaticMeshComponent;

UENUM(BlueprintType)
enum class EBasouWeather : uint8 { Clear, Cloudy, Rain, Fog };

/** 1日24分で回る太陽と月、天気。マップに置かれた太陽光・空・霧を見つけて動かす。無ければ自分で作る */
UCLASS()
class BASOU_API ABasouSky : public AActor
{
	GENERATED_BODY()
public:
	ABasouSky();
	virtual void BeginPlay() override;
	virtual void Tick(float DeltaSeconds) override;

	float GetHour() const { return Hour; }
	int32 GetDay() const { return Day; }
	void SetTime(float InHour, int32 InDay = -1);
	bool IsNight() const { return Hour < 5.3f || Hour > 18.6f; }
	/** 0=夜 .. 1=昼 */
	float Daylight() const;
	EBasouWeather GetWeather() const { return Weather; }
	void SetWeather(EBasouWeather W) { Weather = W; WeatherTime = 300.f; }
	void SetWeatherByName(const FString& Name);
	bool IsRaining() const { return RainAmount > 0.4f; }
	/** 雨の強さ 0..1（なめらかに変わる） */
	float GetRain() const { return RainAmount; }
	/** 実時間1秒で進むゲーム内の分 */
	float MinutesPerSecond = 1.f;

private:
	void Apply();
	void UpdateRain(float DeltaSeconds);
	UPROPERTY() TObjectPtr<UDirectionalLightComponent> Sun;
	UPROPERTY() TObjectPtr<USkyLightComponent> Sky;
	UPROPERTY() TObjectPtr<UExponentialHeightFogComponent> Fog;
	UPROPERTY(VisibleAnywhere, Category = "Basou") TObjectPtr<UInstancedStaticMeshComponent> Rain;
	TArray<FVector> Drops;
	float Hour = 9.f;
	int32 Day = 1;
	EBasouWeather Weather = EBasouWeather::Clear;
	float WeatherTime = 240.f;
	float CloudAmount = 0.f;
	float RainAmount = 0.f;
	float FogAmount = 0.f;
	FRandomStream Rng;
};
