#include "BasouActivities.h"
#include "Basou.h"
#include "BasouData.h"
#include "BasouFx.h"
#include "BasouGameInstance.h"
#include "BasouGameMode.h"
#include "BasouHUD.h"
#include "BasouInteract.h"
#include "BasouMissionRunner.h"
#include "BasouPlayer.h"
#include "BasouPolice.h"
#include "BasouSky.h"
#include "BasouVehicle.h"
#include "BasouWorldActors.h"
#include "Components/SceneComponent.h"
#include "Engine/World.h"
#include "Misc/DateTime.h"

namespace
{
	ABasouGameMode* ModeOf(const AActor* A) { return A->GetWorld()->GetAuthGameMode<ABasouGameMode>(); }
	float Rand01(FRandomStream& R) { return R.FRand(); }
}

ABasouActivities::ABasouActivities()
{
	PrimaryActorTick.bCanEverTick = true;
	RootComponent = CreateDefaultSubobject<USceneComponent>(TEXT("Root"));
}

void ABasouActivities::BeginPlay()
{
	Super::BeginPlay();
	Rng.Initialize(static_cast<int32>(FDateTime::Now().GetTicks() & 0x7fffffff));
	RegisterPlaces();
}

// ── 場所の登録 ─────────────────────────────────────────

void ABasouActivities::RegisterPlaces()
{
	ABasouGameMode* G = ModeOf(this);
	const UBasouData* D = UBasouData::Get(this);
	ABasouInteractions* I = G ? G->GetInteractions() : nullptr;
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (!I || !D || !GI) { return; }
	const FBasouJson A = D->Activities;
	auto Free = [this, G]() { return !IsPlaying() && (!G->GetMissions() || !G->GetMissions()->IsCutscene()); };
	auto Hour = [G]() { return G->GetSky() ? G->GetSky()->GetHour() : 12.f; };
	auto Add = [I](const FString& Id, const FVector& P, float Radius, int32 Pri, float Hold, const FString& Label, TFunction<bool()> En, TFunction<void()> Use, bool bCar = false)
	{
		FBasouInteract N;
		N.Id = FName(*Id);
		N.Where = [P]() { return P; };
		N.Radius = Radius;
		N.Priority = Pri;
		N.Hold = Hold;
		N.Label = Label;
		N.bFromVehicle = bCar;
		N.Enabled = MoveTemp(En);
		N.Use = MoveTemp(Use);
		I->Register(N);
	};

	// 店
	const FBasouJson Shops = D->Shops.Get(TEXT("shops"));
	for (const FString& Key : Shops.Keys())
	{
		const FBasouJson S = Shops.Get(*Key);
		FVector P;
		double H = 0.0;
		if (!S.Has(TEXT("poi")) || !D->ResolvePlace(S, P, H)) { continue; }
		const FName Id(*Key);
		Add(TEXT("shop_") + Key, P, 330.f, 1, 0.f, S.Str(TEXT("name")), Free, [this, Id]() { OpenShop(Id); }, S.Bool(TEXT("vehicle")));
	}

	// 寝床と縁側
	for (const TCHAR* K : { TEXT("bed"), TEXT("porch") })
	{
		FVector P;
		double H = 0.0;
		if (D->ResolvePlace(A.Get(TEXT("sleep")).Get(K), P, H)) { Add(FString(TEXT("sleep_")) + K, P, 230.f, 2, 0.f, TEXT("ひと休みする（記録もつける）"), Free, [this]() { SleepMenu(); }); }
	}

	// 村バス
	const FBasouJson Travel = A.Get(TEXT("travel"));
	for (const FBasouJson& T : Travel.Arr(TEXT("to")))
	{
		const FBasouPoi* Poi = D->FindPoi(FName(*T.AsStr()));
		if (!Poi) { continue; }
		const FVector P = D->SnapToGround(Poi->Pos + FVector(FMath::Sin(Poi->Heading) * 1500.0 + FMath::Cos(Poi->Heading) * 500.0, FMath::Cos(Poi->Heading) * 1500.0 - FMath::Sin(Poi->Heading) * 500.0, 0.0));
		const FName Id = Poi->Id;
		Add(TEXT("bus_") + Id.ToString(), P, 220.f, 0, 0.f, TEXT("村バスに乗る"), Free, [this, Id]() { BusMenu(Id); });
	}

	// 自動販売機
	int32 N = 0;
	const FBasouJson Inst = D->World.Get(TEXT("instances"));
	const int32 VendPrice = static_cast<int32>(A.Get(TEXT("vending")).Num(TEXT("price"), 130.0));
	for (const FBasouJson& V : Inst.Arr(TEXT("jihanki")))
	{
		const TArray<FBasouJson> C = V.AsArray();
		if (C.Num() < 3) { continue; }
		Add(FString::Printf(TEXT("vend_%d"), N++), BasouMath::ToUE(C[0].AsNum(), C[1].AsNum(), C[2].AsNum()), 190.f, 0, 0.f, FString::Printf(TEXT("お茶を買う（%d円）"), VendPrice), Free, [this, G, GI, VendPrice]()
		{
			if (!GI->SpendYen(VendPrice)) { G->Toast(TEXT("小銭が足りない")); return; }
			GI->AddItem(TEXT("ocha"), 1);
			G->PlayUi(TEXT("buy"));
			G->Toast(TEXT("お茶を手に入れた（Pキーで飲める）"));
			if (Rand01(Rng) < 0.12f) { GI->AddItem(TEXT("ocha"), 1); G->Toast(TEXT("当たり。もう一本出た")); }
		});
	}
	// 無人販売台
	N = 0;
	for (const FBasouJson& V : Inst.Arr(TEXT("mujin")))
	{
		const TArray<FBasouJson> C = V.AsArray();
		if (C.Num() < 3) { continue; }
		Add(FString::Printf(TEXT("mujin_%d"), N++), BasouMath::ToUE(C[0].AsNum(), C[1].AsNum(), C[2].AsNum()), 220.f, 0, 0.f, TEXT("野菜の無人販売台"), Free, [this, G, GI]()
		{
			ABasouHUD* H = ABasouHUD::Get(this);
			if (!H) { return; }
			TArray<FBasouChoice> O;
			O.Add({ TEXT("100円入れて一袋もらう"), TEXT("正しい村人"), 100, GI->GetYen() >= 100 });
			O.Add({ TEXT("入れたふりをして一袋もらう"), TEXT("誰も見ていない。たぶん"), 0, true });
			H->Choice(TEXT("一袋百円。誰も見ていない。"), O, [G, GI](int32 Pick)
			{
				if (Pick < 0) { return; }
				if (Pick == 0) { GI->SpendYen(100); GI->AddReputation(1.f); }
				else { const ABasouPlayer* U = G->GetUme(); G->ReportCrime(TEXT("theft"), U ? U->GetActorLocation() : FVector::ZeroVector, 1); }
				GI->AddItem(TEXT("yasai"), 1);
				G->Toast(TEXT("野菜を一袋もらった"));
			});
		});
	}

	// 地蔵（お供え）
	TArray<FVector> Jizo;
	for (const FBasouJson& V : Inst.Arr(TEXT("jizo"))) { const TArray<FBasouJson> C = V.AsArray(); if (C.Num() >= 3) { Jizo.Add(BasouMath::ToUE(C[0].AsNum(), C[1].AsNum(), C[2].AsNum())); } }
	const FBasouJson Jz = A.Get(TEXT("jizo"));
	const int32 Total = static_cast<int32>(Jz.Num(TEXT("total"), 24.0));
	for (const FBasouJson& V : Jz.Arr(TEXT("extra")))
	{
		FVector P;
		double H = 0.0;
		if (Jizo.Num() < Total && D->ResolvePlace(V, P, H))
		{
			Jizo.Add(P);
			if (ABasouPickup* K = GetWorld()->SpawnActor<ABasouPickup>(ABasouPickup::StaticClass(), FTransform(P))) { K->Setup(TEXT("jizo"), TEXT("scenery"), NAME_None, 1.f, false); }
		}
	}
	JizoTotal = Jizo.Num();
	const int32 Each = static_cast<int32>(Jz.Num(TEXT("each"), 300.0));
	const int32 Reward = static_cast<int32>(Jz.Num(TEXT("reward"), 24000.0));
	for (int32 K = 0; K < Jizo.Num(); ++K)
	{
		const FName Id(*FString::Printf(TEXT("jizo_%d"), K));
		Add(Id.ToString(), Jizo[K], 210.f, 1, 0.6f, TEXT("手を合わせる"), [Free, GI, Id]() { return Free() && !GI->IsCollected(Id); }, [this, G, GI, Id, Each, Reward]()
		{
			GI->Collect(Id);
			if (ABasouPlayer* U = G->GetUme()) { U->PlayClip(TEXT("bow"), 0.15f); U->Heal(30.f); }
			GI->AddYen(Each);
			const int32 Got = GI->NumCollected(TEXT("jizo_"));
			G->PlayUi(TEXT("jizo"));
			G->Toast(FString::Printf(TEXT("地蔵 %d / %d　ご利益 +%d円"), Got, JizoTotal, Each));
			if (Got == JizoTotal) { GI->AddYen(Reward); G->Say(TEXT("ウメ"), TEXT("全員に挨拶したよ。……[[一人だけ]]、返事をした。")); }
		});
	}

	// 秘密の場所
	for (const FBasouJson& S : A.Arr(TEXT("secrets")))
	{
		FVector P;
		double H = 0.0;
		if (!D->ResolvePlace(S.Get(TEXT("near")), P, H)) { continue; }
		const FName Id(*(TEXT("secret_") + S.Str(TEXT("id"))));
		Add(Id.ToString(), P, 320.f, 3, static_cast<float>(S.Num(TEXT("hold"), 1.0)), S.Str(TEXT("label"), TEXT("調べる")), [Free, GI, Id]() { return Free() && !GI->IsCollected(Id); }, [G, GI, Id, S]()
		{
			GI->Collect(Id);
			if (S.Has(TEXT("yen"))) { GI->AddYen(static_cast<int64>(S.Num(TEXT("yen")))); }
			if (S.Has(TEXT("item"))) { if (ABasouPlayer* U = G->GetUme()) { U->GiveWeapon(FName(*S.Str(TEXT("item"))), 0, true); } }
			GI->AddReputation(static_cast<float>(S.Num(TEXT("rep"))));
			G->PlayUi(TEXT("secret"));
			G->Say(TEXT("ウメ"), S.Str(TEXT("text")), 6.f);
			G->Toast(TEXT("秘密の場所：") + S.Str(TEXT("name")));
		});
	}

	// 別荘の金目の物（任務の外でも持ち出せる）
	for (const FBasouJson& L : A.Get(TEXT("loot")).Arr(TEXT("villa")))
	{
		const FBasouPoi* Poi = D->FindPoi(TEXT("villa"));
		if (!Poi) { break; }
		const double F = L.Num(TEXT("front")) * 100.0;
		const double Sd = L.Num(TEXT("side")) * 100.0;
		const double Hd = Poi->Heading;
		const double Up = L.Num(TEXT("up")) * 100.0;      // 家具の上に置く高さ（土の高さから）
		FVector P = Poi->Pos + FVector(FMath::Sin(Hd) * F + FMath::Cos(Hd) * Sd, FMath::Cos(Hd) * F - FMath::Sin(Hd) * Sd, 0.0);
		P = Up != 0.0 ? FVector(P.X, P.Y, D->GroundZ(P.X, P.Y) + Up) : D->SnapToGround(P);
		const FString Item = L.Str(TEXT("item"));
		const FName Id(*(TEXT("villa_") + Item));
		if (GI->IsCollected(Id)) { continue; }
		ABasouPickup* K = GetWorld()->SpawnActor<ABasouPickup>(ABasouPickup::StaticClass(), FTransform(P));
		if (K) { K->Setup(FName(*L.Str(TEXT("model"))), TEXT("scenery"), Id, 1.f, false); }
		const FBasouItemDef* Def = GI->ItemDef(FName(*Item));
		const FString Name = Def ? Def->Name : FString(TEXT("金目の物"));
		TWeakObjectPtr<ABasouPickup> Weak = K;
		Add(Id.ToString(), P, 190.f, 1, static_cast<float>(L.Num(TEXT("hold"), 0.8)), Name + TEXT("を拝借する"), [Free, GI, Id, G]() { return Free() && !GI->IsCollected(Id) && !(G->GetMissions() && G->GetMissions()->IsRunning()); }, [G, GI, Id, Item, Name, Weak]()
		{
			GI->Collect(Id);
			GI->AddItem(FName(*Item), 1);
			if (ABasouPickup* Pk = Weak.Get()) { Pk->Destroy(); }
			const ABasouPlayer* U = G->GetUme();
			G->ReportCrime(TEXT("theft"), U ? U->GetActorLocation() : FVector::ZeroVector, 2);
			G->Toast(Name + TEXT("を拝借した（質屋で売れる）"));
		});
	}

	// 遊び
	auto Prize = [G, GI](int64 Yen) { return [G, GI, Yen](const FBasouMiniResult& R) { if (R.bWin && Yen > 0) { GI->AddYen(Yen); G->Toast(FString::Printf(TEXT("賞金 +%lld円"), Yen)); } }; };
	N = 0;
	for (const FBasouJson& S : A.Get(TEXT("fishing")).Arr(TEXT("spots")))
	{
		FVector P;
		double H = 0.0;
		if (!D->ResolvePlace(S, P, H)) { continue; }
		Add(FString::Printf(TEXT("fish_%d"), N++), P, 420.f, 1, 0.f, TEXT("釣りをする"), Free, [this, S, Prize]() { PlayMini(TEXT("fishing"), S, Prize(0)); });
	}
	auto AddGame = [&](const TCHAR* Id, const FBasouJson& Place, const TCHAR* Label, const TCHAR* Game, double Fee, int64 Yen, const FBasouJson& Hours)
	{
		FVector P;
		double H = 0.0;
		if (!D->ResolvePlace(Place, P, H)) { return; }
		const TArray<FBasouJson> Hr = Hours.AsArray();
		const double From = Hr.Num() >= 2 ? Hr[0].AsNum() : 0.0;
		const double To = Hr.Num() >= 2 ? Hr[1].AsNum() : 24.0;
		const FName GameId(Game);
		Add(Id, P, 420.f, 1, 0.f, Label, Free, [this, G, GI, Hour, From, To, Fee, Yen, GameId, Prize]()
		{
			if (Hour() < From || Hour() >= To) { G->Toast(FString::Printf(TEXT("%.0f時から%.0f時まで"), From, To)); return; }
			if (Fee > 0.0 && !GI->SpendYen(static_cast<int64>(Fee))) { G->Toast(TEXT("お金が足りない")); return; }
			PlayMini(GameId, FBasouJson(), Prize(Yen));
		});
	};
	const FBasouJson Ta = A.Get(TEXT("taiso"));
	AddGame(TEXT("game_taiso"), Ta, TEXT("朝の体操に加わる"), TEXT("taiso"), 0.0, 800, Ta.Get(TEXT("hours")));
	const FBasouJson Gb = A.Get(TEXT("gateball"));
	AddGame(TEXT("game_gateball"), Gb, TEXT("ゲートボールに加わる（200円）"), TEXT("gateball"), Gb.Num(TEXT("fee"), 200.0), static_cast<int64>(Gb.Num(TEXT("prize"), 2000.0)), Gb.Get(TEXT("hours")));
	const FBasouJson Dk = A.Get(TEXT("daikon"));
	AddGame(TEXT("game_daikon"), Dk.Get(TEXT("at")), TEXT("大根抜きを手伝う"), TEXT("daikon"), 0.0, 0, Dk.Get(TEXT("hours")));

	// 草競馬の窓口
	const FBasouJson Race = A.Get(TEXT("race"));
	FVector Desk;
	double Hd = 0.0;
	if (D->ResolvePlace(Race.Get(TEXT("desk")), Desk, Hd))
	{
		Add(TEXT("game_race"), Desk, 420.f, 1, 0.f, TEXT("草競馬の窓口"), Free, [this, G, GI, Race]()
		{
			ABasouHUD* H = ABasouHUD::Get(this);
			if (!H) { return; }
			TArray<FBasouChoice> O;
			const TArray<FBasouJson> Hs = Race.Arr(TEXT("horses"));
			const bool bCan = GI->GetYen() >= 1000;
			for (const FBasouJson& Hr : Hs) { O.Add({ Hr.Str(TEXT("name")), Hr.Str(TEXT("note")), 1000, bCan }); }
			O.Add({ TEXT("自分で馬に乗って出る"), TEXT("参加料。三着まで賞金"), static_cast<int32>(Race.Num(TEXT("fee"), 800.0)), GI->GetYen() >= 800 });
			H->Choice(TEXT("どれに賭けますか（一口千円）"), O, [this, G, GI, Race, Hs](int32 Pick)
			{
				if (Pick < 0) { return; }
				if (Pick < Hs.Num())
				{
					GI->SpendYen(1000);
					const double Ab = Hs[Pick].Num(TEXT("ability"), 0.5);
					const int64 Pay = static_cast<int64>(FMath::RoundToInt(static_cast<float>(FMath::Clamp(3.2 / FMath::Max(0.15, Ab), 1.4, 12.0) * 10.0))) * 100;
					PlayMini(TEXT("horserace"), FBasouJson::Parse(FString::Printf(TEXT("{\"horse\":%d}"), Pick)), [G, GI, Pay](const FBasouMiniResult& R)
					{
						if (R.Score == 1) { GI->AddYen(Pay); G->Toast(FString::Printf(TEXT("的中！ +%lld円"), Pay)); }
						else { G->Toast(TEXT("外れ。馬券は焚きつけになる")); }
					});
					return;
				}
				GI->SpendYen(static_cast<int64>(Race.Num(TEXT("fee"), 800.0)));
				PlayMini(TEXT("horserace"), FBasouJson::Parse(TEXT("{\"ride\":true,\"need\":3}")), [G, GI, Race](const FBasouMiniResult& R)
				{
					const TArray<FBasouJson> Pz = Race.Arr(TEXT("prize"));
					if (R.Score >= 1 && R.Score <= Pz.Num()) { const int64 Y = static_cast<int64>(Pz[R.Score - 1].AsNum()); GI->AddYen(Y); G->Toast(FString::Printf(TEXT("%d着　賞金 +%lld円"), R.Score, Y)); }
				});
			});
		});
	}
}

// ── 店・寝る・バス ─────────────────────────────────────

void ABasouActivities::OpenShop(FName Shop)
{
	ABasouGameMode* G = ModeOf(this);
	ABasouHUD* H = ABasouHUD::Get(this);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!H || !GI || !U) { return; }
	if (!GI->IsShopOpen(Shop, G->GetSky() ? G->GetSky()->GetHour() : 12.f)) { G->Toast(GI->ShopName(Shop) + TEXT("　本日の営業は終わりました")); return; }
	const bool bCar = U->GetVehicle() || G->NearestVehicle(U->GetActorLocation(), 1400.0, false);
	const TArray<FBasouShopRow> Rows = GI->Catalog(Shop, bCar);
	TArray<FBasouChoice> O;
	for (const FBasouShopRow& R : Rows) { O.Add({ R.Label, R.Sub, R.Cost, R.bEnabled }); }
	const bool bBuys = GI->SellList(Shop).Num() > 0;
	if (bBuys) { O.Add({ TEXT("持ち物を売る"), TEXT("値段は店が決める"), 0, true }); }
	H->Choice(GI->ShopName(Shop) + TEXT("\n") + GI->ShopGreet(Shop), O, [this, G, GI, Shop, Rows](int32 Pick)
	{
		if (Pick < 0) { return; }
		if (Pick >= Rows.Num()) { ShopSell(Shop); return; }
		const FBasouShopRow& R = Rows[Pick];
		if (!GI->SpendYen(R.Cost)) { G->Toast(TEXT("お金が足りない")); return; }
		G->PlayUi(TEXT("buy"));
		if (R.Kind == FBasouShopRow::EKind::Service) { DoService(Shop, R.Id, R.Cost); return; }
		GI->GrantItem(R.Id);
		G->Toast(R.Label + TEXT("を買った"));
		OpenShop(Shop);
	});
}

void ABasouActivities::ShopSell(FName Shop)
{
	ABasouGameMode* G = ModeOf(this);
	ABasouHUD* H = ABasouHUD::Get(this);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (!H || !GI) { return; }
	const TArray<FBasouShopRow> Rows = GI->SellList(Shop);
	if (Rows.Num() == 0) { G->Toast(TEXT("売れる物がない")); return; }
	TArray<FBasouChoice> O;
	for (const FBasouShopRow& R : Rows) { O.Add({ R.Label, FString::Printf(TEXT("%d円で引き取り"), R.Cost), 0, true }); }
	H->Choice(TEXT("何を売りますか"), O, [this, G, GI, Shop, Rows](int32 Pick)
	{
		if (Pick < 0 || !Rows.IsValidIndex(Pick)) { return; }
		GI->AddItem(Rows[Pick].Id, -1);
		GI->AddYen(Rows[Pick].Cost);
		G->PlayUi(TEXT("buy"));
		if (GI->SellList(Shop).Num() > 0) { ShopSell(Shop); }
	});
}

void ABasouActivities::DoService(FName Shop, FName Service, int32 Cost)
{
	ABasouGameMode* G = ModeOf(this);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const UBasouData* D = UBasouData::Get(this);
	ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !GI || !D) { return; }
	ABasouVehicle* V = U->GetVehicle() ? U->GetVehicle() : G->NearestVehicle(U->GetActorLocation(), 1400.0, false);
	const FString Id = Service.ToString();
	auto Bring = [&](FName Type)
	{
		const FBasouJson S = D->Shops.Get(TEXT("shops")).Get(*Shop.ToString());
		const FBasouPoi* Poi = D->FindPoi(FName(*S.Str(TEXT("poi"))));
		if (!Poi) { return; }
		const double Hd = Poi->Heading;
		const FVector P = D->SnapToGround(Poi->Pos + FVector(FMath::Sin(Hd) * 1200.0 + FMath::Cos(Hd) * 600.0, FMath::Cos(Hd) * 1200.0 - FMath::Sin(Hd) * 600.0, 0.0));
		if (ABasouVehicle* N = G->SpawnVehicle(Type, P, BasouMath::HeadingToYaw(Hd + 1.57))) { N->bPersistent = true; }
		G->Toast(TEXT("店の前に用意してもらった"));
	};
	if (Id == TEXT("heal")) { U->Heal(1000.f); G->Say(TEXT("白石先生"), TEXT("次は[[予約]]してから倒れてください。")); }
	else if (Id == TEXT("repair") && V) { V->Repair(1.f); G->Toast(TEXT("すっかり直った")); }
	else if (Id == TEXT("wash") && V) { V->Repair(0.5f); G->Toast(TEXT("ぴかぴかになった")); }
	else if (Id == TEXT("repaint") && V)
	{
		V->SetPaint(FLinearColor::MakeFromHSV8(static_cast<uint8>(Rng.RandRange(0, 255)), static_cast<uint8>(Rng.RandRange(60, 190)), static_cast<uint8>(Rng.RandRange(90, 230))));
		if (G->GetPolice()) { G->GetPolice()->Clear(); }
		G->Say(TEXT("丸山剛"), TEXT("色が変わった。だから[[別の車]]だ。そういう村だ。"));
	}
	else if (Id == TEXT("mod_senior")) { GI->SetFlag(TEXT("mod_senior")); Bring(TEXT("seniorcar_mod")); }
	else if (Id == TEXT("mod_boost") && V) { V->AddMod(1.5f, 1.25f); G->Toast(TEXT("過給機がついた")); }
	else if (Id == TEXT("call_senior")) { Bring(GI->HasFlag(TEXT("mod_senior")) ? FName(TEXT("seniorcar_mod")) : FName(TEXT("seniorcar"))); }
	else if (Id == TEXT("rent_keitora")) { Bring(TEXT("keitora")); }
	else if (Id == TEXT("bath"))
	{
		U->Heal(1000.f);
		U->AddStamina(100.f);
		if (G->GetPolice()) { G->GetPolice()->Clear(); }
		if (G->GetSky()) { G->GetSky()->SetTime(G->GetSky()->GetHour() + 1.f); }
		G->Say(TEXT("ウメ"), TEXT("いい湯だった。……[[全部]]、流れたね。"));
	}
	else { GI->AddYen(Cost); G->Toast(TEXT("いまは頼めない（お金は返してもらった）")); }
}

void ABasouActivities::SleepMenu()
{
	ABasouHUD* H = ABasouHUD::Get(this);
	ABasouGameMode* G = ModeOf(this);
	if (!H || !G) { return; }
	TArray<FBasouChoice> O;
	O.Add({ TEXT("朝まで寝る（6時）"), TEXT("体力回復・記録"), 0, true });
	O.Add({ TEXT("昼まで寝る（12時）"), TEXT("体力回復・記録"), 0, true });
	O.Add({ TEXT("夜まで寝る（20時）"), TEXT("体力回復・記録"), 0, true });
	O.Add({ TEXT("記録だけつける"), TEXT("寝ない"), 0, true });
	H->Choice(TEXT("ひと休み"), O, [this, G](int32 Pick)
	{
		if (Pick < 0) { return; }
		static const float Hours[] = { 6.f, 12.f, 20.f };
		ABasouSky* Sky = G->GetSky();
		ABasouPlayer* U = G->GetUme();
		if (Pick < 3 && Sky && U)
		{
			const int32 Day = Sky->GetDay() + (Sky->GetHour() >= Hours[Pick] ? 1 : 0);
			Sky->SetTime(Hours[Pick], Day);
			U->Heal(1000.f);
			U->AddStamina(100.f);
			if (UBasouGameInstance* GI = UBasouGameInstance::Get(this))
			{
				const FName Paid(*FString::Printf(TEXT("pension_%d"), Day / 2));
				if (Day % 2 == 0 && !GI->HasFlag(Paid)) { GI->SetFlag(Paid); GI->AddYen(6500); G->Toast(TEXT("[年金] 偶数日の振り込み +6,500円")); }
			}
		}
		G->SaveNow();
	});
}

void ABasouActivities::BusMenu(FName From)
{
	ABasouHUD* H = ABasouHUD::Get(this);
	ABasouGameMode* G = ModeOf(this);
	const UBasouData* D = UBasouData::Get(this);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (!H || !G || !D || !GI) { return; }
	if (G->GetPolice() && G->GetPolice()->GetLevel() > 0) { G->Toast(TEXT("手配中は乗せてもらえない")); return; }
	if (G->GetMissions() && G->GetMissions()->IsRunning()) { G->Toast(TEXT("任務の途中は乗れない")); return; }
	const FBasouJson T = D->Activities.Get(TEXT("travel"));
	const int32 Fare = static_cast<int32>(T.Num(TEXT("fare"), 200.0));
	TArray<FBasouChoice> O;
	TArray<FName> Ids;
	for (const FBasouJson& V : T.Arr(TEXT("to")))
	{
		const FBasouPoi* P = D->FindPoi(FName(*V.AsStr()));
		if (!P || P->Id == From) { continue; }
		Ids.Add(P->Id);
		O.Add({ P->Name, TEXT(""), Fare, GI->GetYen() >= Fare });
	}
	H->Choice(TEXT("村バス　どこまで行きますか"), O, [G, D, GI, Fare, Ids](int32 Pick)
	{
		if (!Ids.IsValidIndex(Pick)) { return; }
		const FBasouPoi* P = D->FindPoi(Ids[Pick]);
		ABasouPlayer* U = G->GetUme();
		if (!P || !U || !GI->SpendYen(Fare)) { return; }
		U->Relocate(D->SnapToGround(P->Pos + FVector(FMath::Sin(P->Heading), FMath::Cos(P->Heading), 0.0) * 1500.0), BasouMath::HeadingToYaw(P->Heading + UE_DOUBLE_PI));
		if (G->GetSky()) { G->GetSky()->SetTime(G->GetSky()->GetHour() + 0.3f); }
	});
}

// ── 遊び ───────────────────────────────────────────────

bool ABasouActivities::PlayMini(FName Name, const FBasouJson& Opts, TFunction<void(const FBasouMiniResult&)> OnDone)
{
	ABasouGameMode* G = ModeOf(this);
	const UBasouData* D = UBasouData::Get(this);
	ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (View.bOn || !U || !D) { return false; }
	Mini = Name;
	MiniOpts = Opts;
	MiniDone = MoveTemp(OnDone);
	MiniTime = 0.f;
	Score = Combo = Turn = Stage = RivalScore = 0;
	StageTime = 0.f;
	EndWait = -1.f;
	Power = 0.f;
	bHeld = false;
	Notes.Reset();
	Horses.Reset();
	View = FBasouMiniView();
	View.bOn = true;
	if (U->GetVehicle()) { U->GetVehicle()->Exit(U, true); }
	U->SetControl(false);

	const FBasouJson A = D->Activities;
	if (Mini == TEXT("taiso"))
	{
		const FString Song = Opts.Str(TEXT("song"), TEXT("taiso1"));
		const FBasouJson S = A.Get(TEXT("songs")).Get(*Song);
		View.Title = S.Str(TEXT("title"), TEXT("八重咲体操"));
		View.Help = TEXT("印が左の輪に重なったら、同じ向きのキー（A S W D）");
		Need = static_cast<int32>(Opts.Num(TEXT("need"), 5000.0));
		const float Step = 60.f / static_cast<float>(S.Num(TEXT("bpm"), 112.0)) * 0.5f;
		float T = 3.f;
		const FString Chart = S.Str(TEXT("chart"), TEXT("U...D...L...R...|U...D...L...R...|U.U.D.D.L.L.R.R."));
		for (int32 Ci = 0; Ci < Chart.Len(); ++Ci)
		{
			const TCHAR C = Chart[Ci];
			if (C == TEXT('|')) { continue; }
			const int32 Dir = C == TEXT('L') ? 0 : C == TEXT('D') ? 1 : C == TEXT('U') ? 2 : C == TEXT('R') ? 3 : -1;
			if (Dir >= 0) { Notes.Add({ Dir, T, false }); }
			T += Step;
		}
		Moves.Reset();
		for (const FBasouJson& M : S.Arr(TEXT("moves"))) { Moves.Add(M.AsStr()); }
		U->PlayClip(FName(*S.Str(TEXT("anim"), TEXT("taiso"))), 0.3f, true);
	}
	else if (Mini == TEXT("horserace"))
	{
		bRide = Opts.Bool(TEXT("ride"));
		Need = static_cast<int32>(Opts.Num(TEXT("need"), 3.0));
		MyHorse = static_cast<int32>(Opts.Num(TEXT("horse"), bRide ? 0.0 : -1.0));
		View.Title = TEXT("八重咲草競馬");
		View.Help = bRide ? TEXT("スペースを押している間、追う。スタミナが切れると伸びない") : TEXT("見届けるだけ。声は届いている");
		for (const FBasouJson& H : A.Get(TEXT("race")).Arr(TEXT("horses")))
		{
			Horses.Add({ H.Str(TEXT("name")), static_cast<float>(H.Num(TEXT("ability"), 0.5)), static_cast<float>(H.Num(TEXT("style"), 0.5)), 0.f, Rng.FRandRange(-0.05f, 0.05f), 0.f, UBasouData::ParseColor(H.Str(TEXT("cap")), FLinearColor::White) });
		}
		if (Horses.Num() == 0) { for (int32 I = 0; I < 6; ++I) { Horses.Add({ FString::Printf(TEXT("%d番"), I + 1), Rng.FRandRange(0.3f, 0.7f), 0.5f, 0.f, 0.f, 0.f, FLinearColor::White }); } }
		MyHorse = FMath::Clamp(MyHorse, -1, Horses.Num() - 1);
		Power = 1.f;
	}
	else if (Mini == TEXT("gateball"))
	{
		View.Title = TEXT("ゲートボール");
		View.Help = TEXT("針が色の範囲に来たらスペースで打つ。真ん中ほど良い");
		Turns = static_cast<int32>(Opts.Num(TEXT("turns"), 5.0));
		NextSwing();
	}
	else if (Mini == TEXT("fishing"))
	{
		View.Title = TEXT("釣り");
		View.Help = TEXT("浮きが沈んだらスペース。あとは押して巻き、赤くなる前にゆるめる");
		StageTime = Rng.FRandRange(2.5f, 7.f);
		U->PlayClip(TEXT("fish"), 0.3f, true);
	}
	else
	{
		Mini = TEXT("daikon");
		View.Title = TEXT("大根抜き");
		View.Help = TEXT("スペースを連打して引き抜く");
		StageTime = static_cast<float>(FMath::Min(30.0, A.Get(TEXT("daikon")).Num(TEXT("sec"), 30.0)));
		Need = static_cast<int32>(Opts.Num(TEXT("need"), 6.0));
		U->PlayClip(TEXT("farm"), 0.2f, true);
	}
	return true;
}

void ABasouActivities::Finish(bool bWin, const FString& Reason)
{
	if (EndWait >= 0.f) { return; }
	bEndWin = bWin;
	EndReason = Reason;
	EndWait = 2.f;
	View.Info = Reason;
	if (ABasouGameMode* G = ModeOf(this)) { G->PlayUi(bWin ? TEXT("mission_pass") : TEXT("mission_fail"), 0.6f); }
}

void ABasouActivities::StopMini()
{
	if (!View.bOn) { return; }
	View.bOn = false;
	MiniDone = nullptr;
	if (ABasouGameMode* G = ModeOf(this)) { if (ABasouPlayer* U = G->GetUme()) { U->StopClip(0.2f); if (!U->IsRespawning()) { U->SetControl(true); } } }
}

void ABasouActivities::MiniKey(EBasouMiniKey Key, bool bDown)
{
	if (!View.bOn || EndWait >= 0.f) { return; }
	if (Key == EBasouMiniKey::Cancel) { if (bDown) { Finish(false, TEXT("やめておいた")); } return; }
	if (Key == EBasouMiniKey::Ok) { bHeld = bDown; }
	if (!bDown) { return; }
	ABasouGameMode* G = ModeOf(this);
	if (Mini == TEXT("taiso"))
	{
		if (Key == EBasouMiniKey::Ok) { return; }
		const int32 Dir = static_cast<int32>(Key);
		FNote* Best = nullptr;
		float BestD = 0.24f;
		for (FNote& N : Notes) { const float D = FMath::Abs(N.Time - MiniTime); if (!N.bDone && N.Dir == Dir && D < BestD) { BestD = D; Best = &N; } }
		if (Best)
		{
			Best->bDone = true;
			++Combo;
			const int32 Pt = BestD < 0.07f ? 150 : BestD < 0.14f ? 100 : 50;
			Score += Pt + FMath::Min(50, Combo * 2);
			View.Info = Pt == 150 ? TEXT("お見事") : Pt == 100 ? TEXT("よし") : TEXT("惜しい");
			G->PlayUi(TEXT("beat"), 0.5f);
		}
		else { Combo = 0; View.Info = TEXT("関節が鳴った"); }
	}
	else if (Mini == TEXT("gateball") && Key == EBasouMiniKey::Ok && Stage == 0)
	{
		const float Mid = (View.ZoneA + View.ZoneB) * 0.5f;
		const float Half = (View.ZoneB - View.ZoneA) * 0.5f;
		const float Off = FMath::Abs(View.Needle - Mid);
		const int32 Pt = Off < Half * 0.35f ? 2 : Off < Half ? 1 : 0;
		Score += Pt;
		View.Info = Pt == 2 ? TEXT("上がり！ 2点") : Pt == 1 ? TEXT("門を通った 1点") : TEXT("石に当たった");
		G->PlayUi(TEXT("mallet"), 0.8f);
		if (ABasouPlayer* U = G->GetUme()) { U->PlayClip(TEXT("swing"), 0.1f); }
		const float Lv = static_cast<float>(MiniOpts.Num(TEXT("level"), 0.45));
		RivalScore += Rng.FRand() < Lv ? (Rng.FRand() < 0.35f ? 2 : 1) : 0;
		Stage = 1;
		StageTime = 1.3f;
	}
	else if (Mini == TEXT("fishing") && Key == EBasouMiniKey::Ok)
	{
		if (Stage == 0) { View.Info = TEXT("早すぎた"); StageTime = Rng.FRandRange(2.5f, 6.f); }
		else if (Stage == 1) { Stage = 2; StageTime = 0.f; Power = 0.35f; View.Info = TEXT("かかった！"); G->PlayUi(TEXT("splash"), 0.7f); }
	}
	else if (Mini == TEXT("daikon") && Key == EBasouMiniKey::Ok) { Power += 0.125f; }
}

void ABasouActivities::NextSwing()
{
	Stage = 0;
	const float Wd = FMath::Max(0.1f, 0.24f - Turn * 0.015f);
	View.ZoneA = Rng.FRandRange(0.08f, 0.92f - Wd);
	View.ZoneB = View.ZoneA + Wd;
}

void ABasouActivities::TickRhythm(float Dt)
{
	View.Notes.Reset();
	bool bLeft = false;
	for (FNote& N : Notes)
	{
		if (!N.bDone && MiniTime - N.Time > 0.24f) { N.bDone = true; Combo = 0; }
		if (!N.bDone) { bLeft = true; const float X = (N.Time - MiniTime) / 2.4f; if (X < 1.f) { View.Notes.Add({ N.Dir, X, false }); } }
	}
	View.GaugeLabel = FString::Printf(TEXT("%d / %d点　連続%d"), Score, Need, Combo);
	View.Gauge = FMath::Clamp(static_cast<float>(Score) / FMath::Max(1, Need), 0.f, 1.f);
	if (Moves.Num() > 0 && FMath::Frac(MiniTime / 4.f) < 0.02f) { View.Info = Moves[static_cast<int32>(MiniTime / 4.f) % Moves.Num()]; }
	if (!bLeft) { Finish(Score >= Need, Score >= Need ? TEXT("格が違った") : TEXT("足がつった")); }
}

void ABasouActivities::TickRace(float Dt)
{
	const float T = MiniTime - 3.f;
	View.Info = T < 0.f ? FString::Printf(TEXT("発走まで %d"), FMath::CeilToInt(-T)) : View.Info;
	if (T < 0.f) { return; }
	int32 Done = 0;
	const bool bRig = MiniOpts.Bool(TEXT("rig"));
	for (int32 I = 0; I < Horses.Num(); ++I)
	{
		FHorse& H = Horses[I];
		if (H.Finish > 0.f) { ++Done; continue; }
		// style: 0=先行 1=追い込み
		const float Late = H.Pos > 0.6f ? H.Style : 1.f - H.Style;
		float V = 0.036f + 0.007f * H.Ability + 0.006f * Late + H.Burst * 0.06f;
		if (Rng.FRand() < Dt * 0.7f) { H.Burst = Rng.FRandRange(-0.06f, 0.07f); }
		if (I == MyHorse && bRide)
		{
			const bool bPush = bHeld && Power > 0.02f;
			Power = FMath::Clamp(Power + (bPush ? -0.085f : 0.05f) * Dt, 0.f, 1.f);
			V = 0.0385f + (bPush ? 0.0125f : 0.f) - (Power <= 0.02f ? 0.007f : 0.f);
		}
		// 八百長: ゴール前で草を食べ始める
		if (bRig && I == MyHorse && H.Pos > 0.86f) { V = 0.f; View.Info = H.Name + TEXT("　草を食べている"); }
		H.Pos = FMath::Min(1.f, H.Pos + V * Dt);
		if (H.Pos >= 1.f) { H.Finish = MiniTime; }
	}
	View.Lanes.Reset();
	int32 Rank = 1;
	for (int32 I = 0; I < Horses.Num(); ++I)
	{
		View.Lanes.Add({ Horses[I].Name, Horses[I].Pos, Horses[I].Color, I == MyHorse });
		if (MyHorse >= 0 && I != MyHorse)
		{
			const FHorse& M = Horses[MyHorse];
			const FHorse& O = Horses[I];
			if (O.Finish > 0.f ? (M.Finish <= 0.f || O.Finish < M.Finish) : (M.Finish <= 0.f && O.Pos > M.Pos)) { ++Rank; }
		}
	}
	if (bRide) { View.Gauge = Power; View.GaugeLabel = TEXT("馬の元気"); }
	if (!bRig || MyHorse < 0 || Horses[MyHorse].Pos < 0.86f) { View.Info = MyHorse >= 0 ? FString::Printf(TEXT("いま %d 着目"), Rank) : TEXT("直線に入った"); }
	const bool bMineDone = MyHorse >= 0 && Horses[MyHorse].Finish > 0.f;
	if (bMineDone || Done >= Horses.Num() - 1)
	{
		Score = Rank;
		if (bRide) { Finish(Rank <= Need, FString::Printf(TEXT("%d着"), Rank)); }
		else { Finish(true, MyHorse >= 0 ? FString::Printf(TEXT("%s　%d着"), *Horses[MyHorse].Name, Rank) : TEXT("確定")); }
	}
}

void ABasouActivities::TickSwing(float Dt)
{
	if (Stage == 0)
	{
		const float Sp = 0.75f + Turn * 0.09f;
		const float P = FMath::Fmod(MiniTime * Sp, 2.f);
		View.Needle = P < 1.f ? P : 2.f - P;
	}
	else
	{
		StageTime -= Dt;
		if (StageTime <= 0.f)
		{
			++Turn;
			if (Turn >= Turns) { const bool bW = Score > RivalScore; Finish(bW, FString::Printf(TEXT("%d 対 %d　%s"), Score, RivalScore, bW ? TEXT("勝ち") : TEXT("負け"))); return; }
			NextSwing();
		}
	}
	View.GaugeLabel = FString::Printf(TEXT("%d打目／%d　ウメ %d ― %d %s"), FMath::Min(Turn + 1, Turns), Turns, Score, RivalScore, *MiniOpts.Str(TEXT("rival"), TEXT("上区チーム")));
	View.Gauge = 0.f;
}

void ABasouActivities::TickFish(float Dt)
{
	ABasouGameMode* G = ModeOf(this);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const UBasouData* D = UBasouData::Get(this);
	if (Stage == 0)
	{
		StageTime -= Dt;
		if (View.Info.IsEmpty()) { View.Info = TEXT("………"); }
		if (StageTime <= 0.f)
		{
			Stage = 1;
			StageTime = 0.85f;
			View.Info = TEXT("いま！");
			G->PlayUi(TEXT("splash"), 0.5f);
			// 魚の抽選 [id, 重み, 引きの強さ]
			const TArray<FBasouJson> T = D ? D->Activities.Get(TEXT("fishing")).Arr(TEXT("table")) : TArray<FBasouJson>();
			double Sum = 0.0;
			for (const FBasouJson& R : T) { const TArray<FBasouJson> C = R.AsArray(); if (C.Num() >= 3) { Sum += C[1].AsNum(); } }
			double Pick = Rng.FRand() * Sum * (MiniOpts.Bool(TEXT("rare")) ? 0.45 : 1.0) + (MiniOpts.Bool(TEXT("rare")) ? Sum * 0.55 : 0.0);
			FishId = TEXT("haya");
			FishPull = 0.35f;
			for (const FBasouJson& R : T)
			{
				const TArray<FBasouJson> C = R.AsArray();
				if (C.Num() < 3) { continue; }
				Pick -= C[1].AsNum();
				if (Pick <= 0.0) { FishId = C[0].AsStr(); FishPull = static_cast<float>(C[2].AsNum()); break; }
			}
		}
	}
	else if (Stage == 1)
	{
		StageTime -= Dt;
		if (StageTime <= 0.f) { Finish(false, TEXT("逃げられた")); }
	}
	else
	{
		// 押すと巻ける(Turn代わりにStageTime)が糸が張る。張りすぎると切れる
		const float Pull = FishPull * (0.55f + 0.45f * FMath::Sin(MiniTime * (2.f + FishPull * 3.f)));
		Power = FMath::Clamp(Power + (bHeld ? 0.42f + Pull * 0.6f : -0.75f) * Dt, 0.f, 1.f);
		StageTime += (bHeld ? 0.24f - FishPull * 0.07f : -0.05f) * Dt;
		StageTime = FMath::Max(0.f, StageTime);
		View.Gauge = Power;
		View.GaugeLabel = FString::Printf(TEXT("糸の張り　　手元まで %d%%"), FMath::RoundToInt(FMath::Min(1.f, StageTime) * 100.f));
		if (Power >= 1.f) { Finish(false, TEXT("糸が切れた")); }
		else if (StageTime >= 1.f)
		{
			const FBasouItemDef* I = GI ? GI->ItemDef(FName(*FishId)) : nullptr;
			if (GI) { GI->AddItem(FName(*FishId), 1); GI->Collect(FName(*(TEXT("fish_") + FishId))); }
			Finish(true, (I ? I->Name : FishId) + TEXT("を釣り上げた"));
		}
	}
}

void ABasouActivities::TickPull(float Dt)
{
	ABasouGameMode* G = ModeOf(this);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	StageTime -= Dt;
	View.TimeLeft = StageTime;
	Power = FMath::Max(0.f, Power - 0.22f * Dt);
	if (Power >= 1.f)
	{
		Power = 0.f;
		++Score;
		G->PlayUi(TEXT("pull"), 0.8f);
		if (ABasouPlayer* U = G->GetUme()) { if (G->GetFx()) { G->GetFx()->Burst(EBasouFx::Mud, U->FeetLocation() + U->GetActorForwardVector() * 60.0, 1.f); } }
		View.Info = FString::Printf(TEXT("%d本目"), Score);
	}
	View.Gauge = Power;
	View.GaugeLabel = FString::Printf(TEXT("%d本 / 目標%d本"), Score, Need);
	if (StageTime <= 0.f)
	{
		if (GI) { GI->AddItem(TEXT("daikon_item"), Score / 3); GI->AddYen(Score * 90); }
		Finish(Score >= Need, FString::Printf(TEXT("%d本抜いた　手間賃 %d円"), Score, Score * 90));
	}
}

void ABasouActivities::TickStunts(float Dt)
{
	// 車で大きく跳んだら距離を測る
	ABasouGameMode* G = ModeOf(this);
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	const ABasouVehicle* V = U ? U->GetVehicle() : nullptr;
	if (!V || !GI) { bInAir = false; return; }
	if (V->IsAirborne())
	{
		if (!bInAir) { bInAir = true; JumpFrom = V->GetActorLocation(); AirTime = 0.f; }
		AirTime += Dt;
		return;
	}
	if (!bInAir) { return; }
	bInAir = false;
	const double Dist = FVector::Dist2D(V->GetActorLocation(), JumpFrom) / 100.0;
	if (AirTime < 0.55f || Dist < 7.0) { return; }      // ブラウザー版と同じ。目標が 8m の台もある
	const UBasouData* D = UBasouData::Get(this);
	const FBasouJson A = D ? D->Activities : FBasouJson();
	for (const FBasouJson& S : A.Arr(TEXT("stunts")))
	{
		const FVector P = BasouMath::ToUE(S.Num(TEXT("x")), 0.0, S.Num(TEXT("z")));
		const FName Id(*(TEXT("stunt_") + S.Str(TEXT("id"))));
		if (FVector::Dist2D(P, JumpFrom) < 1500.0 && Dist >= S.Num(TEXT("dist"), 12.0) && GI->Collect(Id))
		{
			const int32 Yen = static_cast<int32>(A.Num(TEXT("stuntReward"), 1500.0));
			GI->AddYen(Yen);
			G->PlayUi(TEXT("mission_pass"), 0.7f);
			G->Toast(FString::Printf(TEXT("大ジャンプ「%s」 %.0fm　+%d円"), *S.Str(TEXT("name")), Dist, Yen));
			return;
		}
	}
	if (Dist > 10.0) { G->Toast(FString::Printf(TEXT("%.0fm 飛んだ"), Dist)); }
}

void ABasouActivities::Tick(float DeltaSeconds)
{
	Super::Tick(DeltaSeconds);
	TickStunts(DeltaSeconds);
	if (!View.bOn) { return; }
	MiniTime += DeltaSeconds;
	if (EndWait >= 0.f)
	{
		EndWait -= DeltaSeconds;
		if (EndWait < 0.f)
		{
			FBasouMiniResult R;
			R.bWin = bEndWin;
			R.Score = Score;
			R.Reason = EndReason;
			const TFunction<void(const FBasouMiniResult&)> Fn = MiniDone;
			StopMini();
			if (Fn) { Fn(R); }
		}
		return;
	}
	if (Mini == TEXT("taiso")) { TickRhythm(DeltaSeconds); }
	else if (Mini == TEXT("horserace")) { TickRace(DeltaSeconds); }
	else if (Mini == TEXT("gateball")) { TickSwing(DeltaSeconds); }
	else if (Mini == TEXT("fishing")) { TickFish(DeltaSeconds); }
	else { TickPull(DeltaSeconds); }
}
