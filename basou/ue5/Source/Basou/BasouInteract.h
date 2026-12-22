#pragma once

#include "CoreMinimal.h"
#include "GameFramework/Actor.h"
#include "BasouInteract.generated.h"

/** Eキーで反応する場所の1件 */
struct FBasouInteract
{
	FName Id;
	TFunction<FVector()> Where;
	/** 反応する距離 cm */
	float Radius = 260.f;
	int32 Priority = 0;
	/** 長押し秒（0なら一押し） */
	float Hold = 0.f;
	FString Label;
	FString HoldLabel;
	/** 乗り物に乗ったままでもよい */
	bool bFromVehicle = false;
	TFunction<bool()> Enabled;
	TFunction<void()> Use;
};

/** 近くの「できること」を1つ選んで案内を出し、Eキーで実行する */
UCLASS()
class BASOU_API ABasouInteractions : public AActor
{
	GENERATED_BODY()
public:
	ABasouInteractions();
	virtual void Tick(float DeltaSeconds) override;

	void Register(const FBasouInteract& In) { Items.Add(In.Id, In); }
	void Remove(FName Id) { Items.Remove(Id); }
	/** 押した。使えるものがあれば true */
	bool Press();
	void Release();

private:
	const FBasouInteract* Find();
	void Use(FName Id);
	TMap<FName, FBasouInteract> Items;
	FName HoldingId;
	float HoldTime = 0.f;
	bool bHolding = false;
};
