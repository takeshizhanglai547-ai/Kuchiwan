#pragma once

#include "CoreMinimal.h"
#include "Engine/GameInstance.h"
#include "GameFramework/SaveGame.h"
#include "BasouGameInstance.generated.h"

/** セーブの中身 */
UCLASS()
class BASOU_API UBasouSave : public USaveGame
{
	GENERATED_BODY()
public:
	UPROPERTY() int32 Version = 1;
	UPROPERTY() int64 Yen = 3000;
	UPROPERTY() TMap<FName, int32> Items;
	UPROPERTY() TMap<FName, int32> Ammo;
	UPROPERTY() TArray<FName> Weapons;
	UPROPERTY() TArray<FName> DoneMissions;
	UPROPERTY() TArray<FName> Collected;
	UPROPERTY() TArray<FName> Flags;
	UPROPERTY() TMap<FName, float> BestTimes;
	UPROPERTY() FVector Pos = FVector::ZeroVector;
	UPROPERTY() float Hour = 9.f;
	UPROPERTY() int32 Day = 1;
	UPROPERTY() float Hp = 100.f;
	UPROPERTY() float Reputation = 0.f;
	UPROPERTY() float MasterVolume = 0.8f;
	UPROPERTY() float LookSpeed = 1.f;
};

struct FBasouItemDef
{
	FName Id;
	FString Name;
	FString Desc;
	FString Kind;
	FString Icon;
	FName Weapon;
	FName Model;
	int32 Price = 0;
	int32 Sell = 0;
	int32 Ammo = 0;
	int32 Offer = 0;
	float Heal = 0.f;
	float Stamina = 0.f;
	FString Perk;
};

/** 店の品書きの1行 */
struct FBasouShopRow
{
	FName Id;
	FString Label;
	FString Sub;
	int32 Cost = 0;
	bool bEnabled = true;
	enum class EKind : uint8 { Item, Service, Sell } Kind = EKind::Item;
};

/** お金・持ち物・評判・セーブ。レベルを開き直しても消えない */
UCLASS()
class BASOU_API UBasouGameInstance : public UGameInstance
{
	GENERATED_BODY()
public:
	virtual void Init() override;

	static UBasouGameInstance* Get(const UObject* WorldContext);

	int64 GetYen() const { return State->Yen; }
	void AddYen(int64 Amount);
	bool SpendYen(int64 Amount);
	/** 直近の増減（HUDの表示用） */
	int64 LastDelta = 0;
	double LastDeltaTime = -100.0;

	const FBasouItemDef* ItemDef(FName Id) const { return Items.Find(Id); }
	int32 ItemCount(FName Id) const;
	void AddItem(FName Id, int32 Count);
	/** 品物を渡す（武器・弾なら装備に入れる） */
	void GrantItem(FName Id);
	/** 食べる・使う。結果の一言を返す */
	FString UseItem(FName Id);
	TArray<FName> OwnedItems() const;

	bool HasFlag(FName F) const { return State->Flags.Contains(F); }
	void SetFlag(FName F) { State->Flags.AddUnique(F); }
	bool IsMissionDone(FName Id) const { return State->DoneMissions.Contains(Id); }
	void MarkMissionDone(FName Id) { State->DoneMissions.AddUnique(Id); }
	int32 NumMissionsDone() const { return State->DoneMissions.Num(); }
	bool Collect(FName Id);
	bool IsCollected(FName Id) const { return State->Collected.Contains(Id); }
	int32 NumCollected(const FString& Prefix) const;
	void AddReputation(float D) { State->Reputation = FMath::Clamp(State->Reputation + D, -100.f, 100.f); }
	float GetReputation() const { return State->Reputation; }
	FString ReputationTitle() const;

	FString ShopName(FName Shop) const;
	FString ShopGreet(FName Shop) const;
	bool IsShopOpen(FName Shop, float Hour) const;
	TArray<FBasouShopRow> Catalog(FName Shop, bool bVehicleNear) const;
	TArray<FBasouShopRow> SellList(FName Shop) const;

	bool SaveGame();
	bool HasSave() const;
	/** 最初からやり直す（セーブは次の保存で上書き） */
	void NewGame();

	UPROPERTY() TObjectPtr<UBasouSave> State;
	/** 起動後にセーブから再開したか */
	bool bLoaded = false;

private:
	void LoadItemDefs();
	TMap<FName, FBasouItemDef> Items;
	static const TCHAR* SlotName() { return TEXT("BasouSlot1"); }
};
