#include "BasouSky.h"
#include "Basou.h"
#include "BasouData.h"
#include "BasouGameMode.h"
#include "Camera/PlayerCameraManager.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/SkyLight.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "EngineUtils.h"
#include "Kismet/GameplayStatics.h"
#include "Materials/MaterialInterface.h"

ABasouSky::ABasouSky()
{
	PrimaryActorTick.bCanEverTick = true;
	Rain = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("Rain"));
	RootComponent = Rain;
	Rain->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Rain->SetCastShadow(false);
	Rain->SetMobility(EComponentMobility::Movable);
}

void ABasouSky::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(20);
	UWorld* W = GetWorld();
	for (TActorIterator<ADirectionalLight> It(W); It; ++It)
	{
		Sun = Cast<UDirectionalLightComponent>(It->GetLightComponent());
		break;
	}
	if (!Sun)
	{
		UE_LOG(LogBasou, Warning, TEXT("マップに太陽光がありません。その場で空と光を作ります（SETUP_WINDOWS.bat の「村づくり」がまだの可能性があります）。"));
		ADirectionalLight* L = W->SpawnActor<ADirectionalLight>();
		if (L)
		{
			L->SetMobility(EComponentMobility::Movable);
			Sun = Cast<UDirectionalLightComponent>(L->GetLightComponent());
			if (Sun) { Sun->SetAtmosphereSunLight(true); }
		}
		W->SpawnActor<ASkyAtmosphere>();
	}
	if (Sun) { Sun->SetMobility(EComponentMobility::Movable); }
	for (TActorIterator<ASkyLight> It(W); It; ++It) { Sky = It->GetLightComponent(); break; }
	if (!Sky)
	{
		if (ASkyLight* L = W->SpawnActor<ASkyLight>()) { Sky = L->GetLightComponent(); }
	}
	if (Sky)
	{
		Sky->SetMobility(EComponentMobility::Movable);
		Sky->SetRealTimeCapture(true);
	}
	for (TActorIterator<AExponentialHeightFog> It(W); It; ++It) { Fog = It->GetComponent(); break; }
	if (!Fog)
	{
		if (AExponentialHeightFog* F = W->SpawnActor<AExponentialHeightFog>()) { Fog = F->GetComponent(); }
	}

	Rain->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")));
	if (UBasouData* D = UBasouData::Get(this))
	{
		if (UMaterialInterface* M = D->LoadMaterial(TEXT("M_FxWater"))) { Rain->SetMaterial(0, M); }
	}
	TArray<FTransform> Init;
	Init.Init(FTransform(FRotator::ZeroRotator, FVector(0.0, 0.0, -100000.0), FVector(0.001)), 420);
	Rain->AddInstances(Init, false, true, false);
	for (int32 I = 0; I < Init.Num(); ++I) { Drops.Add(FVector(Rng.FRandRange(-900.f, 900.f), Rng.FRandRange(-900.f, 900.f), Rng.FRandRange(-200.f, 700.f))); }
	Rain->SetVisibility(false);
	Apply();
}

void ABasouSky::SetTime(float InHour, int32 InDay)
{
	Hour = FMath::Fmod(FMath::Max(0.f, InHour), 24.f);
	if (InDay > 0) { Day = InDay; }
	if (HasActorBegunPlay()) { Apply(); }
}

void ABasouSky::SetWeatherByName(const FString& Name)
{
	SetWeather(Name == TEXT("rain") ? EBasouWeather::Rain : Name == TEXT("fog") ? EBasouWeather::Fog : Name == TEXT("cloudy") ? EBasouWeather::Cloudy : EBasouWeather::Clear);
}

float ABasouSky::Daylight() const
{
	const float Elev = FMath::Sin((Hour - 6.f) / 12.f * UE_PI);
	return FMath::SmoothStep(-0.12f, 0.25f, Elev);
}

void ABasouSky::Apply()
{
	if (!Sun) { return; }
	const float Light = Daylight();
	const bool bMoon = Light < 0.02f;
	// 6時に東(+X)から昇り、正午に南(+Y)寄りの高い位置、18時に西へ沈む
	const float A = (Hour - 6.f) / 12.f * UE_PI;
	FVector ToSun(FMath::Cos(A), 0.45, FMath::Sin(A) * 0.95);
	if (bMoon) { ToSun = FVector(-0.35, 0.4, 0.8); }
	Sun->SetWorldRotation((-ToSun.GetSafeNormal()).Rotation());
	const float Dim = 1.f - 0.72f * CloudAmount;
	Sun->SetIntensity(bMoon ? 0.22f : FMath::Max(0.05f, 9.f * Light * Dim));
	const float Warm = FMath::Clamp(1.f - FMath::Sin(A) * 1.6f, 0.f, 1.f);
	Sun->SetLightColor(bMoon ? FLinearColor(0.55f, 0.68f, 1.f) : FLinearColor(1.f, FMath::Lerp(0.95f, 0.72f, Warm), FMath::Lerp(0.88f, 0.5f, Warm)));
	if (Sky) { Sky->SetIntensity(FMath::Lerp(0.55f, 1.05f, Light)); }
	if (Fog) { Fog->SetFogDensity(0.006f + 0.02f * CloudAmount * 0.4f + 0.09f * FogAmount + 0.02f * RainAmount); }
}

void ABasouSky::UpdateRain(float DeltaSeconds)
{
	const bool bShow = RainAmount > 0.05f;
	Rain->SetVisibility(bShow);
	if (!bShow) { return; }
	const APlayerCameraManager* Cam = UGameplayStatics::GetPlayerCameraManager(this, 0);
	if (!Cam) { return; }
	const FVector C = Cam->GetCameraLocation();
	UBasouData* D = UBasouData::Get(this);
	const double Floor = D ? D->GroundZ(C.X, C.Y) : 0.0;
	const int32 Active = FMath::RoundToInt(static_cast<float>(Drops.Num()) * RainAmount);
	for (int32 I = 0; I < Drops.Num(); ++I)
	{
		FVector& P = Drops[I];
		P.Z -= 1700.0 * DeltaSeconds;
		if (P.Z < -250.0 || C.Z + P.Z < Floor) { P = FVector(Rng.FRandRange(-900.f, 900.f), Rng.FRandRange(-900.f, 900.f), Rng.FRandRange(400.f, 800.f)); }
		const FVector S = I < Active ? FVector(0.006, 0.006, 0.32) : FVector(0.0005);
		Rain->UpdateInstanceTransform(I, FTransform(FRotator(3.0, 0.0, 0.0), C + P, S), true, false, true);
	}
	Rain->MarkRenderStateDirty();
}

void ABasouSky::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	const float Before = Hour;
	Hour += DeltaSeconds * MinutesPerSecond / 60.f;
	if (Hour >= 24.f) { Hour -= 24.f; ++Day; }
	if (Before < 17.f && Hour >= 17.f)
	{
		if (ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>()) { G->OnChime(); }
	}
	WeatherTime -= DeltaSeconds;
	if (WeatherTime <= 0.f)
	{
		const float R = Rng.FRand();
		SetWeather(R < 0.55f ? EBasouWeather::Clear : R < 0.8f ? EBasouWeather::Cloudy : R < 0.93f ? EBasouWeather::Rain : EBasouWeather::Fog);
		WeatherTime = Rng.FRandRange(200.f, 420.f);
	}
	CloudAmount = FMath::FInterpTo(CloudAmount, Weather == EBasouWeather::Clear ? 0.f : 1.f, DeltaSeconds, 0.3f);
	RainAmount = FMath::FInterpTo(RainAmount, Weather == EBasouWeather::Rain ? 1.f : 0.f, DeltaSeconds, 0.4f);
	FogAmount = FMath::FInterpTo(FogAmount, Weather == EBasouWeather::Fog ? 1.f : 0.f, DeltaSeconds, 0.3f);
	Apply();
	UpdateRain(DeltaSeconds);
}
