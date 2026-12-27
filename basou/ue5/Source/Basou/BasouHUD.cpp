#include "BasouHUD.h"
#include "Basou.h"
#include "BasouActivities.h"
#include "BasouData.h"
#include "BasouGameInstance.h"
#include "BasouGameMode.h"
#include "BasouMissionRunner.h"
#include "BasouNpc.h"
#include "BasouPlayer.h"
#include "BasouPolice.h"
#include "BasouPopulation.h"
#include "BasouSky.h"
#include "BasouVehicle.h"
#include "CanvasItem.h"
#include "Containers/ArrayView.h"
#include "Engine/Canvas.h"
#include "Engine/Texture2D.h"
#include "Engine/World.h"
#include "Fonts/CompositeFont.h"
#include "Fonts/FontMeasure.h"
#include "Framework/Application/SlateApplication.h"
#include "GameFramework/PlayerController.h"
#include "HAL/FileManager.h"
#include "HAL/PlatformTime.h"
#include "Kismet/GameplayStatics.h"
#include "Kismet/KismetSystemLibrary.h"
#include "Misc/Paths.h"
#include "PixelFormat.h"
#include "RenderUtils.h"
#include "Rendering/SlateRenderer.h"
#include "Styling/CoreStyle.h"
#include "TextureResource.h"

namespace
{
	const FLinearColor White(1.f, 1.f, 1.f, 1.f);
	const FLinearColor Hot(1.f, 0.16f, 0.03f, 1.f);        // 強調の赤橙
	const FLinearColor Ink(0.012f, 0.012f, 0.016f, 1.f);
	const FLinearColor Heart(0.85f, 0.03f, 0.03f, 1.f);
	const FLinearColor Stam(0.12f, 0.62f, 0.14f, 1.f);
	const FLinearColor Gold(1.f, 0.55f, 0.04f, 1.f);

	FString Commas(int64 V)
	{
		FString T = FString::Printf(TEXT("%lld"), V);
		for (int32 I = T.Len() - 3; I > 0; I -= 3) { T.InsertAt(I, TEXT(",")); }
		return T;
	}
	FLinearColor WithAlpha(const FLinearColor& C, float A) { return FLinearColor(C.R, C.G, C.B, C.A * A); }
}

ABasouHUD* ABasouHUD::Get(const UObject* WorldContext)
{
	const APlayerController* PC = UGameplayStatics::GetPlayerController(WorldContext, 0);
	return PC ? Cast<ABasouHUD>(PC->GetHUD()) : nullptr;
}

void ABasouHUD::BeginPlay()
{
	Super::BeginPlay();
	if (UBasouData* D = UBasouData::Get(this))
	{
		MapTexture = D->LoadUiTexture(TEXT("minimap"));
		MakeWaterTexture();
		LogoTexture = D->LoadUiTexture(TEXT("logo"));
	}
	// 文字: Content/Fonts に置いた .ttf/.otf → Windows の太いゴシック → エンジン標準 の順
	TArray<FString> Files;
	const FString Dir = FPaths::ProjectContentDir() / TEXT("Fonts");
	TArray<FString> Found;
	IFileManager::Get().FindFiles(Found, *(Dir / TEXT("*.ttf")), true, false);
	TArray<FString> Otf;
	IFileManager::Get().FindFiles(Otf, *(Dir / TEXT("*.otf")), true, false);
	Found.Append(Otf);
	Found.Sort();
	for (const FString& F : Found) { Files.Add(Dir / F); }
#if PLATFORM_WINDOWS
	for (const TCHAR* F : { TEXT("BIZ-UDGothicB.ttc"), TEXT("YuGothB.ttc"), TEXT("meiryob.ttc"), TEXT("msgothic.ttc") })
	{
		Files.Add(FString(TEXT("C:/Windows/Fonts/")) + F);
	}
#endif
	for (const FString& F : Files)
	{
		if (!FPaths::FileExists(F)) { continue; }
		Typeface = MakeShared<FStandaloneCompositeFont>(FName(TEXT("Regular")), FPaths::ConvertRelativePathToFull(F), EFontHinting::Default, EFontLoadingPolicy::LazyLoad);
		UE_LOG(LogBasou, Log, TEXT("文字の形: %s"), *F);
		break;
	}
	Fade = 1.f;
	FadeTarget = 0.f;
	FadeSpeed = 0.8f;
	OpenTitle();
}

void ABasouHUD::MakeWaterTexture()
{
	const UBasouData* D = UBasouData::Get(this);
	if (!D || !D->GetHydro().IsLoaded()) { return; }
	constexpr int32 N = 1024;
	TArray<uint8> Pixels;
	Pixels.SetNumZeroed(N * N * 4);
	D->GetHydro().PaintMap(N, Pixels.GetData());
	WaterTexture = UTexture2D::CreateTransient(N, N, PF_B8G8R8A8, NAME_None, TConstArrayView64<uint8>(Pixels.GetData(), Pixels.Num()));
	if (WaterTexture)
	{
		WaterTexture->SRGB = true;
		WaterTexture->UpdateResource();
	}
}

void ABasouHUD::PoiMark(const FBasouPoi& P, const FVector2D& Q, float Size)
{
	const FLinearColor Sea(0.21f, 0.55f, 1.f, 1.f);
	const FLinearColor Lamp(1.f, 0.81f, 0.39f, 1.f);
	const double Z = Size;
	const float Th = Size * 0.24f;
	if (P.Id == TEXT("harbor"))
	{
		Disc(Q.X, Q.Y, Size * 1.5f, Ink);
		Ring(Q.X, Q.Y - Size * 0.8f, Size * 0.18f, Th * 0.8f, Sea);
		Line2D(Q + FVector2D(0.0, -Z * 0.6), Q + FVector2D(0.0, Z * 0.95), Th, Sea);
		Line2D(Q + FVector2D(-Z * 0.45, -Z * 0.25), Q + FVector2D(Z * 0.45, -Z * 0.25), Th, Sea);
		for (const double S1 : { -1.0, 1.0 })
		{
			Line2D(Q + FVector2D(0.0, Z * 0.95), Q + FVector2D(S1 * Z * 0.6, Z * 0.7), Th, Sea);
			Line2D(Q + FVector2D(S1 * Z * 0.6, Z * 0.7), Q + FVector2D(S1 * Z * 0.85, Z * 0.2), Th, Sea);
		}
		return;
	}
	if (P.Id == TEXT("cape"))
	{
		Disc(Q.X, Q.Y, Size * 1.5f, Ink);
		Tri(Q + FVector2D(-Z * 0.45, Z), Q + FVector2D(Z * 0.45, Z), Q + FVector2D(0.0, -Z * 0.9), White);
		Disc(Q.X, Q.Y - Size * 0.55f, Size * 0.32f, Lamp);
		Line2D(Q + FVector2D(Z * 0.45, -Z * 0.6), Q + FVector2D(Z * 1.1, -Z * 0.85), Th, Lamp);
		Line2D(Q + FVector2D(-Z * 0.45, -Z * 0.6), Q + FVector2D(-Z * 1.1, -Z * 0.85), Th, Lamp);
		return;
	}
	if (P.Id == TEXT("beach"))
	{
		Disc(Q.X, Q.Y, Size * 1.5f, Ink);
		for (int32 R1 = 0; R1 < 2; ++R1)
		{
			for (int32 I = 0; I < 4; ++I)
			{
				const double Y = Z * (R1 == 0 ? -0.25 : 0.45);
				const double A = Z * (-1.0 + 0.5 * I);
				const double Lift = Z * 0.28;
				Line2D(Q + FVector2D(A, Y + (I % 2 ? -Lift : 0.0)), Q + FVector2D(A + Z * 0.5, Y + (I % 2 ? 0.0 : -Lift)), Th, Sea);
			}
		}
		return;
	}
	Disc(Q.X, Q.Y, Size * 0.62f, White);
}

// ── 描く道具 ───────────────────────────────────────────

FSlateFontInfo ABasouHUD::Font(float Size, float Outline) const
{
	const float Pt = FMath::Max(6.f, Size * S * 0.75f);   // 画面の画素 → ポイント
	const FFontOutlineSettings O(FMath::RoundToInt(Outline * S), Ink);
	if (Typeface.IsValid()) { return FSlateFontInfo(Typeface, Pt, FName(TEXT("Regular")), O); }
	FSlateFontInfo F = FCoreStyle::GetDefaultFontStyle("Bold", Pt);
	F.OutlineSettings = O;
	return F;
}

FVector2D ABasouHUD::Measure(const FString& T, float Size) const
{
	if (!FSlateApplication::IsInitialized() || T.IsEmpty()) { return FVector2D(0.0, Size * S); }
	const auto M = FSlateApplication::Get().GetRenderer()->GetFontMeasureService()->Measure(T, Font(Size, 0.f));
	return FVector2D(M.X, M.Y);
}

void ABasouHUD::Text(const FString& T, float X, float Y, float Size, const FLinearColor& Color, float AlignX, float Outline, float Alpha)
{
	if (T.IsEmpty() || Alpha <= 0.01f) { return; }
	const float Left = AlignX > 0.f ? X - static_cast<float>(Measure(T, Size).X) * AlignX : X;
	FCanvasTextItem Item(FVector2D(Left, Y), FText::FromString(T), Font(Size, Outline), WithAlpha(Color, Alpha));
	Item.BlendMode = SE_BLEND_Translucent;
	Canvas->DrawItem(Item);
}

TArray<ABasouHUD::FRun> ABasouHUD::SplitRuns(const FString& T)
{
	TArray<FRun> Out;
	FString Rest = T;
	while (!Rest.IsEmpty())
	{
		const int32 A = Rest.Find(TEXT("[["), ESearchCase::CaseSensitive);
		if (A == INDEX_NONE) { Out.Add({ Rest, false }); break; }
		if (A > 0) { Out.Add({ Rest.Left(A), false }); }
		Rest = Rest.Mid(A + 2);
		const int32 B = Rest.Find(TEXT("]]"), ESearchCase::CaseSensitive);
		if (B == INDEX_NONE) { Out.Add({ Rest, true }); break; }
		Out.Add({ Rest.Left(B), true });
		Rest = Rest.Mid(B + 2);
	}
	return Out;
}

float ABasouHUD::RichText(const FString& T, float CenterX, float Y, float Size, float MaxWidth, float Outline, float Alpha, bool bLeft)
{
	// 日本語は単語の切れ目がないので、文字単位で折り返す
	struct FLine { TArray<FRun> Runs; float Width = 0.f; };
	TArray<FLine> Lines;
	Lines.AddDefaulted();
	static const FString NoHead = TEXT("、。」』）！？ーっゃゅょ…");
	for (const FRun& R : SplitRuns(T))
	{
		FString Buf;
		float BufW = 0.f;
		for (int32 I = 0; I < R.Text.Len(); ++I)
		{
			const TCHAR C = R.Text[I];
			const float Cw = C == TEXT('\n') ? 0.f : static_cast<float>(Measure(FString::ConstructFromPtrSize(&C, 1), Size).X);
			int32 Dummy = 0;
			const bool bBreak = C == TEXT('\n') || (Lines.Last().Width + BufW + Cw > MaxWidth && !NoHead.FindChar(C, Dummy));
			if (bBreak)
			{
				if (!Buf.IsEmpty()) { Lines.Last().Runs.Add({ Buf, R.bHot }); Lines.Last().Width += BufW; }
				Buf.Reset();
				BufW = 0.f;
				Lines.AddDefaulted();
			}
			if (C != TEXT('\n')) { Buf.AppendChar(C); BufW += Cw; }
		}
		if (!Buf.IsEmpty()) { Lines.Last().Runs.Add({ Buf, R.bHot }); Lines.Last().Width += BufW; }
	}
	const float Lh = Size * S * 1.32f;
	for (int32 I = 0; I < Lines.Num(); ++I)
	{
		float X = bLeft ? CenterX : CenterX - Lines[I].Width * 0.5f;
		for (const FRun& R : Lines[I].Runs)
		{
			Text(R.Text, X, Y + Lh * I, Size, R.bHot ? Hot : White, 0.f, Outline, Alpha);
			X += static_cast<float>(Measure(R.Text, Size).X);
		}
	}
	return Lh * Lines.Num();
}

void ABasouHUD::Box(float X, float Y, float Wd, float Ht, const FLinearColor& C)
{
	if (Wd <= 0.f || Ht <= 0.f || C.A <= 0.004f) { return; }
	FCanvasTileItem Item(FVector2D(X, Y), FVector2D(Wd, Ht), C);
	Item.BlendMode = SE_BLEND_Translucent;
	Canvas->DrawItem(Item);
}

void ABasouHUD::Tri(const FVector2D& A, const FVector2D& B, const FVector2D& C, const FLinearColor& Col)
{
	FCanvasTriangleItem Item(A, B, C, GWhiteTexture);
	Item.SetColor(Col);
	Item.BlendMode = SE_BLEND_Translucent;
	Canvas->DrawItem(Item);
}

namespace
{
	FCanvasUVTri MakeTri(const FVector2D& A, const FVector2D& B, const FVector2D& C, const FLinearColor& Col)
	{
		FCanvasUVTri T;
		T.V0_Pos = A; T.V1_Pos = B; T.V2_Pos = C;
		T.V0_UV = T.V1_UV = T.V2_UV = FVector2D(0.5, 0.5);
		T.V0_Color = T.V1_Color = T.V2_Color = Col;
		return T;
	}
}

void ABasouHUD::Disc(float X, float Y, float R, const FLinearColor& C)
{
	TArray<FCanvasUVTri> T;
	constexpr int32 N = 32;
	const FVector2D O(X, Y);
	for (int32 I = 0; I < N; ++I)
	{
		const float A = UE_TWO_PI * I / N;
		const float B = UE_TWO_PI * (I + 1) / N;
		T.Add(MakeTri(O, O + FVector2D(FMath::Cos(A), FMath::Sin(A)) * R, O + FVector2D(FMath::Cos(B), FMath::Sin(B)) * R, C));
	}
	FCanvasTriangleItem Item(T, GWhiteTexture);
	Item.BlendMode = SE_BLEND_Translucent;
	Canvas->DrawItem(Item);
}

void ABasouHUD::Ring(float X, float Y, float R, float Thick, const FLinearColor& C, float Ratio)
{
	TArray<FCanvasUVTri> T;
	constexpr int32 N = 48;
	const FVector2D O(X, Y);
	const int32 M = FMath::CeilToInt(N * FMath::Clamp(Ratio, 0.f, 1.f));
	for (int32 I = 0; I < M; ++I)
	{
		const float A = -UE_HALF_PI + UE_TWO_PI * I / N;
		const float B = -UE_HALF_PI + UE_TWO_PI * FMath::Min(static_cast<float>(I + 1), N * Ratio) / N;
		const FVector2D Da(FMath::Cos(A), FMath::Sin(A));
		const FVector2D Db(FMath::Cos(B), FMath::Sin(B));
		T.Add(MakeTri(O + Da * R, O + Db * R, O + Db * (R + Thick), C));
		T.Add(MakeTri(O + Da * R, O + Db * (R + Thick), O + Da * (R + Thick), C));
	}
	if (T.Num() == 0) { return; }
	FCanvasTriangleItem Item(T, GWhiteTexture);
	Item.BlendMode = SE_BLEND_Translucent;
	Canvas->DrawItem(Item);
}

void ABasouHUD::Line2D(const FVector2D& A, const FVector2D& B, float Thick, const FLinearColor& C)
{
	const FVector2D D = (B - A).GetSafeNormal();
	const FVector2D N(-D.Y * Thick * 0.5, D.X * Thick * 0.5);
	Tri(A + N, B + N, B - N, C);
	Tri(A + N, B - N, A - N, C);
}

void ABasouHUD::Star(float X, float Y, float R, const FLinearColor& C)
{
	TArray<FCanvasUVTri> T;
	const FVector2D O(X, Y);
	auto P = [&](int32 I) { const float A = -UE_HALF_PI + UE_PI * I / 5.f; return O + FVector2D(FMath::Cos(A), FMath::Sin(A)) * (I % 2 ? R * 0.44f : R); };
	for (int32 I = 0; I < 10; ++I) { T.Add(MakeTri(O, P(I), P(I + 1), C)); }
	FCanvasTriangleItem Item(T, GWhiteTexture);
	Item.BlendMode = SE_BLEND_Translucent;
	Canvas->DrawItem(Item);
}

// ── 受け口 ─────────────────────────────────────────────

void ABasouHUD::Subtitle(const FString& Who, const FString& T, float Seconds)
{
	SubWho = Who;
	SubText = T;
	SubTime = Seconds > 0.f ? Seconds : FMath::Clamp(1.4f + T.Len() * 0.105f, 1.8f, 7.f);
}

void ABasouHUD::Toast(const FString& T)
{
	if (T.IsEmpty()) { return; }
	FToast N;
	N.Text = T;
	N.Time = 3.6f;
	Toasts.Add(N);
	if (Toasts.Num() > 5) { Toasts.RemoveAt(0); }
}

void ABasouHUD::Help(const FString& T, float Seconds) { HelpText = T; HelpTime = Seconds; }

void ABasouHUD::Objective(const FString& T)
{
	if (ObjectiveText.IsEmpty() || T.IsEmpty()) { ObjectiveAge = 0.f; }
	ObjectiveText = T;
}

void ABasouHUD::Bar(FName Id, const FString& Label, float Ratio)
{
	if (Ratio < 0.f) { Bars.Remove(Id); return; }
	FBar B;
	B.Label = Label;
	B.Ratio = FMath::Clamp(Ratio, 0.f, 1.f);
	Bars.Add(Id, B);
}

void ABasouHUD::BigText(const FString& T, float Seconds) { Big = T; BigTime = Seconds; }

void ABasouHUD::MissionTitle(const FString& Title, const FString& Sub)
{
	CardTitle = Title;
	CardSub = Sub;
	CardLines.Reset();
	CardTime = 3.6f;
	CardKind = 1;
}

void ABasouHUD::MissionPassed(const FString& Title, int64 Yen, const TArray<FString>& Lines)
{
	CardTitle = TEXT("任務達成");
	CardSub = Title + (Yen > 0 ? TEXT("　+") + Commas(Yen) + TEXT("円") : FString());
	CardLines = Lines;
	CardTime = 6.f;
	CardKind = 2;
}

void ABasouHUD::MissionFailed(const FString& Reason)
{
	CardTitle = TEXT("任務失敗");
	CardSub = Reason;
	CardLines.Reset();
	CardTime = 3.8f;
	CardKind = 3;
}

// ── メニュー ───────────────────────────────────────────

void ABasouHUD::SetMenu(EMenu M)
{
	Menu = M;
	// メニュー中は時間を止める
	UGameplayStatics::SetGamePaused(this, M != EMenu::None);
}

void ABasouHUD::Choice(const FString& Title, const TArray<FBasouChoice>& InOptions, TFunction<void(int32)> OnDone)
{
	MenuTitle = Title;
	Options = InOptions;
	OnChoice = MoveTemp(OnDone);
	Cursor = 0;
	for (int32 I = 0; I < Options.Num(); ++I) { if (Options[I].bEnabled) { Cursor = I; break; } }
	SetMenu(EMenu::Choice);
}

void ABasouHUD::CloseChoice()
{
	if (Menu != EMenu::Choice) { return; }
	OnChoice = nullptr;
	SetMenu(EMenu::None);
}

void ABasouHUD::OpenTitle()
{
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	Options.Reset();
	const bool bHave = GI && GI->bLoaded;
	Options.Add({ bHave ? TEXT("つづきから") : TEXT("はじめる"), bHave ? TEXT("前回の記録から") : TEXT("八重咲村の朝へ"), 0, true });
	if (bHave) { Options.Add({ TEXT("最初から"), TEXT("記録は次の保存で上書きされます"), 0, true }); }
	Options.Add({ TEXT("おわる"), TEXT(""), 0, true });
	Cursor = 0;
	OnChoice = [this, bHave](int32 Pick)
	{
		if (Pick < 0) { OpenTitle(); return; }
		if (bHave && Pick == 1)
		{
			if (UBasouGameInstance* G = UBasouGameInstance::Get(this)) { G->NewGame(); }
			UGameplayStatics::OpenLevel(this, FName(*UGameplayStatics::GetCurrentLevelName(this)));
			return;
		}
		if (Pick == (bHave ? 2 : 1)) { UKismetSystemLibrary::QuitGame(this, GetOwningPlayerController(), EQuitPreference::Quit, false); return; }
		const ABasouGameMode* Gm = GetWorld()->GetAuthGameMode<ABasouGameMode>();
		if (!bHave && Gm && Gm->GetMissions() && Gm->GetMissions()->StartOpening()) { return; }
		Help(TEXT("WASDで移動、マウスで視点、左クリックで攻撃、Fで乗り物、Eで話す・調べる。橙の光の柱が[[任務]]。"), 14.f);
	};
	SetMenu(EMenu::Title);
}

void ABasouHUD::OpenPause()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const bool bRun = G && G->GetMissions() && G->GetMissions()->IsRunning();
	int32 Done = 0;
	int32 Total = 0;
	if (G && G->GetMissions()) { G->GetMissions()->CountStory(Done, Total); }
	MenuTitle = FString::Printf(TEXT("ひと休み\n物語 %d / %d　　村での評判「%s」"), Done, Total, GI ? *GI->ReputationTitle() : TEXT(""));
	Options.Reset();
	Options.Add({ TEXT("つづける"), TEXT(""), 0, true });
	Options.Add({ TEXT("地図"), TEXT("Mキー"), 0, true });
	Options.Add({ TEXT("持ち物"), TEXT("Iキー"), 0, true });
	Options.Add({ TEXT("記録する"), bRun ? TEXT("任務の途中は記録できない") : TEXT("いまの場所と持ち物を保存"), 0, !bRun });
	Options.Add({ TEXT("任務をやめる"), bRun ? G->GetMissions()->ActiveTitle() : FString(TEXT("いまは何も受けていない")), 0, bRun });
	Options.Add({ TEXT("音量"), FString::Printf(TEXT("%d%%（決定で変更）"), GI ? FMath::RoundToInt(GI->State->MasterVolume * 100.f) : 80), 0, true });
	Options.Add({ TEXT("視点の速さ"), FString::Printf(TEXT("%.1f倍（決定で変更）"), GI ? GI->State->LookSpeed : 1.f), 0, true });
	Options.Add({ TEXT("操作の一覧"), TEXT(""), 0, true });
	Options.Add({ TEXT("ゲームを終わる"), TEXT("記録していない分は消えます"), 0, true });
	Cursor = 0;
	OnChoice = [this](int32 Pick)
	{
		UBasouGameInstance* St = UBasouGameInstance::Get(this);
		ABasouGameMode* Gm = GetWorld()->GetAuthGameMode<ABasouGameMode>();
		if (!St || !Gm) { return; }
		switch (Pick)
		{
		case 1: OpenMap(); break;
		case 2: OpenItems(); break;
		case 3: Gm->SaveNow(); break;
		case 4: if (Gm->GetMissions()) { Gm->GetMissions()->Abandon(); } break;
		case 5: St->State->MasterVolume = St->State->MasterVolume >= 0.95f ? 0.f : FMath::Min(1.f, St->State->MasterVolume + 0.2f); OpenPause(); Cursor = 5; break;
		case 6: St->State->LookSpeed = St->State->LookSpeed >= 2.4f ? 0.4f : St->State->LookSpeed + 0.2f; OpenPause(); Cursor = 6; break;
		case 7:
		{
			TArray<FBasouChoice> O;
			O.Add({ TEXT("もどる"), TEXT(""), 0, true });
			Choice(TEXT("移動 WASD／視点 マウス／走る Shift／跳ぶ Space\n攻撃 左クリック／狙う 右クリック／よける V／しゃがむ C\n乗り降り F／話す・調べる E／武器 1〜8・Q・ホイール\n警笛 H／挑発 T／弾込め R／地図 M／電話 P／持ち物 I／キヨを呼ぶ K"), O, [this](int32) { OpenPause(); });
			break;
		}
		case 8: UKismetSystemLibrary::QuitGame(this, GetOwningPlayerController(), EQuitPreference::Quit, false); break;
		default: break;
		}
	};
	SetMenu(EMenu::Pause);
}

void ABasouHUD::OpenMap()
{
	MapZoom = 1.f;
	MapPan = FVector2D::ZeroVector;
	OnChoice = nullptr;
	SetMenu(EMenu::Map);
}

void ABasouHUD::OpenPhone()
{
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	if (!G) { return; }
	const ABasouNpc* K = G->GetPopulation() ? G->GetPopulation()->GetKiyo() : nullptr;
	const bool bWith = IsValid(K) && K->GetMode() == EBasouNpcMode::Follow;
	TArray<FBasouChoice> O;
	O.Add({ bWith ? TEXT("キヨに帰ってもらう") : TEXT("キヨを呼ぶ"), bWith ? TEXT("お疲れさま") : TEXT("八十一歳。すぐ来る"), 0, true });
	O.Add({ TEXT("持ち物を見る"), TEXT("食べる・確かめる"), 0, true });
	O.Add({ TEXT("地図を見る"), TEXT(""), 0, true });
	Choice(TEXT("電話"), O, [this, G](int32 Pick)
	{
		if (Pick == 0) { ++KiyoCalls; }
		if (Pick == 0 && G->GetPopulation()) { G->GetPopulation()->ToggleKiyo(); }
		else if (Pick == 1) { OpenItems(); }
		else if (Pick == 2) { OpenMap(); }
	});
}

void ABasouHUD::OpenItems()
{
	UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (!GI) { return; }
	TArray<FBasouChoice> O;
	TArray<FName> Ids = GI->OwnedItems();
	for (const FName& Id : Ids)
	{
		const FBasouItemDef* D = GI->ItemDef(Id);
		O.Add({ FString::Printf(TEXT("%s ×%d"), D ? *D->Name : *Id.ToString(), GI->ItemCount(Id)), D ? D->Desc : FString(), 0, true });
	}
	if (O.Num() == 0) { O.Add({ TEXT("何も持っていない"), TEXT("ポケットに飴もない"), 0, true }); }
	Choice(TEXT("持ち物（決定で使う）"), O, [this, GI, Ids](int32 Pick)
	{
		if (!Ids.IsValidIndex(Pick)) { return; }
		Toast(GI->UseItem(Ids[Pick]));
		OpenItems();
	});
}

void ABasouHUD::MenuMove(int32 DX, int32 DY)
{
	if (Menu == EMenu::Map) { MapPan += FVector2D(DX, DY) * 6000.0 / MapZoom; return; }
	if (Options.Num() == 0 || DY == 0) { return; }
	Cursor = (Cursor + DY + Options.Num()) % Options.Num();
}

void ABasouHUD::MenuZoom(float D)
{
	if (Menu == EMenu::Map) { MapZoom = FMath::Clamp(MapZoom * (D > 0.f ? 1.35f : 0.74f), 1.f, 6.f); }
	else { MenuMove(0, D > 0.f ? -1 : 1); }
}

void ABasouHUD::MenuConfirm()
{
	if (Menu == EMenu::Map) { MenuBack(); return; }
	if (!Options.IsValidIndex(Cursor) || !Options[Cursor].bEnabled) { return; }
	const TFunction<void(int32)> Fn = OnChoice;
	const int32 Pick = Cursor;
	OnChoice = nullptr;
	SetMenu(EMenu::None);
	if (Fn) { Fn(Pick); }
}

void ABasouHUD::MenuBack()
{
	if (Menu == EMenu::Title) { return; }
	const TFunction<void(int32)> Fn = OnChoice;
	OnChoice = nullptr;
	SetMenu(EMenu::None);
	if (Fn) { Fn(-1); }
}

// ── 毎フレーム ─────────────────────────────────────────

void ABasouHUD::DrawHUD()
{
	Super::DrawHUD();
	if (!Canvas) { return; }
	W = Canvas->ClipX;
	H = Canvas->ClipY;
	S = FMath::Max(0.45f, H / 1080.f);
	const double T = FPlatformTime::Seconds();
	Dt = Now > 0.0 ? static_cast<float>(FMath::Clamp(T - Now, 0.0, 0.1)) : 0.f;
	Now = T;

	if (Menu == EMenu::Title) { DrawTitle(); return; }
	if (Menu != EMenu::None) { DrawMenu(); return; }

	Fade = FMath::FInterpConstantTo(Fade, FadeTarget, Dt, FadeSpeed);
	LetterboxK = FMath::FInterpTo(LetterboxK, bLetterbox ? 1.f : 0.f, Dt, 7.f);
	const float Bh = H * 0.105f * LetterboxK;
	if (Bh > 1.f) { Box(0.f, 0.f, W, Bh, FLinearColor::Black); Box(0.f, H - Bh, W, Bh, FLinearColor::Black); }
	if (LetterboxK < 0.5f)
	{
		DrawWorldMarkers();
		DrawSpeech();
		DrawMinimap();
		DrawStatus();
		DrawVehicle();
		DrawObjective();
	}
	DrawMini();
	DrawSubtitle();
	if (Fade > 0.004f) { Box(0.f, 0.f, W, H, FLinearColor(0.f, 0.f, 0.f, Fade)); }
	DrawCards();
}

void ABasouHUD::DrawStatus()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !GI) { return; }
	const float X = W - 44.f * S;
	float Y = 30.f * S;
	Text(Commas(GI->GetYen()) + TEXT("円"), X, Y, 46.f, White, 1.f, 3.f);
	const float Since = static_cast<float>(GetWorld()->GetTimeSeconds() - GI->LastDeltaTime);
	if (Since >= 0.f && Since < 2.6f && GI->LastDelta != 0)
	{
		Text((GI->LastDelta > 0 ? TEXT("+") : TEXT("−")) + Commas(FMath::Abs(GI->LastDelta)) + TEXT("円"), X, Y + 118.f * S, 30.f, GI->LastDelta > 0 ? FLinearColor(0.3f, 0.9f, 0.3f) : Hot, 1.f, 2.f, FMath::Min(1.f, 2.6f - Since));
	}
	// 手配度
	Y += 82.f * S;
	const ABasouPolice* P = G->GetPolice();
	const int32 Lv = P ? P->GetLevel() : 0;
	const bool bBlink = P && Lv > 0 && !P->IsSeen() && FMath::Fmod(Now, 0.7) < 0.35;
	for (int32 I = 0; I < 5; ++I)
	{
		const float Sx = X - (4 - I) * 40.f * S - 16.f * S;
		Star(Sx, Y, 19.f * S, WithAlpha(Ink, 0.85f));
		Star(Sx, Y, 14.f * S, I < Lv ? (bBlink ? WithAlpha(White, 0.75f) : Gold) : FLinearColor(0.4f, 0.4f, 0.42f, 0.55f));
	}
	if (P && P->ArrestProgress() > 0.02f)
	{
		Text(TEXT("逮捕される！　逃げろ"), W * 0.5f, H * 0.64f, 30.f, Hot, 0.5f, 3.f);
		Box(W * 0.5f - 140.f * S, H * 0.64f + 46.f * S, 280.f * S, 12.f * S, WithAlpha(Ink, 0.7f));
		Box(W * 0.5f - 138.f * S, H * 0.64f + 48.f * S, 276.f * S * P->ArrestProgress(), 8.f * S, Hot);
	}
	// 武器と弾
	if (const FBasouWeaponDef* Wp = U->CurrentWeaponDef())
	{
		const FString Am = Wp->UsesAmmo() ? FString::Printf(TEXT("%s　%d"), *Wp->Name, U->AmmoOf(Wp->Id)) : Wp->Name;
		if (!U->GetVehicle()) { Text(Am, X, Y + 74.f * S, 25.f, White, 1.f, 2.f, 0.95f); }
	}
	// 右下の3つの丸
	struct FIcon { const TCHAR* Key; const TCHAR* Label; };
	static const FIcon Icons[] = { { TEXT("K"), TEXT("仲間") }, { TEXT("I"), TEXT("持物") }, { TEXT("Esc"), TEXT("設定") } };
	for (int32 I = 0; I < 3; ++I)
	{
		const float Cx = W - (50.f + (2 - I) * 84.f) * S;
		const float Cy = H - 58.f * S;
		Disc(Cx, Cy, 34.f * S, FLinearColor(0.f, 0.f, 0.f, 0.42f));
		Ring(Cx, Cy, 34.f * S, 2.f * S, WithAlpha(White, 0.7f));
		Text(Icons[I].Label, Cx, Cy - 20.f * S, 21.f, White, 0.5f, 1.f);
		Text(Icons[I].Key, Cx, Cy + 5.f * S, 14.f, WithAlpha(White, 0.75f), 0.5f, 1.f);
	}
	if (U->IsAiming())
	{
		Disc(W * 0.5f, H * 0.5f, 3.f * S, White);
		Ring(W * 0.5f, H * 0.5f, 15.f * S, 2.f * S, WithAlpha(White, 0.85f));
	}
}

void ABasouHUD::DrawMinimap()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U) { return; }
	const float R = 116.f * S;
	const FVector2D C(40.f * S + R, H - 84.f * S - R);
	const FVector Me = U->BodyLocation();
	const double Span = U->GetVehicle() ? 14000.0 : 8000.0;           // 半径ぶんの距離 cm
	const double Yaw = FMath::DegreesToRadians(U->GetControlRotation().Yaw + 90.0);   // 視線が上になる回転
	const double Cs = FMath::Cos(-Yaw);
	const double Sn = FMath::Sin(-Yaw);
	auto ToMap = [&](const FVector& P)
	{
		const double Dx = (P.X - Me.X) / Span;
		const double Dy = (P.Y - Me.Y) / Span;
		return FVector2D(Dx * Cs - Dy * Sn, Dx * Sn + Dy * Cs);
	};
	Disc(C.X, C.Y, R + 6.f * S, WithAlpha(Ink, 0.75f));
	if (MapTexture && MapTexture->GetResource())
	{
		// 地図の絵を、回転した座標で丸く貼る
		TArray<FCanvasUVTri> T;
		constexpr int32 N = 48;
		const UBasouData* Size = UBasouData::Get(this);
		const double World = Size ? Size->WorldHalf() * 2.0 : 102400.0;
		auto Uv = [&](const FVector2D& V)
		{
			const double Wx = Me.X + (V.X * Cs + V.Y * Sn) * Span;
			const double Wy = Me.Y + (-V.X * Sn + V.Y * Cs) * Span;
			return FVector2D(Wx / World + 0.5, Wy / World + 0.5);
		};
		for (int32 I = 0; I < N; ++I)
		{
			const double A = UE_DOUBLE_TWO_PI * I / N;
			const double B = UE_DOUBLE_TWO_PI * (I + 1) / N;
			const FVector2D Va(FMath::Cos(A), FMath::Sin(A));
			const FVector2D Vb(FMath::Cos(B), FMath::Sin(B));
			FCanvasUVTri X = MakeTri(C, C + Va * R, C + Vb * R, White);
			X.V0_UV = Uv(FVector2D::ZeroVector);
			X.V1_UV = Uv(Va);
			X.V2_UV = Uv(Vb);
			T.Add(X);
		}
		FCanvasTriangleItem Item(T, MapTexture->GetResource());
		Item.BlendMode = SE_BLEND_Translucent;
		Canvas->DrawItem(Item);
		if (WaterTexture && WaterTexture->GetResource())
		{
			FCanvasTriangleItem Water(T, WaterTexture->GetResource());
			Water.BlendMode = SE_BLEND_Translucent;
			Canvas->DrawItem(Water);
		}
	}
	else
	{
		Disc(C.X, C.Y, R, FLinearColor(0.09f, 0.13f, 0.07f, 0.9f));
		if (const UBasouData* D = UBasouData::Get(this))
		{
			for (const FBasouRoadGraph::FEdge& E : D->Roads.Edges)
			{
				const FVector2D A = ToMap(D->Roads.Nodes[E.A].Pos);
				const FVector2D B = ToMap(D->Roads.Nodes[E.B].Pos);
				if (A.Size() < 0.98 && B.Size() < 0.98) { Line2D(C + A * R, C + B * R, 5.f * S, FLinearColor(0.55f, 0.55f, 0.52f)); }
			}
		}
	}
	if (const UBasouData* D = UBasouData::Get(this))
	{
		for (const FBasouPoi& P : D->Pois)
		{
			const FVector2D V = ToMap(P.Pos);
			if (V.Size() < 0.9 && (P.Id == TEXT("harbor") || P.Id == TEXT("beach") || P.Id == TEXT("cape"))) { PoiMark(P, C + V * R, 8.f * S); }
		}
	}
	// 道案内
	for (int32 I = 0; I + 1 < Route.Num(); ++I)
	{
		const FVector2D A = ToMap(Route[I]);
		const FVector2D B = ToMap(Route[I + 1]);
		if (A.Size() < 1.0 || B.Size() < 1.0)
		{
			const FVector2D Ca = A.Size() > 0.97 ? A.GetSafeNormal() * 0.97 : A;
			const FVector2D Cb = B.Size() > 0.97 ? B.GetSafeNormal() * 0.97 : B;
			Line2D(C + Ca * R, C + Cb * R, 6.f * S, FLinearColor(0.75f, 0.1f, 0.85f, 0.9f));
		}
	}
	// 警察
	const ABasouPolice* P = G->GetPolice();
	if (P && P->GetLevel() > 0)
	{
		const bool bRed = FMath::Fmod(Now, 0.6) < 0.3;
		Ring(C.X, C.Y, R, 5.f * S, bRed ? Heart : FLinearColor(0.05f, 0.15f, 0.9f), 1.f - P->SearchProgress());
		for (const ABasouCharacter* K : G->GetCharacters())
		{
			const ABasouNpc* N = Cast<ABasouNpc>(K);
			if (!IsValid(N) || !N->IsPolice() || N->IsDown()) { continue; }
			const FVector2D V = ToMap(N->BodyLocation());
			if (V.Size() < 0.96) { Disc(C.X + V.X * R, C.Y + V.Y * R, 5.f * S, bRed ? Heart : FLinearColor(0.1f, 0.3f, 1.f)); }
		}
	}
	for (const TPair<FName, FBasouMarker>& M : Markers)
	{
		FVector2D V = ToMap(M.Value.Pos);
		if (V.Size() > 0.93) { V = V.GetSafeNormal() * 0.93; }
		const FVector2D Q = C + V * R;
		Disc(Q.X, Q.Y, 9.f * S, Ink);
		Disc(Q.X, Q.Y, 6.5f * S, M.Value.Color);
	}
	// 自分（視線＝上）
	const double Face = FMath::DegreesToRadians((U->GetVehicle() ? U->GetVehicle()->GetActorRotation().Yaw : U->GetActorRotation().Yaw) - U->GetControlRotation().Yaw - 90.0);
	const FVector2D Fw(FMath::Cos(Face), FMath::Sin(Face));
	const FVector2D Sd(-Fw.Y, Fw.X);
	Tri(C + Fw * 15.0 * S, C - Fw * 11.0 * S + Sd * 11.0 * S, C - Fw * 11.0 * S - Sd * 11.0 * S, Ink);
	Tri(C + Fw * 11.0 * S, C - Fw * 8.0 * S + Sd * 7.5 * S, C - Fw * 8.0 * S - Sd * 7.5 * S, White);
	Ring(C.X, C.Y, R, 3.f * S, WithAlpha(White, 0.75f));
	// 北
	const FVector2D Nt = ToMap(Me + FVector(0.0, -Span, 0.0)) * R;
	Text(TEXT("北"), C.X + Nt.X, C.Y + Nt.Y - 11.f * S, 17.f, White, 0.5f, 2.f);

	// 体力とスタミナ
	const float Bx = C.X - R + 26.f * S;
	const float Bw = R * 2.f - 26.f * S;
	float By = H - 66.f * S;
	auto Gauge = [&](float Ratio, const FLinearColor& Col, bool bHeartIcon)
	{
		const float Ix = Bx - 16.f * S;
		const float Iy = By + 8.f * S;
		if (bHeartIcon)
		{
			Disc(Ix - 4.5f * S, Iy - 3.f * S, 5.5f * S, Col);
			Disc(Ix + 4.5f * S, Iy - 3.f * S, 5.5f * S, Col);
			Tri(FVector2D(Ix - 9.5f * S, Iy - 1.f * S), FVector2D(Ix + 9.5f * S, Iy - 1.f * S), FVector2D(Ix, Iy + 10.f * S), Col);
		}
		else
		{
			Disc(Ix + 3.f * S, Iy - 8.f * S, 3.5f * S, Col);
			Line2D(FVector2D(Ix + 1.f * S, Iy - 4.f * S), FVector2D(Ix - 2.f * S, Iy + 3.f * S), 4.f * S, Col);
			Line2D(FVector2D(Ix - 2.f * S, Iy + 3.f * S), FVector2D(Ix + 5.f * S, Iy + 9.f * S), 3.f * S, Col);
			Line2D(FVector2D(Ix - 2.f * S, Iy + 3.f * S), FVector2D(Ix - 9.f * S, Iy + 8.f * S), 3.f * S, Col);
			Line2D(FVector2D(Ix, Iy - 3.f * S), FVector2D(Ix + 7.f * S, Iy), 3.f * S, Col);
		}
		Box(Bx, By, Bw, 15.f * S, WithAlpha(Ink, 0.72f));
		Box(Bx + 2.f * S, By + 2.f * S, (Bw - 4.f * S) * FMath::Clamp(Ratio, 0.f, 1.f), 11.f * S, Col);
	};
	const bool bLow = U->HpRatio() < 0.3f && FMath::Fmod(Now, 0.6) < 0.3;
	Gauge(U->HpRatio(), bLow ? FLinearColor(1.f, 0.35f, 0.3f) : Heart, true);
	By += 24.f * S;
	Gauge(U->StaminaRatio(), Stam, false);
	// 時刻
	if (const ABasouSky* Sky = G->GetSky())
	{
		const int32 Min = FMath::FloorToInt(Sky->GetHour() * 60.f);
		Text(FString::Printf(TEXT("%d日目　%d:%02d"), Sky->GetDay(), Min / 60, Min % 60), C.X, C.Y - R - 36.f * S, 20.f, White, 0.5f, 2.f, 0.9f);
	}
}

void ABasouHUD::DrawWorldMarkers()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U) { return; }
	const FVector Me = U->BodyLocation();
	for (const TPair<FName, FBasouMarker>& Pair : Markers)
	{
		const FBasouMarker& M = Pair.Value;
		const double Dist = FVector::Dist2D(M.Pos, Me);
		const bool bOffer = M.Id.ToString().StartsWith(TEXT("give_"));
		if (bOffer && Dist > 16000.0) { continue; }
		const FVector Top = Project(M.Pos + FVector(0.0, 0.0, 420.0), false);
		const FVector Foot = Project(M.Pos, false);
		if (Top.Z <= 0.0 || Foot.Z <= 0.0) { continue; }
		const float A = Dist < 500.0 ? 0.35f : 0.8f;
		if (Dist < 9000.0) { Line2D(FVector2D(Top.X, Top.Y), FVector2D(Foot.X, Foot.Y), FMath::Clamp(static_cast<float>(26000.0 / FMath::Max(400.0, Dist)), 3.f, 26.f) * S, WithAlpha(M.Color, 0.35f)); }
		const float Tx = FMath::Clamp(static_cast<float>(Top.X), 40.f * S, W - 40.f * S);
		const float Ty = FMath::Clamp(static_cast<float>(Top.Y), 60.f * S, H - 60.f * S);
		Tri(FVector2D(Tx - 13.f * S, Ty - 14.f * S), FVector2D(Tx + 13.f * S, Ty - 14.f * S), FVector2D(Tx, Ty + 6.f * S), WithAlpha(Ink, A));
		Tri(FVector2D(Tx - 9.f * S, Ty - 12.f * S), FVector2D(Tx + 9.f * S, Ty - 12.f * S), FVector2D(Tx, Ty + 2.f * S), WithAlpha(M.Color, A));
		const FString L = (M.Label.IsEmpty() ? FString() : M.Label + TEXT("　")) + FString::Printf(TEXT("%dm"), FMath::RoundToInt(static_cast<float>(Dist / 100.0)));
		Text(L, Tx, Ty - 42.f * S, 19.f, White, 0.5f, 2.f, A);
	}
}

void ABasouHUD::DrawSpeech()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U) { return; }
	int32 Shown = 0;
	for (const ABasouCharacter* C : G->GetCharacters())
	{
		const ABasouNpc* N = Cast<ABasouNpc>(C);
		if (!IsValid(N) || N->IsHidden() || !N->IsSpeaking() || Shown >= 4) { continue; }
		if (FVector::Dist(N->BodyLocation(), U->BodyLocation()) > 2200.0) { continue; }
		const FVector P = Project(N->BodyLocation() + FVector(0.0, 0.0, 112.0), false);
		if (P.Z <= 0.0) { continue; }
		++Shown;
		RichText(N->GetSpeech(), static_cast<float>(P.X), static_cast<float>(P.Y) - 40.f * S, 22.f, 420.f * S, 2.f, 0.95f);
	}
}

void ABasouHUD::DrawObjective()
{
	ObjectiveAge += Dt;
	float Y = 34.f * S;
	if (!ObjectiveText.IsEmpty()) { Y += RichText(ObjectiveText, 44.f * S, Y, 31.f, W * 0.42f, 3.f, FMath::Min(1.f, ObjectiveAge * 3.f), true) + 8.f * S; }
	if (TimerLeft >= 0.f)
	{
		const int32 Sec = FMath::FloorToInt(TimerLeft);
		Text(FString::Printf(TEXT("%d:%02d.%d"), Sec / 60, Sec % 60, FMath::FloorToInt((TimerLeft - Sec) * 10.f)), W * 0.5f, 34.f * S, 44.f, TimerLeft < 10.f ? Hot : White, 0.5f, 3.f);
	}
	for (const TPair<FName, FBar>& B : Bars)
	{
		Text(B.Value.Label, 44.f * S, Y, 21.f, White, 0.f, 2.f);
		Box(44.f * S, Y + 30.f * S, 300.f * S, 14.f * S, WithAlpha(Ink, 0.7f));
		Box(46.f * S, Y + 32.f * S, 296.f * S * B.Value.Ratio, 10.f * S, B.Key == TEXT("detect") ? Hot : Gold);
		Y += 56.f * S;
	}
	if (HelpTime > 0.f)
	{
		HelpTime -= Dt;
		const float A = FMath::Min(1.f, HelpTime * 2.f);
		RichText(HelpText, 44.f * S, Y + 6.f * S, 22.f, W * 0.36f, 2.f, A * 0.95f, true);
	}
	// 出来事のお知らせ（右）
	float Ty = H * 0.3f;
	for (int32 I = Toasts.Num() - 1; I >= 0; --I) { Toasts[I].Time -= Dt; if (Toasts[I].Time <= 0.f) { Toasts.RemoveAt(I); } }
	for (const FToast& T : Toasts)
	{
		const float A = FMath::Min(1.f, T.Time * 2.f);
		const float Tw = static_cast<float>(Measure(T.Text, 23.f).X);
		Box(W - 44.f * S - Tw - 24.f * S, Ty - 5.f * S, Tw + 36.f * S, 42.f * S, FLinearColor(0.f, 0.f, 0.f, 0.5f * A));
		Text(T.Text, W - 44.f * S, Ty, 23.f, White, 1.f, 1.f, A);
		Ty += 50.f * S;
	}
	// Eキーの案内
	if (!PromptText.IsEmpty())
	{
		const float Py = H * 0.7f;
		const float Pw = static_cast<float>(Measure(PromptText, 26.f).X);
		Box(W * 0.5f - Pw * 0.5f - 20.f * S, Py - 7.f * S, Pw + 40.f * S, 48.f * S, FLinearColor(0.f, 0.f, 0.f, 0.45f));
		Text(PromptText, W * 0.5f, Py, 26.f, White, 0.5f, 2.f);
		if (PromptHold > 0.f) { Ring(W * 0.5f, Py - 52.f * S, 22.f * S, 7.f * S, Gold, PromptHold); }
	}
}

void ABasouHUD::DrawSubtitle()
{
	if (SubTime <= 0.f) { return; }
	SubTime -= Dt;
	const float A = FMath::Clamp(SubTime * 4.f, 0.f, 1.f);
	const float Y = H * (bLetterbox ? 0.8f : 0.815f);
	if (!SubWho.IsEmpty()) { Text(SubWho, W * 0.5f, Y - 40.f * S, 25.f, Gold, 0.5f, 3.f, A); }
	RichText(SubText, W * 0.5f, Y, 42.f, W * 0.56f, 4.f, A);
}

void ABasouHUD::DrawVehicle()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	const ABasouVehicle* V = U ? U->GetVehicle() : nullptr;
	if (!V) { return; }
	const float X = W - 44.f * S;
	const float Y = H - 220.f * S;
	Text(FString::Printf(TEXT("%d"), FMath::RoundToInt(V->SpeedKmh())), X - 66.f * S, Y, 62.f, White, 1.f, 3.f);
	Text(TEXT("km/h"), X, Y + 34.f * S, 22.f, White, 1.f, 2.f);
	Text(V->GetDef().Name, X, Y - 32.f * S, 23.f, White, 1.f, 2.f);
	Box(X - 220.f * S, Y + 86.f * S, 220.f * S, 9.f * S, WithAlpha(Ink, 0.7f));
	Box(X - 219.f * S, Y + 87.f * S, 218.f * S * FMath::Clamp(V->HpRatio(), 0.f, 1.f), 7.f * S, V->HpRatio() < 0.3f ? Hot : White);
}

void ABasouHUD::DrawMini()
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const ABasouActivities* Act = G ? G->GetActivities() : nullptr;
	if (!Act || !Act->IsPlaying()) { return; }
	const FBasouMiniView& V = Act->GetView();
	const float Pw = 980.f * S;
	const float X = W * 0.5f - Pw * 0.5f;
	float Y = H * 0.12f;
	const float Ph = (V.Lanes.Num() > 0 ? 170.f + V.Lanes.Num() * 46.f : V.Notes.Num() > 0 ? 330.f : 270.f) * S;
	Box(X, Y, Pw, Ph, FLinearColor(0.f, 0.f, 0.f, 0.55f));
	Text(V.Title, W * 0.5f, Y + 12.f * S, 36.f, White, 0.5f, 2.f);
	Text(V.Info, W * 0.5f, Y + 58.f * S, 28.f, Gold, 0.5f, 2.f);
	if (V.TimeLeft >= 0.f) { Text(FString::Printf(TEXT("残り %.0f秒"), V.TimeLeft), X + Pw - 20.f * S, Y + 16.f * S, 24.f, White, 1.f, 2.f); }
	float Cy = Y + 108.f * S;
	for (const FBasouMiniView::FLane& L : V.Lanes)
	{
		Text(L.Name, X + 24.f * S, Cy, 21.f, L.bMine ? Gold : White, 0.f, 2.f);
		const float Lx = X + 260.f * S;
		const float Lw = Pw - 300.f * S;
		Box(Lx, Cy + 15.f * S, Lw, 4.f * S, FLinearColor(1.f, 1.f, 1.f, 0.35f));
		Box(Lx + Lw, Cy, 4.f * S, 34.f * S, White);
		Disc(Lx + Lw * L.Pos, Cy + 17.f * S, (L.bMine ? 15.f : 12.f) * S, Ink);
		Disc(Lx + Lw * L.Pos, Cy + 17.f * S, (L.bMine ? 12.f : 9.f) * S, L.Color);
		Cy += 46.f * S;
	}
	if (V.Notes.Num() > 0)
	{
		static const TCHAR* Arrow[] = { TEXT("←"), TEXT("↓"), TEXT("↑"), TEXT("→") };
		const float Lx = X + 110.f * S;
		const float Ly = Cy + 56.f * S;
		Box(X + 30.f * S, Ly - 42.f * S, Pw - 60.f * S, 84.f * S, FLinearColor(1.f, 1.f, 1.f, 0.08f));
		Ring(Lx, Ly, 36.f * S, 5.f * S, Gold);
		for (const FBasouMiniView::FNote& N : V.Notes)
		{
			const float Nx = Lx + N.X * (Pw - 170.f * S);
			if (Nx < X + 30.f * S) { continue; }
			Disc(Nx, Ly, 31.f * S, N.Dir % 3 == 0 ? FLinearColor(0.75f, 0.09f, 0.05f) : FLinearColor(0.05f, 0.25f, 0.6f));
			Text(Arrow[FMath::Clamp(N.Dir, 0, 3)], Nx, Ly - 27.f * S, 42.f, White, 0.5f, 2.f);
		}
		Cy += 120.f * S;
	}
	if (V.Needle >= 0.f)
	{
		const float Lx = X + 60.f * S;
		const float Lw = Pw - 120.f * S;
		Box(Lx, Cy + 10.f * S, Lw, 26.f * S, FLinearColor(1.f, 1.f, 1.f, 0.18f));
		Box(Lx + Lw * V.ZoneA, Cy + 10.f * S, Lw * (V.ZoneB - V.ZoneA), 26.f * S, FLinearColor(0.1f, 0.5f, 0.12f, 0.9f));
		const float M = (V.ZoneA + V.ZoneB) * 0.5f;
		Box(Lx + Lw * (M - 0.018f), Cy + 10.f * S, Lw * 0.036f, 26.f * S, Gold);
		Box(Lx + Lw * V.Needle - 4.f * S, Cy, 8.f * S, 46.f * S, White);
		Cy += 62.f * S;
	}
	if (V.Gauge >= 0.f)
	{
		Text(V.GaugeLabel, W * 0.5f, Cy, 24.f, White, 0.5f, 2.f);
		if (V.Needle < 0.f)
		{
			Box(X + 160.f * S, Cy + 36.f * S, Pw - 320.f * S, 18.f * S, FLinearColor(1.f, 1.f, 1.f, 0.2f));
			Box(X + 160.f * S, Cy + 36.f * S, (Pw - 320.f * S) * FMath::Clamp(V.Gauge, 0.f, 1.f), 18.f * S, V.Gauge > 0.82f ? Hot : Gold);
		}
	}
	Text(V.Help + TEXT("　／　Escでやめる"), W * 0.5f, Y + Ph + 8.f * S, 21.f, White, 0.5f, 2.f);
}

void ABasouHUD::DrawCards()
{
	if (BigTime > 0.f)
	{
		BigTime -= Dt;
		Text(Big, W * 0.5f, H * 0.36f, 120.f, Hot, 0.5f, 6.f, FMath::Min(1.f, BigTime * 3.f));
	}
	if (CardTime <= 0.f) { return; }
	CardTime -= Dt;
	const float A = FMath::Min(1.f, CardTime * 2.f);
	const float Y = H * 0.28f;
	const float Ph = (190.f + CardLines.Num() * 38.f) * S;
	Box(0.f, Y, W, Ph, FLinearColor(0.f, 0.f, 0.f, 0.55f * A));
	if (CardKind == 1)
	{
		Text(CardSub, W * 0.5f, Y + 22.f * S, 30.f, Gold, 0.5f, 2.f, A);
		Text(CardTitle, W * 0.5f, Y + 68.f * S, 76.f, White, 0.5f, 4.f, A);
		return;
	}
	Text(CardTitle, W * 0.5f, Y + 14.f * S, 82.f, CardKind == 2 ? Gold : Hot, 0.5f, 5.f, A);
	RichText(CardSub, W * 0.5f, Y + 124.f * S, 32.f, W * 0.8f, 2.f, A);
	for (int32 I = 0; I < CardLines.Num(); ++I) { Text(CardLines[I], W * 0.5f, Y + (176.f + I * 38.f) * S, 25.f, White, 0.5f, 2.f, A); }
}

void ABasouHUD::DrawTitle()
{
	Box(0.f, 0.f, W, H, FLinearColor(0.f, 0.f, 0.f, 0.38f));
	if (LogoTexture && LogoTexture->GetResource())
	{
		const float Lw = W * 0.44f;
		const float Lh = Lw * LogoTexture->GetSizeY() / FMath::Max(1, LogoTexture->GetSizeX());
		FCanvasTileItem Item(FVector2D(W * 0.5f - Lw * 0.5f, H * 0.14f), LogoTexture->GetResource(), FVector2D(Lw, Lh), White);
		Item.BlendMode = SE_BLEND_Translucent;
		Canvas->DrawItem(Item);
	}
	else
	{
		Text(TEXT("婆走"), W * 0.5f, H * 0.13f, 210.f, White, 0.5f, 8.f);
		Text(TEXT("- BASOU -"), W * 0.5f, H * 0.13f + 246.f * S, 46.f, Hot, 0.5f, 4.f);
	}
	float Y = H * 0.62f;
	for (int32 I = 0; I < Options.Num(); ++I)
	{
		const bool bSel = I == Cursor;
		Text((bSel ? TEXT("▶ ") : TEXT("")) + Options[I].Label, W * 0.5f, Y, bSel ? 44.f : 36.f, bSel ? Gold : White, 0.5f, 3.f);
		if (bSel) { Text(Options[I].Sub, W * 0.5f, Y + 54.f * S, 21.f, White, 0.5f, 2.f, 0.85f); }
		Y += (bSel ? 92.f : 62.f) * S;
	}
	Text(TEXT("上下キーで選び、スペースか Enter で決定"), W * 0.5f, H - 56.f * S, 21.f, White, 0.5f, 2.f, 0.8f);
}

void ABasouHUD::DrawMenu()
{
	if (Menu == EMenu::Map) { DrawBigMap(); return; }
	Box(0.f, 0.f, W, H, FLinearColor(0.f, 0.f, 0.f, 0.5f));
	const float Pw = 940.f * S;
	const float X = W * 0.5f - Pw * 0.5f;
	float Y = H * 0.1f;
	Y += RichText(MenuTitle, W * 0.5f, Y, 34.f, W * 0.8f, 3.f, 1.f) + 22.f * S;
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	if (GI) { Text(Commas(GI->GetYen()) + TEXT("円"), W - 44.f * S, 30.f * S, 40.f, White, 1.f, 3.f); }
	const float Rh = 74.f * S;
	const int32 Fit = FMath::Max(3, FMath::FloorToInt((H * 0.92f - Y) / Rh));
	const int32 First = FMath::Clamp(Cursor - Fit / 2, 0, FMath::Max(0, Options.Num() - Fit));
	for (int32 I = First; I < FMath::Min(Options.Num(), First + Fit); ++I)
	{
		const FBasouChoice& O = Options[I];
		const bool bSel = I == Cursor;
		Box(X, Y, Pw, Rh - 8.f * S, bSel ? FLinearColor(0.65f, 0.07f, 0.02f, 0.82f) : FLinearColor(0.f, 0.f, 0.f, 0.5f));
		const float A = O.bEnabled ? 1.f : 0.45f;
		Text(O.Label, X + 24.f * S, Y + 5.f * S, 27.f, White, 0.f, 1.f, A);
		Text(O.Sub, X + 24.f * S, Y + 38.f * S, 18.f, White, 0.f, 1.f, A * 0.8f);
		if (O.Cost > 0) { Text(Commas(O.Cost) + TEXT("円"), X + Pw - 24.f * S, Y + 14.f * S, 27.f, White, 1.f, 1.f, A); }
		Y += Rh;
	}
	Text(TEXT("上下で選ぶ　スペース／Enterで決定　Escでもどる"), W * 0.5f, H - 46.f * S, 21.f, White, 0.5f, 2.f, 0.85f);
}

void ABasouHUD::DrawBigMap()
{
	Box(0.f, 0.f, W, H, FLinearColor(0.01f, 0.012f, 0.01f, 0.92f));
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	const UBasouData* D = UBasouData::Get(this);
	const ABasouPlayer* U = G ? G->GetUme() : nullptr;
	if (!U || !D) { return; }
	const double Sz = FMath::Min(W, H) * 0.88;
	const double World = D->WorldHalf() * 2.0;
	const double Px = Sz / World * MapZoom;               // cm → 画素
	const FVector2D C(W * 0.5, H * 0.5);
	if (MapZoom <= 1.01f) { MapPan = FVector2D::ZeroVector; }
	const FVector2D Mid = MapZoom <= 1.01f ? FVector2D::ZeroVector : FVector2D(U->BodyLocation().X, U->BodyLocation().Y) + MapPan;
	auto At = [&](const FVector& P) { return C + (FVector2D(P.X, P.Y) - Mid) * Px; };
	if (MapTexture && MapTexture->GetResource())
	{
		const FVector2D A = C + (FVector2D(-World * 0.5, -World * 0.5) - Mid) * Px;
		FCanvasTileItem Item(A, MapTexture->GetResource(), FVector2D(World * Px, World * Px), White);
		Item.BlendMode = SE_BLEND_Translucent;
		Canvas->DrawItem(Item);
		if (WaterTexture && WaterTexture->GetResource())
		{
			FCanvasTileItem Water(A, WaterTexture->GetResource(), FVector2D(World * Px, World * Px), White);
			Water.BlendMode = SE_BLEND_Translucent;
			Canvas->DrawItem(Water);
		}
	}
	else { for (const FBasouRoadGraph::FEdge& E : D->Roads.Edges) { Line2D(At(D->Roads.Nodes[E.A].Pos), At(D->Roads.Nodes[E.B].Pos), 4.f * S, White); } }
	for (int32 I = 0; I + 1 < Route.Num(); ++I) { Line2D(At(Route[I]), At(Route[I + 1]), 6.f * S, FLinearColor(0.75f, 0.1f, 0.85f, 0.9f)); }
	for (const FBasouPoi& P : D->Pois)
	{
		const FVector2D Q = At(P.Pos);
		PoiMark(P, Q, 8.f * S);
		Text(P.Name, Q.X, Q.Y + 8.f * S, 16.f, White, 0.5f, 2.f, 0.95f);
	}
	for (const TPair<FName, FBasouMarker>& M : Markers)
	{
		const FVector2D Q = At(M.Value.Pos);
		Disc(Q.X, Q.Y, 11.f * S, Ink);
		Disc(Q.X, Q.Y, 8.f * S, M.Value.Color);
		Text(M.Value.Label, Q.X, Q.Y - 34.f * S, 18.f, Gold, 0.5f, 2.f);
	}
	const FVector2D Me = At(U->BodyLocation());
	const double Fy = FMath::DegreesToRadians(U->GetActorRotation().Yaw);
	const FVector2D Fw(FMath::Cos(Fy), FMath::Sin(Fy));
	const FVector2D Sd(-Fw.Y, Fw.X);
	Tri(Me + Fw * 18.0 * S, Me - Fw * 11.0 * S + Sd * 11.0 * S, Me - Fw * 11.0 * S - Sd * 11.0 * S, Hot);
	Text(TEXT("八重咲村"), 44.f * S, 34.f * S, 48.f, White, 0.f, 3.f);
	Text(TEXT("ホイールで拡大　WASDで動かす　Mでもどる"), W * 0.5f, H - 46.f * S, 21.f, White, 0.5f, 2.f, 0.85f);
}
