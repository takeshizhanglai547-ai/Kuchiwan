#include "BasouGameInstance.h"
#include "Basou.h"
#include "BasouData.h"
#include "BasouPlayer.h"
#include "Engine/World.h"
#include "Kismet/GameplayStatics.h"

UBasouGameInstance* UBasouGameInstance::Get(const UObject* WorldContext)
{
	const UWorld* W = WorldContext ? WorldContext->GetWorld() : nullptr;
	return W ? Cast<UBasouGameInstance>(W->GetGameInstance()) : nullptr;
}

void UBasouGameInstance::Init()
{
	Super::Init();   // ここで UBasouData も初期化される
	LoadItemDefs();
	if (UGameplayStatics::DoesSaveGameExist(SlotName(), 0))
	{
		State = Cast<UBasouSave>(UGameplayStatics::LoadGameFromSlot(SlotName(), 0));
		bLoaded = State != nullptr;
		if (!State) { UE_LOG(LogBasou, Warning, TEXT("セーブデータが読めなかったので、最初から始めます。")); }
	}
	if (!State) { NewGame(); }
}

void UBasouGameInstance::NewGame()
{
	const float Volume = State ? State->MasterVolume : 0.8f;
	const float Look = State ? State->LookSpeed : 1.f;
	State = NewObject<UBasouSave>(this);
	State->MasterVolume = Volume;
	State->LookSpeed = Look;
	if (const UBasouData* D = GetSubsystem<UBasouData>()) { State->Yen = static_cast<int64>(D->Shops.Num(TEXT("startYen"), 3000.0)); }
	State->Weapons.Add(TEXT("fist"));
	State->Weapons.Add(TEXT("cane"));
	bLoaded = false;
}

void UBasouGameInstance::LoadItemDefs()
{
	const UBasouData* D = GetSubsystem<UBasouData>();
	if (!D) { UE_LOG(LogBasou, Error, TEXT("データの読み込み役がいません。")); return; }
	const FBasouJson Root = D->Shops.Get(TEXT("items"));
	for (const FString& Key : Root.Keys())
	{
		const FBasouJson V = Root.Get(*Key);
		FBasouItemDef I;
		I.Id = FName(*Key);
		I.Name = V.Str(TEXT("name"), Key);
		I.Desc = V.Str(TEXT("desc"));
		I.Kind = V.Str(TEXT("kind"));
		I.Icon = V.Str(TEXT("icon"));
		I.Weapon = FName(*V.Str(TEXT("weapon"), TEXT("None")));
		I.Model = FName(*V.Str(TEXT("model"), TEXT("None")));
		I.Price = static_cast<int32>(V.Num(TEXT("price")));
		I.Sell = static_cast<int32>(V.Num(TEXT("sell")));
		I.Ammo = static_cast<int32>(V.Num(TEXT("ammo")));
		I.Offer = static_cast<int32>(V.Num(TEXT("offer")));
		I.Heal = static_cast<float>(V.Num(TEXT("heal")));
		I.Stamina = static_cast<float>(V.Num(TEXT("stamina")));
		I.Perk = V.Str(TEXT("perk"));
		Items.Add(I.Id, I);
	}
}

void UBasouGameInstance::AddYen(int64 Amount)
{
	if (Amount == 0) { return; }
	const int64 Before = State->Yen;
	State->Yen = FMath::Max<int64>(0, State->Yen + Amount);
	LastDelta = State->Yen - Before;
	LastDeltaTime = GetWorld() ? GetWorld()->GetTimeSeconds() : 0.0;
}

bool UBasouGameInstance::SpendYen(int64 Amount)
{
	if (Amount < 0 || State->Yen < Amount) { return false; }
	AddYen(-Amount);
	return true;
}

int32 UBasouGameInstance::ItemCount(FName Id) const
{
	const int32* N = State->Items.Find(Id);
	return N ? *N : 0;
}

void UBasouGameInstance::AddItem(FName Id, int32 Count)
{
	const FBasouItemDef* D = ItemDef(Id);
	const bool bSingle = D && (D->Kind == TEXT("hat") || D->Kind == TEXT("wear"));
	const int32 N = FMath::Clamp(ItemCount(Id) + Count, 0, bSingle ? 1 : 99);
	if (N > 0) { State->Items.Add(Id, N); }
	else { State->Items.Remove(Id); }
}

void UBasouGameInstance::GrantItem(FName Id)
{
	const FBasouItemDef* D = ItemDef(Id);
	if (!D) { return; }
	if (D->Kind == TEXT("weapon") || D->Kind == TEXT("ammo"))
	{
		if (ABasouPlayer* P = Cast<ABasouPlayer>(UGameplayStatics::GetPlayerPawn(GetWorld(), 0))) { P->GiveWeapon(D->Weapon, D->Ammo, true); }
		return;
	}
	AddItem(Id, 1);
	if (!D->Perk.IsEmpty()) { SetFlag(FName(*(TEXT("perk_") + D->Perk))); }
}

FString UBasouGameInstance::UseItem(FName Id)
{
	const FBasouItemDef* D = ItemDef(Id);
	if (!D || ItemCount(Id) <= 0) { return TEXT("持っていない。"); }
	if (D->Heal > 0.f || D->Stamina > 0.f)
	{
		if (ABasouPlayer* P = Cast<ABasouPlayer>(UGameplayStatics::GetPlayerPawn(GetWorld(), 0)))
		{
			if (P->HpRatio() >= 1.f && D->Stamina <= 30.f) { return TEXT("腹はふくれている。"); }
			P->Heal(D->Heal);
			P->AddStamina(D->Stamina);
			if (!P->GetVehicle()) { P->PlayClip(TEXT("eat"), 0.15f, false, 1.f, true); }
		}
		AddItem(Id, -1);
		return D->Name + TEXT("を食べた。");
	}
	return TEXT("今は使えない。");
}

TArray<FName> UBasouGameInstance::OwnedItems() const
{
	TArray<FName> Out;
	for (const TPair<FName, int32>& P : State->Items) { if (P.Value > 0) { Out.Add(P.Key); } }
	return Out;
}

bool UBasouGameInstance::Collect(FName Id)
{
	if (State->Collected.Contains(Id)) { return false; }
	State->Collected.Add(Id);
	return true;
}

int32 UBasouGameInstance::NumCollected(const FString& Prefix) const
{
	int32 N = 0;
	for (const FName& Id : State->Collected) { if (Id.ToString().StartsWith(Prefix)) { ++N; } }
	return N;
}

FString UBasouGameInstance::ReputationTitle() const
{
	const float R = State->Reputation;
	if (R < -60.f) { return TEXT("村八分寸前"); }
	if (R < -25.f) { return TEXT("要注意人物"); }
	if (R < 15.f) { return TEXT("ふつうのばあさん"); }
	if (R < 45.f) { return TEXT("頼れるばあさん"); }
	if (R < 80.f) { return TEXT("村の顔"); }
	return TEXT("八重咲の守り神");
}

FString UBasouGameInstance::ShopName(FName Shop) const
{
	const UBasouData* D = GetSubsystem<UBasouData>();
	const FString Id = Shop.ToString();
	return D ? D->Shops.Get(TEXT("shops")).Get(*Id).Str(TEXT("name"), Id) : Id;
}

FString UBasouGameInstance::ShopGreet(FName Shop) const
{
	const UBasouData* D = GetSubsystem<UBasouData>();
	return D ? D->Shops.Get(TEXT("shops")).Get(*Shop.ToString()).Str(TEXT("greet")) : FString();
}

bool UBasouGameInstance::IsShopOpen(FName Shop, float Hour) const
{
	const UBasouData* D = GetSubsystem<UBasouData>();
	if (!D) { return false; }
	const TArray<FBasouJson> O = D->Shops.Get(TEXT("shops")).Get(*Shop.ToString()).Arr(TEXT("open"));
	return O.Num() < 2 || (Hour >= O[0].AsNum() && Hour < O[1].AsNum());
}

TArray<FBasouShopRow> UBasouGameInstance::Catalog(FName Shop, bool bVehicleNear) const
{
	TArray<FBasouShopRow> Out;
	const UBasouData* D = GetSubsystem<UBasouData>();
	if (!D) { return Out; }
	const FBasouJson S = D->Shops.Get(TEXT("shops")).Get(*Shop.ToString());
	const float Rep = State->Reputation;
	const double Mult = Rep >= 0.f ? 1.0 - 0.12 * Rep / 100.0 : 1.0 + 0.25 * -Rep / 100.0;
	auto Price = [Mult](double Base) { return FMath::Max(0, FMath::RoundToInt(static_cast<float>(Base * Mult / 10.0)) * 10); };
	for (const FBasouJson& V : S.Arr(TEXT("services")))
	{
		FBasouShopRow R;
		R.Kind = FBasouShopRow::EKind::Service;
		R.Id = FName(*V.Str(TEXT("id")));
		R.Label = V.Str(TEXT("name"));
		R.Sub = V.Str(TEXT("desc"));
		R.Cost = Price(V.Num(TEXT("price")));
		if (V.Bool(TEXT("once")) && HasFlag(R.Id)) { R.bEnabled = false; R.Sub = TEXT("済んでいる"); }
		else if (V.Bool(TEXT("needsVehicle")) && !bVehicleNear) { R.bEnabled = false; R.Sub = TEXT("乗り物を近くへ"); }
		else if (State->Yen < R.Cost) { R.bEnabled = false; R.Sub = TEXT("お金が足りない"); }
		Out.Add(R);
	}
	for (const FBasouJson& V : S.Arr(TEXT("sells")))
	{
		const FBasouItemDef* I = ItemDef(FName(*V.AsStr()));
		if (!I) { continue; }
		FBasouShopRow R;
		R.Id = I->Id;
		R.Label = I->Name;
		R.Sub = I->Desc;
		R.Cost = Price(I->Price);
		if ((I->Kind == TEXT("hat") || I->Kind == TEXT("wear")) && ItemCount(I->Id) > 0) { R.bEnabled = false; R.Sub = TEXT("持っている"); }
		else if (I->Kind == TEXT("ammo") && !State->Weapons.Contains(I->Weapon)) { R.bEnabled = false; R.Sub = TEXT("銃を持っていない"); }
		else if (State->Yen < R.Cost) { R.bEnabled = false; R.Sub = TEXT("お金が足りない"); }
		Out.Add(R);
	}
	return Out;
}

TArray<FBasouShopRow> UBasouGameInstance::SellList(FName Shop) const
{
	TArray<FBasouShopRow> Out;
	const UBasouData* D = GetSubsystem<UBasouData>();
	if (!D) { return Out; }
	const FBasouJson S = D->Shops.Get(TEXT("shops")).Get(*Shop.ToString());
	TArray<FString> Kinds;
	for (const FBasouJson& K : S.Arr(TEXT("buys"))) { Kinds.Add(K.AsStr()); }
	if (Kinds.Num() == 0) { return Out; }
	for (const TPair<FName, int32>& P : State->Items)
	{
		const FBasouItemDef* I = ItemDef(P.Key);
		if (!I || I->Sell <= 0 || P.Value <= 0) { continue; }
		if (!Kinds.Contains(I->Kind) && !(Kinds.Contains(TEXT("veg")) && I->Icon == TEXT("veg"))) { continue; }
		FBasouShopRow R;
		R.Kind = FBasouShopRow::EKind::Sell;
		R.Id = I->Id;
		R.Label = FString::Printf(TEXT("売る：%s ×%d"), *I->Name, P.Value);
		R.Sub = I->Desc;
		R.Cost = FMath::RoundToInt(static_cast<float>(I->Sell * S.Num(TEXT("rate"), 1.0) / 10.0)) * 10;
		Out.Add(R);
	}
	return Out;
}

bool UBasouGameInstance::SaveGame()
{
	const bool bOk = UGameplayStatics::SaveGameToSlot(State, SlotName(), 0);
	if (!bOk) { UE_LOG(LogBasou, Error, TEXT("セーブに失敗しました（空き容量や書き込み権限を確認してください）。")); }
	return bOk;
}

bool UBasouGameInstance::HasSave() const { return UGameplayStatics::DoesSaveGameExist(SlotName(), 0); }
