#include "BasouSky.h"
#include "Basou.h"
#include "BasouData.h"
#include "BasouGameMode.h"
#include "Camera/PlayerCameraManager.h"
#include "CollisionQueryParams.h"
#include "Components/DirectionalLightComponent.h"
#include "Components/ExponentialHeightFogComponent.h"
#include "Components/InstancedStaticMeshComponent.h"
#include "Components/SkyAtmosphereComponent.h"
#include "Components/SkyLightComponent.h"
#include "Engine/DirectionalLight.h"
#include "Engine/ExponentialHeightFog.h"
#include "Engine/HitResult.h"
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
	Splash = CreateDefaultSubobject<UInstancedStaticMeshComponent>(TEXT("Splash"));
	Splash->SetupAttachment(Rain);
	Splash->SetCollisionEnabled(ECollisionEnabled::NoCollision);
	Splash->SetCastShadow(false);
	Splash->SetMobility(EComponentMobility::Movable);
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
	Splash->SetStaticMesh(LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Sphere.Sphere")));
	if (UBasouData* D = UBasouData::Get(this))
	{
		if (UMaterialInterface* M = D->LoadMaterial(TEXT("M_FxRain"))) { Rain->SetMaterial(0, M); Splash->SetMaterial(0, M); }
	}
	auto Fill = [this](UInstancedStaticMeshComponent* C, TArray<FDrop>& Out, int32 Num)
	{
		TArray<FTransform> Init;
		Init.Init(FTransform(FRotator::ZeroRotator, FVector(0.0, 0.0, -100000.0), FVector(0.001)), Num);
		C->AddInstances(Init, false, true, false);
		for (int32 I = 0; I < Num; ++I) { Out.Add({ FVector(Rng.FRand(), Rng.FRand(), Rng.FRand()), Rng.FRand() }); }
	};
	Fill(Rain, Drops, DropNum);
	Fill(Splash, Hops, SplashNum);
	Roofs.Init({ NoCell, 0, 0.0 }, RoofN * RoofN);
	for (int32 Y = -RoofN / 2; Y < RoofN / 2; ++Y) { for (int32 X = -RoofN / 2; X < RoofN / 2; ++X) { RoofOrder.Add(FIntPoint(X, Y)); } }
	RoofOrder.Sort([](const FIntPoint& A, const FIntPoint& B) { return A.X * A.X + A.Y * A.Y < B.X * B.X + B.Y * B.Y; });
	Splash->SetVisibility(false);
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

bool ABasouSky::RoofAt(double X, double Y, double& OutZ) const
{
	const int32 Cx = FMath::FloorToInt32(X * 0.01);
	const int32 Cy = FMath::FloorToInt32(Y * 0.01);
	const FRoof& R = Roofs[(Cy & (RoofN - 1)) * RoofN + (Cx & (RoofN - 1))];
	OutZ = R.Z;
	return R.X == Cx && R.Y == Cy;
}

void ABasouSky::ScanRoofs(const FVector& Center)
{
	const UBasouData* D = UBasouData::Get(this);
	const FIntPoint C(FMath::FloorToInt32(Center.X * 0.01), FMath::FloorToInt32(Center.Y * 0.01));
	if (!(C == RoofCenter)) { RoofCenter = C; RoofNext = 0; }
	for (int32 Left = 48; Left > 0 && RoofNext < RoofOrder.Num(); ++RoofNext)
	{
		const int32 X = C.X + RoofOrder[RoofNext].X;
		const int32 Y = C.Y + RoofOrder[RoofNext].Y;
		FRoof& R = Roofs[(Y & (RoofN - 1)) * RoofN + (X & (RoofN - 1))];
		if (R.X == X && R.Y == Y) { continue; }
		--Left;
		const FVector P(X * 100.0 + 50.0, Y * 100.0 + 50.0, 0.0);
		double Z = D ? D->GroundZ(P.X, P.Y) : Center.Z - 200.0;
		FHitResult Hit;
		// 動かない物だけを見る。人や車の上で雨が止まって見えないように
		if (GetWorld()->LineTraceSingleByObjectType(Hit, FVector(P.X, P.Y, Z + 7000.0), FVector(P.X, P.Y, Z - 300.0), FCollisionObjectQueryParams(ECC_WorldStatic))) { Z = FMath::Max(Z, Hit.ImpactPoint.Z); }
		double Wet = 0.0;
		if (D && D->WaterHeight(FVector(P.X, P.Y, Z), Wet)) { Z = FMath::Max(Z, Wet); }
		R = { X, Y, Z };
	}
}

void ABasouSky::UpdateRain(float DeltaSeconds)
{
	const APlayerCameraManager* Cam = UGameplayStatics::GetPlayerCameraManager(this, 0);
	const bool bShow = RainAmount > 0.02f && Cam;
	Rain->SetVisibility(bShow);
	Splash->SetVisibility(bShow);
	if (!bShow) { return; }
	RainTime = FMath::Fmod(RainTime + DeltaSeconds, 3600.0);
	const FVector C = Cam->GetCameraLocation();
	ScanRoofs(C);
	const FTransform Gone(FRotator::ZeroRotator, FVector(C.X, C.Y, C.Z - 100000.0), FVector(0.001));
	// 箱の中の位置を、カメラのまわりへ繰り返し写す
	auto Wrap = [](double V, double Mid, double Size) { const double T = (V - Mid) / Size + 0.5; return Mid + (T - FMath::FloorToDouble(T) - 0.5) * Size; };
	const FVector Box(2300.0, 2300.0, 1200.0);
	for (int32 I = 0; I < Drops.Num(); ++I)
	{
		const FDrop& Q = Drops[I];
		const FVector V(90.0, 35.0, -(800.0 + 250.0 * Q.Own));      // 少し風に流されて落ちる(cm/s)
		const FVector P(Wrap(Q.At.X * Box.X + V.X * RainTime, C.X, Box.X), Wrap(Q.At.Y * Box.Y + V.Y * RainTime, C.Y, Box.Y), Wrap(Q.At.Z * Box.Z + V.Z * RainTime, C.Z - 100.0, Box.Z));
		double Top = 0.0;
		const double Dist = FVector::Dist(P, C);
		if (Q.Own > RainAmount || Dist < 60.0 || Dist > 1150.0 || !RoofAt(P.X, P.Y, Top) || P.Z < Top) { Rain->UpdateInstanceTransform(I, Gone, true, false, true); continue; }
		// 遠い筋は、細すぎてちらつかないように少しだけ太くする
		const double Wide = FMath::Max(0.35, Dist * 0.0011);
		const FVector Up = (-V).GetSafeNormal();
		const FQuat Lean(FVector(-Up.Y, Up.X, 0.0).GetSafeNormal(), FMath::Atan2(Up.Size2D(), Up.Z));
		Rain->UpdateInstanceTransform(I, FTransform(Lean, P, FVector(Wide * 0.01, Wide * 0.01, 0.30 + 0.26 * Q.Own)), true, false, true);
	}
	for (int32 I = 0; I < Hops.Num(); ++I)
	{
		const FDrop& Q = Hops[I];
		const double T = RainTime * (2.4 + Q.Own) + Q.At.Z * 7.0;
		const double K = FMath::Fmod(FMath::FloorToDouble(T), 512.0);
		const double F = T - FMath::FloorToDouble(T);      // 1回のはね。0=落ちた瞬間、1=消える
		const FVector P(Wrap((Q.At.X + 0.7548777 * K) * 1700.0, C.X, 1700.0), Wrap((Q.At.Y + 0.5698403 * K) * 1700.0, C.Y, 1700.0), 0.0);
		double Top = 0.0;
		double Side = 0.0;
		// 軒先のような段のある所では、宙に浮いて見えるので出さない
		const bool bOk = Q.Own <= RainAmount && RoofAt(P.X, P.Y, Top) && RoofAt(P.X + 70.0, P.Y, Side) && FMath::Abs(Side - Top) < 28.0 && RoofAt(P.X, P.Y + 70.0, Side) && FMath::Abs(Side - Top) < 28.0;
		if (!bOk || FVector::Dist(FVector(P.X, P.Y, Top), C) > 900.0) { Splash->UpdateInstanceTransform(I, Gone, true, false, true); continue; }
		const double S = (2.0 + 5.5 * F) * (0.7 + 0.6 * Q.Own) * 0.01;
		Splash->UpdateInstanceTransform(I, FTransform(FQuat::Identity, FVector(P.X, P.Y, Top + 1.0), FVector(S, S, S * 0.7 * (1.0 - F) + 0.001)), true, false, true);
	}
	Rain->MarkRenderStateDirty();
	Splash->MarkRenderStateDirty();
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
