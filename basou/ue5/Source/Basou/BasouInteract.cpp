#include "BasouInteract.h"
#include "BasouGameMode.h"
#include "BasouHUD.h"
#include "BasouPlayer.h"
#include "BasouVehicle.h"
#include "Components/SceneComponent.h"
#include "Engine/World.h"

ABasouInteractions::ABasouInteractions()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

const FBasouInteract* ABasouInteractions::Find()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const ABasouPlayer* P = G ? G->GetUme() : nullptr;
	if (!P || P->IsDown() || !P->HasControl()) { return nullptr; }
	const FVector Me = P->BodyLocation();
	const FBasouInteract* Best = nullptr;
	double BestScore = -1.0e9;
	for (const TPair<FName, FBasouInteract>& Pair : Items)
	{
		const FBasouInteract& I = Pair.Value;
		if (P->GetVehicle() && !I.bFromVehicle) { continue; }
		const FVector At = I.Where();
		const double D = FVector::Dist2D(At, Me);
		if (D > I.Radius || FMath::Abs(At.Z - Me.Z) > 400.0) { continue; }
		if (I.Enabled && !I.Enabled()) { continue; }
		const double Score = I.Priority * 1000.0 - D;
		if (Score > BestScore) { BestScore = Score; Best = &I; }
	}
	return Best;
}

void ABasouInteractions::Use(FName Id)
{
	// 実行中に自分を取り消すことがあるので、関数を写し取ってから呼ぶ
	const FBasouInteract* I = Items.Find(Id);
	if (!I) { return; }
	const TFunction<void()> Fn = I->Use;
	if (Fn) { Fn(); }
}

bool ABasouInteractions::Press()
{
	const FBasouInteract* I = Find();
	if (!I) { return false; }
	const FName Id = I->Id;
	if (I->Hold <= 0.f) { Use(Id); return true; }
	bHolding = true;
	HoldingId = Id;
	HoldTime = 0.f;
	return true;
}

void ABasouInteractions::Release()
{
	bHolding = false;
	HoldTime = 0.f;
}

void ABasouInteractions::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	ABasouHUD* H = ABasouHUD::Get(this);
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	if (!H || !G) { return; }
	const FBasouInteract* I = Find();
	if (!I)
	{
		Release();
		const ABasouPlayer* P = G->GetUme();
		if (P && P->HasControl() && !P->IsDown() && !P->GetVehicle())
		{
			if (const ABasouVehicle* V = G->NearestVehicle(P->GetActorLocation(), 330.0, true))
			{
				H->Prompt(FString::Printf(TEXT("F　%s%s"), *V->GetDef().Name, V->GetDriver() ? TEXT("を拝借する") : TEXT("に乗る")), 0.f);
				return;
			}
		}
		H->Prompt(FString(), 0.f);
		return;
	}
	if (bHolding && I->Id == HoldingId)
	{
		HoldTime += DeltaSeconds;
		H->Prompt(I->HoldLabel.IsEmpty() ? I->Label : I->HoldLabel, FMath::Clamp(HoldTime / FMath::Max(0.05f, I->Hold), 0.01f, 1.f));
		if (HoldTime >= I->Hold) { const FName Id = I->Id; Release(); Use(Id); }
		return;
	}
	bHolding = false;
	H->Prompt(TEXT("E　") + I->Label + (I->Hold > 0.f ? TEXT("（長押し）") : TEXT("")), 0.f);
}
