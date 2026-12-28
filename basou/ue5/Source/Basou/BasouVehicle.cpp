#include "BasouVehicle.h"
#include "Basou.h"
#include "BasouCharacter.h"
#include "BasouFx.h"
#include "BasouGameMode.h"
#include "BasouPlayer.h"
#include "BasouSky.h"
#include "BasouWorldActors.h"
#include "CollisionQueryParams.h"
#include "CollisionShape.h"
#include "Components/AudioComponent.h"
#include "Components/BoxComponent.h"
#include "Components/PointLightComponent.h"
#include "Components/SpotLightComponent.h"
#include "Components/StaticMeshComponent.h"
#include "Engine/HitResult.h"
#include "Engine/StaticMesh.h"
#include "Engine/World.h"
#include "Materials/MaterialInstanceDynamic.h"
#include "Sound/SoundBase.h"
#include "UObject/ConstructorHelpers.h"

ABasouVehicle::ABasouVehicle()
{
	PrimaryActorTick.bCanEverTick = true;
	AutoPossessAI = EAutoPossessAI::Disabled;

	Body = CreateDefaultSubobject<UBoxComponent>(TEXT("Body"));
	RootComponent = Body;
	Body->SetBoxExtent(FVector(170.0, 72.0, 70.0));
	Body->SetCollisionProfileName(TEXT("Vehicle"));
	Body->SetNotifyRigidBodyCollision(true);
	Body->SetLinearDamping(0.05f);
	Body->SetAngularDamping(0.6f);

	Shell = CreateDefaultSubobject<UStaticMeshComponent>(TEXT("Shell"));
	Shell->SetupAttachment(Body);
	Shell->SetCollisionEnabled(ECollisionEnabled::NoCollision);

	HeadLight = CreateDefaultSubobject<USpotLightComponent>(TEXT("HeadLight"));
	HeadLight->SetupAttachment(Body);
	HeadLight->SetIntensity(9000.f);
	HeadLight->SetOuterConeAngle(38.f);
	HeadLight->SetAttenuationRadius(3500.f);
	HeadLight->SetVisibility(false);

	SirenLight = CreateDefaultSubobject<UPointLightComponent>(TEXT("SirenLight"));
	SirenLight->SetupAttachment(Body);
	SirenLight->SetLightColor(FLinearColor(1.f, 0.05f, 0.03f));
	SirenLight->SetIntensity(0.f);
	SirenLight->SetAttenuationRadius(1400.f);

	EngineAudio = CreateDefaultSubobject<UAudioComponent>(TEXT("EngineAudio"));
	EngineAudio->SetupAttachment(Body);
	EngineAudio->bAutoActivate = false;
	HornAudio = CreateDefaultSubobject<UAudioComponent>(TEXT("HornAudio"));
	HornAudio->SetupAttachment(Body);
	HornAudio->bAutoActivate = false;
}

ABasouGameMode* ABasouVehicle::Mode() const { return GetWorld() ? GetWorld()->GetAuthGameMode<ABasouGameMode>() : nullptr; }

void ABasouVehicle::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(GetUniqueID());
	if (UBasouData* D = UBasouData::Get(this))
	{
		if (const FBasouVehicleDef* Found = D->FindVehicle(Type)) { Def = *Found; }
		else { UE_LOG(LogBasou, Warning, TEXT("乗り物データに %s がありません。既定値で動かします。"), *Type.ToString()); }
	}
	if (Def.Seats.Num() == 0) { Def.Seats.Add(BasouMath::ToUE(0.0, 0.7, 0.0)); }
	// 座席の数はデータ、位置はモデルの目印 SEAT_0… に合わせる（鞍や座面から浮いたり沈んだりしない）
	if (const UBasouData* D = UBasouData::Get(this))
	{
		for (const FBasouModelPart& P : D->ModelParts(Def.Model, TEXT("SEAT_"), TEXT("points")))
		{
			const int32 I = FCString::Atoi(*P.Name.RightChop(5));
			if (Def.Seats.IsValidIndex(I)) { Def.Seats[I] = P.Pos; }
		}
	}
	Occupants.SetNum(Def.Seats.Num());
	Hp = static_cast<float>(Def.Hp);

	const double Clear = FMath::Clamp(Def.Clearance, 0.12, Def.Dims.Y * 0.6);
	const double HalfH = FMath::Max(15.0, (Def.Dims.Y - Clear) * 50.0);
	CenterZ = Clear * 100.0 + HalfH;
	Body->SetBoxExtent(FVector(Def.Dims.Z * 50.0, Def.Dims.X * 50.0, HalfH));
	Body->SetSimulatePhysics(true);
	Body->SetMassOverrideInKg(NAME_None, static_cast<float>(Def.Mass), true);
	Body->SetCenterOfMass(FVector(0.0, 0.0, -HalfH * 0.75));
	Body->OnComponentHit.AddDynamic(this, &ABasouVehicle::OnBodyHit);
	// 置いた位置（地面）から車体の中心ぶん持ち上げる
	SetActorLocation(GetActorLocation() + FVector(0.0, 0.0, CenterZ + 5.0), false, nullptr, ETeleportType::TeleportPhysics);

	BuildParts();
	if (Def.Colors.Num() > 0) { SetPaint(Def.Colors[Rng.RandRange(0, Def.Colors.Num() - 1)]); }
	if (ABasouGameMode* G = Mode()) { G->RegisterVehicle(this); }
}

void ABasouVehicle::BuildParts()
{
	UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	const FRotator MeshRot(0.0, -90.0, 0.0);
	UStaticMesh* Mesh = D->LoadModel(Def.Model);
	if (Mesh)
	{
		Shell->SetStaticMesh(Mesh);
		Shell->SetRelativeLocationAndRotation(FVector(0.0, 0.0, -CenterZ), MeshRot);
	}
	else if (UStaticMesh* Cube = LoadObject<UStaticMesh>(nullptr, TEXT("/Engine/BasicShapes/Cube.Cube")))
	{
		Shell->SetStaticMesh(Cube);
		Shell->SetRelativeScale3D(FVector(Def.Dims.Z, Def.Dims.X, Def.Dims.Y * 0.8));
	}

	auto AddPart = [this, D, MeshRot](const FBasouModelPart& P) -> UStaticMeshComponent*
	{
		UStaticMesh* PartMesh = D->LoadModel(P.Asset);
		if (!PartMesh) { return nullptr; }
		UStaticMeshComponent* C = NewObject<UStaticMeshComponent>(this);
		C->SetupAttachment(Body);
		C->SetStaticMesh(PartMesh);
		C->SetCollisionEnabled(ECollisionEnabled::NoCollision);
		C->RegisterComponent();
		C->SetRelativeLocationAndRotation(ModelToLocal(P.Pos), MeshRot);
		return C;
	};
	for (const FBasouModelPart& P : D->ModelParts(Def.Model, TEXT("WHEEL_")))
	{
		if (UStaticMeshComponent* C = AddPart(P)) { Wheels.Add(C); WheelBase.Add(C->GetRelativeLocation()); }
	}
	const TArray<FBasouModelPart> LegParts = D->ModelParts(Def.Model, TEXT("LEG_"));
	const TArray<FBasouModelPart> ShinParts = D->ModelParts(Def.Model, TEXT("SHIN_"));
	static const TCHAR* const LegNames[4] = { TEXT("FL"), TEXT("FR"), TEXT("RL"), TEXT("RR") };
	for (int32 I = 0; I < 4; ++I)
	{
		const FBasouModelPart* A = LegParts.FindByPredicate([I](const FBasouModelPart& P) { return P.Name.EndsWith(LegNames[I]); });
		const FBasouModelPart* B = ShinParts.FindByPredicate([I](const FBasouModelPart& P) { return P.Name.EndsWith(LegNames[I]); });
		UStaticMeshComponent* C = A ? AddPart(*A) : nullptr;
		if (!C) { continue; }
		Legs.Add(C);
		if (UStaticMeshComponent* S = B ? AddPart(*B) : nullptr) { Shins.Add(S); }
		if (!B) { continue; }
		const FVector K = B->Pos - A->Pos;
		LegX[I] = A->Pos.X;
		ShinX[I] = B->Pos.X;
		Gait.Legs[I].Setup(I < 2, I % 2 == 1, A->Pos.Z * 0.01, A->Pos.Y * 0.01, K.Z * 0.01, K.Y * 0.01);
	}
	for (const FBasouModelPart& P : D->ModelParts(Def.Model, TEXT("NECK"))) { NeckPart = AddPart(P); NeckPos = P.Pos; }
	if (NeckPart) { for (const FBasouModelPart& P : D->ModelParts(Def.Model, TEXT("HEAD"))) { HeadPart = AddPart(P); HeadOff = P.Pos - NeckPos; } }
	for (const FBasouModelPart& P : D->ModelParts(Def.Model, TEXT("TAIL"))) { TailPart = AddPart(P); TailPos = P.Pos; }
	for (const TCHAR* Prefix : { TEXT("STEER"), TEXT("SIREN"), TEXT("BLADE"), TEXT("BUCKET"), TEXT("REEL") })
	{
		for (const FBasouModelPart& P : D->ModelParts(Def.Model, Prefix)) { AddPart(P); }
	}

	HeadLight->SetRelativeLocation(FVector(Def.Dims.Z * 50.0 + 5.0, 0.0, -CenterZ + 75.0));
	HeadLight->SetRelativeRotation(FRotator(-6.0, 0.0, 0.0));
	SirenLight->SetRelativeLocation(FVector(0.0, 0.0, Def.Dims.Y * 100.0 - CenterZ + 25.0));
	const FName EngineId = Def.Style == TEXT("horse") ? FName(TEXT("hoof")) : (Type == TEXT("bicycle") ? FName(NAME_None) : FName(TEXT("engine")));
	if (!EngineId.IsNone()) { EngineAudio->SetSound(D->LoadSfx(EngineId)); }
	HornAudio->SetSound(D->LoadSfx(Def.Style == TEXT("horse") ? TEXT("neigh") : TEXT("horn")));
}

void ABasouVehicle::SetPaint(const FLinearColor& Color)
{
	for (int32 I = 0; I < Shell->GetNumMaterials(); ++I)
	{
		UMaterialInterface* M = Shell->GetMaterial(I);
		if (!M) { continue; }
		const FString N = M->GetName();
		if (!N.Contains(TEXT("paint"))) { continue; }
		if (UMaterialInstanceDynamic* Mid = Shell->CreateAndSetMaterialInstanceDynamic(I))
		{
			Mid->SetVectorParameterValue(TEXT("BaseColorFactor"), Color);
			Mid->SetVectorParameterValue(TEXT("Tint"), Color);
		}
	}
}

FVector ABasouVehicle::GroundLocation() const { return GetActorLocation() - GetActorUpVector() * CenterZ; }

void ABasouVehicle::SetControls(float InThrottle, float InBrake, float InSteer, bool bInHandbrake, bool bInBoost)
{
	Throttle = FMath::Clamp(InThrottle, -1.f, 1.f);
	BrakeInput = FMath::Clamp(InBrake, 0.f, 1.f);
	Steer = FMath::Clamp(InSteer, -1.f, 1.f);
	bHandbrake = bInHandbrake;
	bBoost = bInBoost;
}

void ABasouVehicle::SetHorn(bool bOn)
{
	if (bOn && !HornAudio->IsPlaying()) { HornAudio->Play(); }
	else if (!bOn && HornAudio->IsPlaying()) { HornAudio->Stop(); }
}

void ABasouVehicle::SetSiren(bool bOn)
{
	if (bSiren == bOn) { return; }
	bSiren = bOn;
	if (UBasouData* D = UBasouData::Get(this))
	{
		HornAudio->SetSound(D->LoadSfx(bOn ? TEXT("siren") : TEXT("horn")));
		if (bOn) { HornAudio->Play(); } else { HornAudio->Stop(); }
	}
	if (!bOn) { SirenLight->SetIntensity(0.f); }
}

void ABasouVehicle::Jump()
{
	if (Grounded >= 2 && Def.Style == TEXT("horse")) { Body->AddImpulse(FVector(0.0, 0.0, 600.0), NAME_None, true); }
}

void ABasouVehicle::Repair(float Ratio)
{
	Hp = FMath::Min(static_cast<float>(Def.Hp), Hp + static_cast<float>(Def.Hp) * Ratio);
	BurnTime = 0.f;
}

// ───────────────────────── 乗り降り ─────────────────────────

int32 ABasouVehicle::FreeSeat(bool bDriver) const
{
	for (int32 I = bDriver ? 0 : 1; I < Occupants.Num(); ++I)
	{
		if (!Occupants[I]) { return I; }
		if (bDriver) { return INDEX_NONE; }
	}
	return INDEX_NONE;
}

ABasouCharacter* ABasouVehicle::GetDriver() const { return Occupants.Num() > 0 ? Occupants[0].Get() : nullptr; }
ABasouCharacter* ABasouVehicle::GetOccupant(int32 Seat) const { return Occupants.IsValidIndex(Seat) ? Occupants[Seat].Get() : nullptr; }

bool ABasouVehicle::Enter(ABasouCharacter* Who, int32 Seat)
{
	if (!Who || bWrecked || !Occupants.IsValidIndex(Seat) || Occupants[Seat] || Who->GetVehicle()) { return false; }
	Occupants[Seat] = Who;
	FName Clip = Seat == 0 ? Def.Anim : FName(TEXT("sit"));
	// 馬には、またがって手綱を持つ動きで乗る（src/chars/character.js の play と同じ条件）
	static const FName Ride(TEXT("ride_horse"));
	UBasouData* D = UBasouData::Get(this);
	if (Clip == TEXT("ride_scooter") && Def.Style == TEXT("horse") && D && D->LoadClip(Ride)) { Clip = Ride; }
	Who->SeatIn(this, Seat, ModelToLocal(Def.Seats[Seat]), Clip);
	if (Seat == 0 && !bFlooded && EngineAudio->GetSound() && !EngineAudio->IsPlaying()) { EngineAudio->Play(); }
	return true;
}

bool ABasouVehicle::FindExitSpot(int32 Seat, FVector& Out) const
{
	const double Right = Def.Dims.X * 50.0 + 55.0;
	const double SeatX = Def.Seats.IsValidIndex(Seat) ? Def.Seats[Seat].Y : 0.0;
	const bool bRightSeat = Def.Seats.IsValidIndex(Seat) ? Def.Seats[Seat].X <= 0.0 : true;
	const double S = bRightSeat ? 1.0 : -1.0;
	const FVector Tries[] = {
		FVector(SeatX, S * Right, 0.0), FVector(SeatX, -S * Right, 0.0),
		FVector(-Def.Dims.Z * 50.0 - 70.0, 0.0, 0.0), FVector(Def.Dims.Z * 50.0 + 70.0, 0.0, 0.0)
	};
	const UBasouData* D = UBasouData::Get(this);
	FCollisionQueryParams Params(FName(TEXT("BasouExit")), false);
	Params.AddIgnoredActor(this);
	const FRotator Yaw(0.0, GetActorRotation().Yaw, 0.0);
	for (const FVector& T : Tries)
	{
		FVector P = GetActorLocation() + Yaw.RotateVector(T);
		if (D)
		{
			P = D->SnapToGround(P);
			// 深い水の中なら、底ではなく水面に出る
			double Water = 0.0;
			if (D->WaterHeight(P, Water)) { P.Z = FMath::Max(P.Z, Water - 112.0); }
		}
		P.Z += 92.0;
		if (!GetWorld()->OverlapBlockingTestByChannel(P, FQuat::Identity, ECC_Pawn, FCollisionShape::MakeCapsule(28.f, 78.f), Params)) { Out = P; return true; }
	}
	Out = GetActorLocation() + FVector(0.0, 0.0, Def.Dims.Y * 50.0 + 120.0);
	return false;
}

void ABasouVehicle::Exit(ABasouCharacter* Who, bool bForce)
{
	const int32 Seat = Occupants.IndexOfByKey(Who);
	if (!Who || Seat == INDEX_NONE) { return; }
	Occupants[Seat] = nullptr;
	FVector Spot;
	FindExitSpot(Seat, Spot);
	Who->Unseat(Spot, GetActorRotation().Yaw);
	if (Seat == 0)
	{
		SetControls(0.f, 0.f, 0.f, true, false);
		Drive = EBasouDrive::None;
		EngineAudio->Stop();
		SetHorn(false);
	}
	// 走行中に降りたら転がる
	const FVector V = GetVelocity();
	if (!bForce && V.Size() > 700.0) { Who->KnockDown(V * 0.8 + FVector(0.0, 0.0, 150.0), 1.6f); }
}

bool ABasouVehicle::EjectDriver()
{
	ABasouCharacter* Who = GetDriver();
	if (!Who) { return false; }
	Exit(Who, true);
	Who->KnockDown(GetActorRightVector() * 380.0 + FVector(0.0, 0.0, 220.0), 1.8f);
	return true;
}

// ───────────────────────── 自動運転 ─────────────────────────

void ABasouVehicle::DriveTraffic(float SpeedMs)
{
	const UBasouData* D = UBasouData::Get(this);
	if (!D || D->Roads.IsEmpty()) { return; }
	const FBasouRoadPoint R = D->Roads.Nearest(GetActorLocation());
	AutoEdge = R.Edge;
	bAutoForward = FVector::DotProduct(GetActorForwardVector(), R.Dir) >= 0.0;
	AutoSpeed = SpeedMs * 100.f;
	Drive = EBasouDrive::Traffic;
}

/** 道筋を約2mごとの点にする。曲がり角だけの粗い点を追うと、角の手前から次の角へ向かい、塀や電柱に当たる */
static TArray<FVector> BasouFine(const TArray<FVector>& P)
{
	TArray<FVector> Out;
	for (int32 I = 0; I < P.Num(); ++I)
	{
		const int32 K = I > 0 ? FMath::Max(1, FMath::CeilToInt32(FVector::Dist2D(P[I - 1], P[I]) / 200.0)) : 1;
		for (int32 J = 1; J < K; ++J) { Out.Add(FMath::Lerp(P[I - 1], P[I], static_cast<double>(J) / K)); }
		Out.Add(P[I]);
	}
	return Out;
}

void ABasouVehicle::DriveRoute(const TArray<FVector>& Points, float SpeedMs, bool bLoop, float LookAheadM)
{
	Route = BasouFine(Points);
	LookFixed = LookAheadM * 100.0;
	RouteIndex = 0;
	bRouteLoop = bLoop;
	bRouteDone = Points.Num() == 0;
	AutoSpeed = SpeedMs * 100.f;
	Drive = EBasouDrive::Route;
}

void ABasouVehicle::DriveChase(AActor* Target, float SpeedMs)
{
	ChaseTarget = Target;
	AutoSpeed = SpeedMs * 100.f;
	RepathTime = 0.f;
	Drive = EBasouDrive::Chase;
}

void ABasouVehicle::DriveStop() { Drive = EBasouDrive::Stop; }

FVector ABasouVehicle::LanePoint(int32 Edge, bool bForward, double T) const
{
	const UBasouData* D = UBasouData::Get(this);
	const FBasouRoadGraph& G = D->Roads;
	const FBasouRoadGraph::FEdge& E = G.Edges[Edge];
	const FVector A = G.Nodes[bForward ? E.A : E.B].Pos;
	const FVector B = G.Nodes[bForward ? E.B : E.A].Pos;
	const FVector Dir = (B - A).GetSafeNormal2D();
	// 日本は左側通行。UEは Yが右なので、左 = (Dir.Y, -Dir.X)
	const FVector Left(Dir.Y, -Dir.X, 0.0);
	return FMath::Lerp(A, B, FMath::Clamp(T, 0.0, 1.0)) + Left * (E.Width >= 450.0 ? E.Width * 0.24 : 25.0);
}

void ABasouVehicle::AdvanceTraffic()
{
	const UBasouData* D = UBasouData::Get(this);
	const FBasouRoadGraph::FEdge& E = D->Roads.Edges[AutoEdge];
	const int32 Node = bAutoForward ? E.B : E.A;
	const double Need = Def.Dims.X > 1.9 ? 440.0 : 330.0;
	const int32 Next = D->Roads.NextEdge(Node, AutoEdge, Rng, Need);
	if (Next == INDEX_NONE) { return; }
	bAutoForward = D->Roads.Edges[Next].A == Node;
	AutoEdge = Next;
}

double ABasouVehicle::DryReach(const FVector& Dir, double Len) const
{
	const UBasouData* D = UBasouData::Get(this);
	if (!D) { return Len; }
	const FVector From = GroundLocation();
	const double Limit = Def.Dims.Y * 35.0;                   // 車高の45%でエンジンが止まるので、その手前
	for (double S = Def.Dims.Z * 50.0; S < Len; S += 150.0)
	{
		const FVector P = From + Dir * S;
		double Water = 0.0;
		// 橋の上なら、下が川でも床に当たるので止まらない
		if (D->WaterHeight(P, Water) && Water - D->GroundZ(P.X, P.Y) > Limit && Water - D->SnapToGround(P).Z > Limit) { return S; }
	}
	return Len;
}

void ABasouVehicle::TickAuto(float DeltaSeconds)
{
	if (Drive != EBasouDrive::Chase) { bHeldByWater = false; }
	if (Drive == EBasouDrive::None) { return; }
	if (Drive == EBasouDrive::Stop || bPaused) { SetControls(0.f, 1.f, 0.f, true, false); return; }
	const UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	const FVector Here = GetActorLocation();
	const double Look = Drive == EBasouDrive::Route && LookFixed > 0.0 ? LookFixed : FMath::Clamp(FMath::Abs(FwdSpeed) * 0.75, 450.0, 1400.0);
	FVector Target = Here + GetActorForwardVector() * Look;
	double Want = AutoSpeed;

	if (Drive == EBasouDrive::Traffic)
	{
		if (!D->Roads.Edges.IsValidIndex(AutoEdge)) { return; }
		const FBasouRoadGraph::FEdge& E = D->Roads.Edges[AutoEdge];
		const FVector A = LanePoint(AutoEdge, bAutoForward, 0.0);
		const FVector B = LanePoint(AutoEdge, bAutoForward, 1.0);
		const FVector Flat(Here.X, Here.Y, 0.0);
		const FVector C = FMath::ClosestPointOnSegment(Flat, A, B);
		const double Along = FVector::Dist2D(A, C) + Look;
		// 区間が短くても車を置いて先へ進まないよう、車そのものが端に近づいてから次へ移る
		if (Along > E.Length - 150.0 && FVector::Dist2D(Flat, B) < Look) { AdvanceTraffic(); Target = LanePoint(AutoEdge, bAutoForward, FMath::Min(1.0, Look / FMath::Max(1.0, D->Roads.Edges[AutoEdge].Length))); }
		else { Target = LanePoint(AutoEdge, bAutoForward, Along / FMath::Max(1.0, E.Length)); }
	}
	else
	{
		if (Drive == EBasouDrive::Chase)
		{
			if (!IsValid(ChaseTarget)) { Drive = EBasouDrive::Stop; return; }
			const ABasouCharacter* Ch = Cast<ABasouCharacter>(ChaseTarget);
			const FVector Goal = Ch ? Ch->BodyLocation() : ChaseTarget->GetActorLocation();
			const double Dist = FVector::Dist2D(Here, Goal);
			RepathTime -= DeltaSeconds;
			DetourTime -= DeltaSeconds;
			double Water = 0.0;
			const bool bGoalWet = D->WaterHeight(Goal, Water) && Goal.Z < Water + 60.0 && D->WaterDepth(Goal) > 60.0;
			// 相手が乾いた所にいるのに水で止まったら、しばらく道を回る
			if (bHeldByWater && !bGoalWet && Dist < 3000.0 && DetourTime <= 0.f) { DetourTime = 8.f; RepathTime = 0.f; }
			if (Dist < 3000.0 && (bGoalWet || DetourTime <= 0.f)) { Route.Reset(); Target = Goal; if (!bRam && Dist < 900.0) { Want = Ch && Ch->GetVehicle() ? AutoSpeed : 0.0; } }
			else if (RepathTime <= 0.f) { RepathTime = 1.6f; Route = BasouFine(D->Roads.Path(Here, Goal)); RouteIndex = 0; }
		}
		if (Route.Num() > 0)
		{
			while (RouteIndex < Route.Num() && FVector::Dist2D(Route[RouteIndex], Here) < Look)
			{
				++RouteIndex;
				if (RouteIndex >= Route.Num() && bRouteLoop && Drive == EBasouDrive::Route) { RouteIndex = 0; break; }
			}
			if (RouteIndex >= Route.Num())
			{
				Target = Route.Last();
				if (Drive == EBasouDrive::Route && FVector::Dist2D(Here, Target) < FMath::Max(600.0, Look * 0.6)) { bRouteDone = true; SetControls(0.f, 1.f, 0.f, true, false); return; }
			}
			else { Target = Route[RouteIndex]; }
		}
	}

	const FVector To = (Target - Here).GetSafeNormal2D();
	const FVector Fwd = GetActorForwardVector().GetSafeNormal2D();
	const double Angle = FMath::RadiansToDegrees(FMath::Atan2(Fwd.X * To.Y - Fwd.Y * To.X, FVector::DotProduct(Fwd, To)));
	Want *= FMath::GetMappedRangeValueClamped(FVector2D(8.0, 55.0), FVector2D(1.0, 0.32), FMath::Abs(Angle));

	// 追いかけるときは、深い水の手前で止まる
	if (Drive == EBasouDrive::Chase)
	{
		const double V = FMath::Abs(FwdSpeed);
		const double Need = 1000.0 + V * V / 1000.0;
		WaterLookTime -= DeltaSeconds;
		if (WaterLookTime <= 0.f)
		{
			WaterLookTime = 0.12f;
			ReachFwd = DryReach(Fwd, Need);
			ReachTo = DryReach(To, Need);
		}
		if (ReachFwd < Need)
		{
			Want = FMath::Min(Want, FMath::Sqrt(1000.0 * FMath::Max(0.0, ReachFwd - Def.Dims.Z * 50.0 - 250.0)));
			// 行き先の方は乾いているのに鼻先だけ水を向いているなら、下がって向きを変える
			if (ReachTo >= Need && V < 80.0 && Want < 200.0 && ReverseTime <= 0.f) { ReverseTime = 1.4f; }
		}
		bHeldByWater = ReachTo < Need && ReachFwd < Need && V < 250.0;
	}

	// 前の車や人を見て止まる
	if (Drive != EBasouDrive::Chase)
	{
		FHitResult Hit;
		FCollisionObjectQueryParams Obj;
		Obj.AddObjectTypesToQuery(ECC_Pawn);
		Obj.AddObjectTypesToQuery(ECC_Vehicle);
		FCollisionQueryParams Params(FName(TEXT("BasouTraffic")), false);
		Params.AddIgnoredActor(this);
		for (const TObjectPtr<ABasouCharacter>& O : Occupants) { if (O) { Params.AddIgnoredActor(O.Get()); } }
		const FVector Start = Here + Fwd * (Def.Dims.Z * 50.0);
		const FVector End = Start + Fwd * FMath::Clamp(FMath::Abs(FwdSpeed) * 1.1, 250.0, 1300.0);
		if (GetWorld()->SweepSingleByObjectType(Hit, Start, End, FQuat::Identity, Obj, FCollisionShape::MakeSphere(70.f), Params))
		{
			Want = FMath::Min(Want, FMath::Max(0.0, static_cast<double>(Hit.Distance) - 220.0));
			if (Want < 60.0 && Rng.FRand() < DeltaSeconds * 0.25f) { SetHorn(true); }
			else { SetHorn(false); }
		}
		else { SetHorn(false); }
	}

	float SteerCmd = static_cast<float>(FMath::Clamp(Angle / FMath::Max(12.0, Def.SteerMaxDeg * 0.9), -1.0, 1.0));
	const double Err = Want - FwdSpeed;
	float Thr = static_cast<float>(FMath::Clamp(Err / 250.0, 0.0, 1.0));
	float Brk = static_cast<float>(FMath::Clamp(-Err / 350.0, 0.0, 1.0));

	// 動けないときは一度バックする
	if (ReverseTime > 0.f)
	{
		ReverseTime -= DeltaSeconds;
		Thr = -0.7f; Brk = 0.f; SteerCmd = -SteerCmd;
	}
	else if (Want > 200.0 && FMath::Abs(FwdSpeed) < 60.f)
	{
		StuckTime += DeltaSeconds; StuckTotal += DeltaSeconds;
		if (StuckTime > 2.5f) { StuckTime = 0.f; ReverseTime = 1.6f; }
	}
	else { StuckTime = 0.f; if (FMath::Abs(FwdSpeed) > 250.f) { StuckTotal = 0.f; } }
	SetControls(Thr, Brk, SteerCmd, false, false);
}

// ───────────────────────── 走行の物理 ─────────────────────────

void ABasouVehicle::TickPhysics(float DeltaSeconds)
{
	const float Dt = FMath::Clamp(DeltaSeconds, 0.004f, 0.05f);
	const FTransform Tm = Body->GetComponentTransform();
	const FVector Up = GetActorUpVector();
	const FVector Fwd = GetActorForwardVector();
	const FVector Vel = Body->GetPhysicsLinearVelocity();
	FwdSpeed = static_cast<float>(FVector::DotProduct(Vel, Fwd));

	const double Mass = Def.Mass;
	const double Quarter = Mass * 0.25;
	constexpr double Gravity = 980.0;
	const double Sag = 7.0;                                   // 静止時の沈み(cm)
	const double K = Quarter * Gravity / Sag;                 // kg/s^2
	const double C = 2.0 * 0.45 * FMath::Sqrt(K * Quarter);
	const double R = Def.WheelRadius * 100.0;
	constexpr double RayUp = 32.0;
	constexpr double Droop = 14.0;
	const double Track = Def.IsBike() ? FMath::Max(Def.Track * 100.0, 50.0) : Def.Track * 100.0;

	// 速いほど切れ角を小さくする（曲がり過ぎ防止）
	SteerSmooth = FMath::FInterpTo(SteerSmooth, Steer, Dt, 8.f);
	const double SteerScale = FMath::GetMappedRangeValueClamped(FVector2D(300.0, 2200.0), FVector2D(1.0, 0.2), static_cast<double>(FMath::Abs(FwdSpeed)));
	const double SteerRad = FMath::DegreesToRadians(Def.SteerMaxDeg * SteerScale) * SteerSmooth;

	const bool bDriven = GetDriver() != nullptr && !bWrecked && !bFlooded;
	const double Top = Def.TopSpeedKmh / 0.036 * TopMod * (bBoost ? Def.BoostTop : 1.0);
	const double Accel = Def.Accel * 100.0 * PowerMod * (bBoost ? Def.BoostAccel : 1.0);

	FCollisionObjectQueryParams Obj;
	Obj.AddObjectTypesToQuery(ECC_WorldStatic);
	Obj.AddObjectTypesToQuery(ECC_WorldDynamic);
	FCollisionQueryParams Params(FName(TEXT("BasouWheel")), false);
	Params.AddIgnoredActor(this);

	const UBasouData* D = UBasouData::Get(this);
	const ABasouGameMode* G = Mode();
	const double Wet = G && G->GetSky() ? G->GetSky()->GetRain() : 0.0;
	Grounded = 0;
	for (int32 I = 0; I < 4; ++I)
	{
		const bool bFront = I < 2;
		const double Side = (I % 2 == 0) ? -1.0 : 1.0;       // -1 = 左
		const FVector LocalTop((bFront ? Def.WheelFrontZ : Def.WheelRearZ) * 100.0, Side * Track * 0.5, -CenterZ + R + RayUp);
		const FVector Start = Tm.TransformPosition(LocalTop);
		const double RayLen = R + RayUp + Droop;
		FHitResult Hit;
		if (!GetWorld()->LineTraceSingleByObjectType(Hit, Start, Start - Up * RayLen, Obj, Params))
		{
			WheelDrop[I] = FMath::FInterpTo(WheelDrop[I], static_cast<float>(-Droop), Dt, 8.f);
			continue;
		}
		++Grounded;
		// 路面: 砂浜や田は重く、濡れた岩や礫は滑ってがたつく。悪路に強い乗り物ほど影響が小さい
		static const FBasouSurface Plain;
		const FBasouSurface& Road = D ? D->SurfaceAt(Hit.ImpactPoint) : Plain;
		const double Stick = (Road.Grip + (1.0 - Road.Grip) * Def.Offroad) * (1.0 - 0.22 * Wet);
		const double Shake = Road.Bump * 2.0 * FMath::Sin(Hit.ImpactPoint.X * 0.031 + Hit.ImpactPoint.Y * 0.023 + I * 2.1) * FMath::Clamp((FMath::Abs(FwdSpeed) - 100.0) / 500.0, 0.0, 1.0);
		const double Compress = (R + RayUp + Sag) - Hit.Distance + Shake;
		WheelDrop[I] = static_cast<float>(FMath::Clamp(R + RayUp - Hit.Distance, -Droop, 14.0));
		const FVector N = Hit.ImpactNormal;
		const FVector PointVel = Body->GetPhysicsLinearVelocityAtPoint(Hit.ImpactPoint);
		const double Load = FMath::Clamp(K * Compress - C * FVector::DotProduct(PointVel, N), 0.0, Quarter * Gravity * 6.0);
		FVector Force = N * Load;

		// 横すべりを止める力
		FVector WheelFwd = Fwd;
		if (bFront) { WheelFwd = FQuat(Up, SteerRad).RotateVector(Fwd); }
		WheelFwd = FVector::VectorPlaneProject(WheelFwd, N).GetSafeNormal();
		const FVector WheelRight = FVector::CrossProduct(N, WheelFwd);
		const double Lat = FVector::DotProduct(PointVel, WheelRight);
		double Grip = Def.Grip * Stick;
		if (bHandbrake && !bFront) { Grip *= Def.DriftGrip; }
		const double MaxLat = Quarter * Gravity * 1.7 * Grip;
		Force -= WheelRight * FMath::Clamp(Lat * Quarter * 11.0, -MaxLat, MaxLat);

		// 進む・止まる
		const double Long = FVector::DotProduct(PointVel, WheelFwd);
		double Drv = 0.0;
		if (bDriven)
		{
			if (Throttle > 0.f)
			{
				if (Long < -80.0) { Drv = 900.0; }
				else { Drv = Accel * Throttle * FMath::Max(0.0, 1.0 - Long / FMath::Max(100.0, Top)); }
			}
			else if (Throttle < 0.f)
			{
				if (Long > 80.0) { Drv = -950.0; }
				else { Drv = Accel * 0.6 * Throttle * FMath::Max(0.0, 1.0 + Long / FMath::Max(100.0, Top * 0.35)); }
			}
		}
		const double Stop = ((BrakeInput * 950.0) + (bHandbrake && !bFront ? 700.0 : 0.0)) * Stick + (bDriven ? 25.0 : 260.0);
		Drv -= FMath::Clamp(Long / Dt * 0.5, -Stop, Stop);
		const double Pull = Gravity * 1.7 * Grip;
		Force += WheelFwd * ((FMath::Clamp(Drv, -Pull, Pull) - Long * Road.Drag * (1.0 - 0.5 * Def.Offroad)) * Quarter);

		// 力をかける点を重心寄りに上げて、横転しにくくする
		const FVector At = Hit.ImpactPoint + Up * (CenterZ * 0.45);
		Body->AddForceAtLocation(Force, At);
	}

	// 空気抵抗と、空中での姿勢の立て直し
	Body->AddForce(-Vel * (Mass * 0.02));
	const FVector AngVel = Body->GetPhysicsAngularVelocityInRadians();
	if (Def.IsBike())
	{
		const FVector Axis = FVector::CrossProduct(Up, FVector::UpVector);
		FVector Tilt = AngVel;
		Tilt.Z = 0.0;
		Body->AddTorqueInRadians(Axis * 60.0 - Tilt * 9.0, NAME_None, true);
	}
	else if (Def.bTank && Grounded > 0)
	{
		// 履帯や後輪で曲がる重機は、止まっていてもその場で向きを変えられる
		const double Rate = static_cast<double>(Steer) * Def.TurnRate * (FwdSpeed < -30.f ? -1.0 : 1.0);
		Body->AddTorqueInRadians(FVector(0.0, 0.0, (Rate - AngVel.Z) * 5.0), NAME_None, true);
	}
	else if (Grounded == 0)
	{
		const FVector Axis = FVector::CrossProduct(Up, FVector::UpVector);
		Body->AddTorqueInRadians(Axis * 4.0 - AngVel * 0.6 + FVector(0.0, 0.0, static_cast<double>(Steer)) * 1.2, NAME_None, true);
	}

	// ひっくり返ったままなら起こす
	if (Up.Z < 0.35 && Vel.Size() < 150.0) { FlipTime += Dt; } else { FlipTime = 0.f; }
	if (FlipTime > 2.f && !bWrecked)
	{
		FlipTime = 0.f;
		SetActorLocationAndRotation(GetActorLocation() + FVector(0.0, 0.0, CenterZ + 40.0), FRotator(0.0, GetActorRotation().Yaw, 0.0), false, nullptr, ETeleportType::TeleportPhysics);
		Body->SetPhysicsAngularVelocityInDegrees(FVector::ZeroVector);
	}
}

void ABasouVehicle::TickWater(float DeltaSeconds)
{
	const UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	const float Dt = FMath::Clamp(DeltaSeconds, 0.001f, 0.05f);
	const FVector P = GroundLocation();
	const FBasouWaterPoint W = D->WaterAt(P);
	const bool bHorse = Def.Style == TEXT("horse");
	const double H = FMath::Max(40.0, Def.Dims.Y * 100.0);
	const double Dep = W.IsWet() && W.Kind != EBasouWater::Ditch ? W.Z - P.Z : 0.0;
	if (Dep < 6.0)
	{
		SunkTime = 0.f;
		if (Dep > 0.0) { return; }
		Fill = FMath::Max(0.0, Fill - Dt * 0.12);
		DryTime += Dt;
		if (bFlooded && DryTime > 3.f)
		{
			bFlooded = false;
			if (GetDriver() && !bWrecked && EngineAudio->GetSound() && !EngineAudio->IsPlaying()) { EngineAudio->Play(); }
		}
		return;
	}
	DryTime = 0.f;
	const FVector V = Body->GetPhysicsLinearVelocity();
	const double Speed = V.Size2D();
	const double K = FMath::Clamp(Dep / H, 0.0, 1.0);

	// 水の抵抗。深く速いほど重い。深ければ流れに運ばれる
	const double Hold = 1.0 - FMath::Exp(-(0.5 + 3.4 * K) * FMath::Min(1.0, K * 2.2) * Dt * (1.0 + Speed * 0.0012));
	const double Carry = FMath::Clamp(Dep / (H * 0.35), 0.0, 1.0);
	FVector Next = V + (W.Flow * Carry - V) * Hold;
	Next.Z = V.Z * FMath::Exp(-2.6 * K * Dt);
	Body->SetPhysicsLinearVelocity(Next);
	if (Dep > H * 0.3) { Body->SetPhysicsAngularVelocityInRadians(Body->GetPhysicsAngularVelocityInRadians(NAME_None) * FMath::Exp(-1.5 * K * Dt), false, NAME_None); }

	// 四すみの浮力。車内に水が入るにつれて沈む。前（エンジン側）から先に沈む
	if (Dep > H * 0.45) { Fill = FMath::Min(1.0, Fill + Dt / (Def.Style == TEXT("car") ? 11.0 : 2.5)); }
	const double Lift = bHorse ? 1.25 : 1.75 - 1.25 * Fill;
	const double Corner = Def.Mass * 980.0 * Lift / 4.0;
	if (Dep > H * 0.12)
	{
		for (int32 I = 0; I < 4; ++I)
		{
			const bool bFront = I < 2;
			const FVector At = GetActorTransform().TransformPosition(FVector((bFront ? 40.0 : -40.0) * Def.Dims.Z, (I % 2 == 0 ? -42.0 : 42.0) * Def.Dims.X, -CenterZ));
			double Z = W.Z;
			D->WaterHeight(At, Z);
			const double S = FMath::Clamp((Z - At.Z - H * 0.08) / (H * 0.8), 0.0, 1.0);
			if (S > 0.0) { Body->AddForceAtLocation(FVector(0.0, 0.0, Corner * S * (bFront && !bHorse ? 0.93 : 1.05)), At); }
		}
	}

	ABasouGameMode* G = Mode();
	ABasouFx* Fx = G ? G->GetFx() : nullptr;
	const FVector Fwd = GetActorForwardVector().GetSafeNormal2D();
	const FVector Right(-Fwd.Y, Fwd.X, 0.0);
	SprayWait -= Dt;
	SplashWait -= Dt;
	BubbleWait -= Dt;
	if (Speed > 120.0 && Dep < H && SprayWait <= 0.f && Fx)
	{
		SprayWait = 0.045f;
		SpraySide = -SpraySide;
		const FVector At = FVector(P.X, P.Y, W.Z + 4.0) + Fwd * (Def.Dims.Z * 36.0 * (FwdSpeed < 0.f ? -1.0 : 1.0)) + Right * (Def.Dims.X * 50.0 * SpraySide);
		Fx->Burst(EBasouFx::Spray, At, static_cast<float>(FMath::Clamp(Speed / 800.0, 0.25, 1.7) * (0.45 + Def.Dims.X * 0.4)), V * 0.35 + Right * (SpraySide * 130.0));
		if (Speed > 400.0 && SplashWait <= 0.f && G)
		{
			SplashWait = 0.5f;
			G->PlaySfx(TEXT("splash"), At, static_cast<float>(FMath::Clamp(Speed / 1600.0, 0.15, 0.6)));
		}
	}
	if (bFlooded && Dep > H * 0.5 && Dep < H * 1.6 && BubbleWait <= 0.f)
	{
		BubbleWait = 0.22f;
		const FVector At = FVector(P.X, P.Y, W.Z + 3.0) + Fwd * (Rng.FRandRange(-40.f, 40.f) * Def.Dims.Z) + Right * (Rng.FRandRange(-40.f, 40.f) * Def.Dims.X);
		if (Fx) { Fx->Burst(EBasouFx::Spray, At, 0.3f); }
		if (G && Rng.FRand() < 0.3f) { G->PlaySfx(TEXT("bubble"), At, 0.4f, Rng.FRandRange(0.8f, 1.2f)); }
	}

	if (bHorse) { return; }
	if (Dep > H * 0.45 && !bFlooded)
	{
		bFlooded = true;
		EngineAudio->Stop();
		if (G && GetDriver() && GetDriver() == G->GetUme()) { G->Say(TEXT("ウメ"), TEXT("エンジンが[[溺れた]]。")); }
	}
	if (Dep > H * 0.8)
	{
		// 沈む前に、乗っている人は窓から出て泳ぐ
		const TArray<TObjectPtr<ABasouCharacter>> All = Occupants;
		for (ABasouCharacter* C : All) { if (C) { Exit(C, true); } }
	}
	if (bFlooded && !GetDriver())
	{
		// 沈んで乗り捨てられた車は、ウメが離れてしばらくしたら片づける（任務の車は残す）
		if (bIsPolice) { SetSiren(false); }
		SunkTime += Dt;
		if (SunkTime > 60.f && (!bPersistent || bIsPolice) && G && G->GetUme() && FVector::Dist(G->GetUme()->GetActorLocation(), P) > 6000.0) { Destroy(); }
	}
}

void ABasouVehicle::TickHitPeople(float DeltaSeconds)
{
	ABasouGameMode* G = Mode();
	const FVector Vel = GetVelocity();
	const double Speed = Vel.Size();
	if (!G || Speed < 350.0) { return; }
	const FTransform Inv = GetActorTransform().Inverse();
	const FVector Ext(Def.Dims.Z * 50.0, Def.Dims.X * 50.0, Def.Dims.Y * 50.0);
	const FVector LocalVel = Inv.TransformVectorNoScale(Vel) * (DeltaSeconds * 1.5);
	for (ABasouCharacter* C : G->GetCharacters())
	{
		if (!IsValid(C) || C->IsDown() || C->GetVehicle()) { continue; }
		const FVector P = Inv.TransformPosition(C->GetActorLocation());
		if (P.X > Ext.X + 35.0 + FMath::Max(0.0, LocalVel.X) || P.X < -Ext.X - 35.0 + FMath::Min(0.0, LocalVel.X)) { continue; }
		if (FMath::Abs(P.Y) > Ext.Y + 28.0 || FMath::Abs(P.Z) > Ext.Z + 90.0) { continue; }
		FBasouHit H;
		H.Damage = static_cast<float>(FMath::Clamp((Speed - 200.0) * 0.05, 5.0, 90.0));
		H.Dir = Vel.GetSafeNormal();
		H.Force = static_cast<float>(FMath::Clamp(Speed * 1.05, 660.0, 2200.0));
		H.Point = C->GetActorLocation();
		H.From = GetDriver() ? static_cast<AActor*>(GetDriver()) : static_cast<AActor*>(this);
		H.Weapon = TEXT("vehicle");
		H.Type = EBasouHitType::Vehicle;
		G->ApplyHit(C, H);
		if (GetDriver() == G->GetUme()) { G->ReportCrime(TEXT("hitrun"), C->GetActorLocation(), 3); }
	}

	// 進む先の小物（コーン・ゴミ袋・看板など）をはね飛ばす
	FHitResult Hit;
	FCollisionQueryParams Params(FName(TEXT("BasouProps")), false);
	Params.AddIgnoredActor(this);
	const FVector Dir = Vel.GetSafeNormal();
	const FVector Start = GetActorLocation() + FVector(0.0, 0.0, -20.0);
	const double Reach = FMath::Abs(FVector::DotProduct(Dir, GetActorForwardVector())) * Ext.X + 60.0 + Speed * DeltaSeconds * 2.0;
	if (GetWorld()->SweepSingleByObjectType(Hit, Start, Start + Dir * Reach, FQuat::Identity, FCollisionObjectQueryParams(ECC_WorldStatic), FCollisionShape::MakeSphere(static_cast<float>(Ext.Y * 0.85)), Params))
	{
		if (ABasouInstanceGroup* Group = Cast<ABasouInstanceGroup>(Hit.GetActor()))
		{
			if (Group->Knock(Hit.Item, Vel * 0.9 + FVector(0.0, 0.0, 180.0), Speed) && GetDriver() == G->GetUme())
			{
				Body->AddImpulse(-Dir * FMath::Min(Speed * 0.04, 60.0), NAME_None, true);
				G->ReportCrime(TEXT("property"), Hit.ImpactPoint, 1);
			}
		}
	}
}

void ABasouVehicle::TickVisuals(float DeltaSeconds)
{
	const float R = static_cast<float>(Def.WheelRadius * 100.0);
	WheelSpin = FMath::Fmod(WheelSpin + FMath::RadiansToDegrees(FwdSpeed * DeltaSeconds / FMath::Max(5.f, R)), 360.f);
	const float SteerDeg = static_cast<float>(Def.SteerMaxDeg) * SteerSmooth;
	for (int32 I = 0; I < Wheels.Num(); ++I)
	{
		const bool bFront = WheelBase[I].X > 0.0;
		const bool bLeft = WheelBase[I].Y < 0.0;
		const int32 Ray = (bFront ? 0 : 2) + (bLeft ? 0 : 1);
		Wheels[I]->SetRelativeLocation(WheelBase[I] + FVector(0.0, 0.0, WheelDrop[Ray]));
		// 車軸 = 車のY軸。回転 → 切れ角 → モデルの向き(-90)の順に合成する
		const FQuat Spin(FVector(0.0, 1.0, 0.0), FMath::DegreesToRadians(static_cast<double>(WheelSpin)));
		const FQuat Turn(FVector(0.0, 0.0, 1.0), FMath::DegreesToRadians(static_cast<double>(bFront ? SteerDeg : 0.f)));
		const FQuat Base(FVector(0.0, 0.0, 1.0), FMath::DegreesToRadians(-90.0));
		Wheels[I]->SetRelativeRotation(Turn * Spin * Base);
	}
	if (Legs.Num() == 4 && Shins.Num() == 4) { TickHorse(DeltaSeconds); }
	else if (Legs.Num() > 0)
	{
		LegPhase += DeltaSeconds * FMath::Clamp(FMath::Abs(FwdSpeed) / 130.f, 0.f, 9.f) * (FwdSpeed < 0.f ? -1.f : 1.f);
		const float Amp = FMath::Clamp(FMath::Abs(FwdSpeed) / 900.f, 0.f, 1.f) * 34.f;
		for (int32 I = 0; I < Legs.Num(); ++I)
		{
			const float Off = (I == 0 || I == 3) ? 0.f : UE_PI;
			const FQuat Swing(FVector(0.0, 1.0, 0.0), FMath::DegreesToRadians(static_cast<double>(FMath::Sin(LegPhase + Off) * Amp)));
			const FQuat Base(FVector(0.0, 0.0, 1.0), FMath::DegreesToRadians(-90.0));
			Legs[I]->SetRelativeRotation(Swing * Base);
		}
	}
	if (Def.Style == TEXT("bike"))
	{
		Lean = FMath::FInterpTo(Lean, SteerSmooth * FMath::Clamp(FMath::Abs(FwdSpeed) / 900.f, 0.f, 1.f) * 24.f, DeltaSeconds, 6.f);
		const FQuat LeanQ(FVector(1.0, 0.0, 0.0), FMath::DegreesToRadians(static_cast<double>(-Lean)));   // 右へ曲がるとき右へ倒す
		const FQuat Base(FVector(0.0, 0.0, 1.0), FMath::DegreesToRadians(-90.0));
		Shell->SetRelativeRotation(LeanQ * Base);
	}
	if (EngineAudio->IsPlaying())
	{
		EngineAudio->SetPitchMultiplier(0.7f + FMath::Clamp(FMath::Abs(FwdSpeed) / 2200.f, 0.f, 1.3f) + FMath::Abs(Throttle) * 0.15f);
		EngineAudio->SetVolumeMultiplier(0.35f + FMath::Abs(Throttle) * 0.3f);
	}
	if (bSiren)
	{
		const float T = static_cast<float>(GetWorld()->GetTimeSeconds());
		SirenLight->SetIntensity(FMath::Sin(T * 9.f) > 0.f ? 60000.f : 4000.f);
	}
	const ABasouGameMode* G = Mode();
	HeadLight->SetVisibility(G && G->IsNight() && GetDriver() != nullptr && Def.Style != TEXT("horse"));
}

void ABasouVehicle::TickHorse(float DeltaSeconds)
{
	AirTime = Grounded == 0 ? AirTime + DeltaSeconds : 0.f;
	const UBasouData* D = UBasouData::Get(this);
	const FTransform Here = GetActorTransform();
	const FVector Foot = GroundLocation();
	// 橋や石段の上では、地面の高さの表を足もとに使わない
	const bool bFlat = D && AirTime < 0.06f && FMath::Abs(D->GroundZ(Foot.X, Foot.Y) - Foot.Z) < 30.0;
	Gait.Step(FwdSpeed * 0.01, FMath::Min(DeltaSeconds, 0.05f), AirTime > 0.06f, [this, D, &Here, bFlat](int I, double Z)
	{
		if (!bFlat) { return 0.0; }
		const FVector P = Here.TransformPosition(FVector(Z * 100.0, -ShinX[I], -CenterZ));
		return (D->GroundZ(P.X, P.Y) - P.Z) * 0.01;
	});
	const double C = FMath::Cos(Gait.Pitch);
	const double S = FMath::Sin(Gait.Pitch);
	// モデルの点（X は cm、Y=上 と Z=前 は m）に体の上下と傾きを掛けて置く。モデルの X 軸まわり = 車の Y 軸まわり、Z 軸まわり = X 軸の逆まわり
	auto Put = [this, C, S](UStaticMeshComponent* Part, double X, double Y, double Z, double AngX, double AngZ)
	{
		if (!Part) { return; }
		const FQuat Q = FQuat(FVector(0.0, 1.0, 0.0), Gait.Pitch + AngX) * FQuat(FVector(1.0, 0.0, 0.0), -AngZ) * FQuat(FVector(0.0, 0.0, 1.0), FMath::DegreesToRadians(-90.0));
		Part->SetRelativeLocationAndRotation(FVector((Y * S + Z * C) * 100.0, -X, (Gait.BodyY + Y * C - Z * S) * 100.0 - CenterZ), Q);
	};
	Put(Shell, 0.0, 0.0, 0.0, 0.0, 0.0);
	for (int32 I = 0; I < 4; ++I)
	{
		const BasouHorse::FLeg& L = Gait.Legs[I];
		Put(Legs[I], LegX[I], L.OutY, L.OutZ, L.Thigh, 0.0);
		const double Ct = FMath::Cos(L.Thigh);
		const double St = FMath::Sin(L.Thigh);
		Put(Shins[I], ShinX[I], L.OutY + L.KneeY * Ct - L.KneeZ * St, L.OutZ + L.KneeY * St + L.KneeZ * Ct, L.Shin, 0.0);
	}
	const double Ny = NeckPos.Z * 0.01;
	const double Nz = NeckPos.Y * 0.01;
	Put(NeckPart, NeckPos.X, Ny, Nz, Gait.Neck, 0.0);
	const double Cn = FMath::Cos(Gait.Neck);
	const double Sn = FMath::Sin(Gait.Neck);
	Put(HeadPart, NeckPos.X + HeadOff.X, Ny + (HeadOff.Z * Cn - HeadOff.Y * Sn) * 0.01, Nz + (HeadOff.Z * Sn + HeadOff.Y * Cn) * 0.01, Gait.Head, 0.0);
	Put(TailPart, TailPos.X, TailPos.Z * 0.01, TailPos.Y * 0.01, Gait.TailX, Gait.TailZ);
	// 乗っている人も、背中の上下についていく
	for (int32 I = 0; I < Occupants.Num(); ++I)
	{
		ABasouCharacter* Who = Occupants[I];
		if (IsValid(Who) && Who->GetVehicle() == this && Def.Seats.IsValidIndex(I)) { Who->SetSeatOffset(ModelToLocal(Def.Seats[I]) + FVector(0.0, 0.0, Gait.BodyY * 100.0)); }
	}
}

void ABasouVehicle::OnBodyHit(UPrimitiveComponent* HitComponent, AActor* OtherActor, UPrimitiveComponent* OtherComp, FVector NormalImpulse, const FHitResult& Hit)
{
	if (HitCooldown > 0.f || bWrecked) { return; }
	const double Dv = NormalImpulse.Size() / FMath::Max(1.0, Def.Mass);   // 速さの変化 cm/s
	// 着地のような下からの衝撃は軽く見る
	const double Scale = FMath::Abs(NormalImpulse.GetSafeNormal().Z) > 0.7 ? 0.3 : 1.0;
	if (Dv * Scale < 320.0) { return; }
	HitCooldown = 0.25f;
	Hp -= static_cast<float>((Dv * Scale - 250.0) * 0.07);
	ABasouGameMode* G = Mode();
	if (!G) { return; }
	G->PlaySfx(TEXT("crash"), Hit.ImpactPoint, static_cast<float>(FMath::Clamp(Dv / 1200.0, 0.3, 1.0)));
	if (ABasouFx* Fx = G->GetFx()) { Fx->Burst(EBasouFx::Spark, Hit.ImpactPoint, 1.f); }
	G->OnVehicleCrash(this, static_cast<float>(Dv));
	if (ABasouTarget* Wall = Cast<ABasouTarget>(OtherActor))
	{
		FBasouHit H;
		H.Damage = static_cast<float>(Dv * 0.09);
		H.From = GetDriver();
		H.Type = EBasouHitType::Vehicle;
		Wall->ReceiveHit(H);
	}
	if (GetDriver() && GetDriver() == G->GetUme())
	{
		G->Shake(static_cast<float>(FMath::Clamp(Dv / 1500.0, 0.15, 0.8)));
		if (ABasouVehicle* Other = Cast<ABasouVehicle>(OtherActor))
		{
			FBasouHit H;
			H.Damage = static_cast<float>((Dv - 250.0) * 0.06);
			H.Force = 0.f;
			H.From = GetDriver();
			H.Type = EBasouHitType::Vehicle;
			Other->ReceiveHit(H);
			G->ReportCrime(TEXT("property"), Hit.ImpactPoint, 2);
		}
		// むき出しの乗り物は激突すると投げ出される
		if (Def.IsBike() && Dv > 900.0) { GetDriver()->KnockDown(GetVelocity() + FVector(0.0, 0.0, 300.0), 2.f); }
	}
}

void ABasouVehicle::ReceiveHit(const FBasouHit& Hit)
{
	if (bWrecked) { return; }
	Hp -= Hit.Damage;
	if (Hit.Force > 1.f) { Body->AddImpulse(Hit.Dir * Hit.Force * FMath::Min(1.0, 500.0 / Def.Mass), NAME_None, true); }
}

void ABasouVehicle::Explode()
{
	if (bWrecked) { return; }
	bWrecked = true;
	Hp = 0.f;
	WreckTime = 0.f;
	SetSiren(false);
	EngineAudio->Stop();
	for (int32 I = 0; I < Occupants.Num(); ++I)
	{
		if (ABasouCharacter* C = Occupants[I])
		{
			Exit(C, true);
			C->KnockDown(FVector(Rng.FRandRange(-300.f, 300.f), Rng.FRandRange(-300.f, 300.f), 850.f), 5.f);
		}
	}
	Body->AddImpulse(FVector(0.0, 0.0, 520.0), NAME_None, true);
	Body->AddTorqueInRadians(FVector(Rng.FRandRange(-90.f, 90.f), Rng.FRandRange(-90.f, 90.f), 0.f), NAME_None, true);
	if (ABasouGameMode* G = Mode())
	{
		if (UBasouData* D = UBasouData::Get(this))
		{
			if (UMaterialInterface* Burnt = D->LoadMaterial(TEXT("M_Burnt")))
			{
				for (int32 I = 0; I < Shell->GetNumMaterials(); ++I) { Shell->SetMaterial(I, Burnt); }
			}
		}
		G->Explode(GetActorLocation(), 650.f, 60.f, 900.f, this);
		G->OnVehicleDestroyed(this);
	}
}

void ABasouVehicle::FellOutOfWorld(const UDamageType& DmgType)
{
	const UBasouData* D = UBasouData::Get(this);
	if (!D) { return; }
	const FBasouRoadPoint R = D->Roads.Nearest(GetActorLocation());
	SetActorLocation(D->SnapToGround(R.Edge >= 0 ? R.Pos : D->SpawnPos) + FVector(0.0, 0.0, CenterZ + 60.0), false, nullptr, ETeleportType::TeleportPhysics);
	Body->SetPhysicsLinearVelocity(FVector::ZeroVector);
}

void ABasouVehicle::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	HitCooldown = FMath::Max(0.f, HitCooldown - DeltaSeconds);
	if (!bWrecked && GetDriver() && Drive != EBasouDrive::None) { TickAuto(DeltaSeconds); }
	TickPhysics(DeltaSeconds);
	TickWater(DeltaSeconds);
	if (IsActorBeingDestroyed()) { return; }
	if (!bWrecked) { TickHitPeople(DeltaSeconds); }
	TickVisuals(DeltaSeconds);

	if (!bWrecked && Hp <= 0.f)
	{
		BurnTime += DeltaSeconds;
		if (ABasouGameMode* G = Mode())
		{
			if (ABasouFx* Fx = G->GetFx()) { if (Rng.FRand() < DeltaSeconds * 14.f) { Fx->Burst(EBasouFx::Fire, GetActorLocation() + GetActorForwardVector() * Def.Dims.Z * 30.0, 0.7f); } }
		}
		if (BurnTime > 4.f) { Explode(); }
	}
	if (bWrecked) { WreckTime += DeltaSeconds; if (WreckTime > 40.f && !bPersistent) { Destroy(); } }
}
