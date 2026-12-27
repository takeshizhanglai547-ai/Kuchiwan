#pragma once

#include "CoreMinimal.h"
#include "Engine/EngineBaseTypes.h"
#include "Fonts/SlateFontInfo.h"
#include "GameFramework/HUD.h"
#include "BasouTypes.h"
#include "BasouHUD.generated.h"

struct FBasouPoi;
class UFont;
class UTexture2D;

/** 選択肢の1行 */
struct FBasouChoice
{
	FString Label;
	FString Sub;
	int32 Cost = 0;
	bool bEnabled = true;
};

/** 画面表示のすべて。画像素材なしでも C++ だけで描ける（所持金・手配度・丸い地図・字幕・メニュー） */
UCLASS()
class BASOU_API ABasouHUD : public AHUD
{
	GENERATED_BODY()
public:
	static ABasouHUD* Get(const UObject* WorldContext);
	virtual void BeginPlay() override;
	virtual void DrawHUD() override;

	// ── 表示 ──
	void Subtitle(const FString& Who, const FString& Text, float Seconds = 0.f);
	void Toast(const FString& Text);
	void Help(const FString& Text, float Seconds);
	/** 電話でキヨを選んだ回数（手ほどきの判定用） */
	int32 PhoneCalls() const { return KiyoCalls; }
	void Objective(const FString& Text);
	/** 残り秒。負なら消す */
	void Timer(float Seconds) { TimerLeft = Seconds; }
	/** 名前つきの進み具合の棒。負なら消す */
	void Bar(FName Id, const FString& Label, float Ratio);
	void SetMarker(const FBasouMarker& M) { Markers.Add(M.Id, M); }
	void ClearMarker(FName Id) { Markers.Remove(Id); }
	void SetRoute(const TArray<FVector>& Points) { Route = Points; }
	void BigText(const FString& Text, float Seconds);
	void MissionTitle(const FString& Title, const FString& Sub);
	void MissionPassed(const FString& Title, int64 Yen, const TArray<FString>& Lines);
	void MissionFailed(const FString& Reason);
	void FadeTo(float Alpha, float Seconds) { FadeTarget = Alpha; FadeSpeed = 1.f / FMath::Max(0.05f, Seconds); }
	/** 会話劇の黒帯 */
	void Letterbox(bool bOn) { bLetterbox = bOn; }
	/** 長押しの進み具合（0で非表示）と案内 */
	void Prompt(const FString& Text, float HoldRatio) { PromptText = Text; PromptHold = HoldRatio; }

	// ── 選択メニュー ──
	/** 選ばれた番号（やめたら -1）で OnDone が呼ばれる */
	void Choice(const FString& Title, const TArray<FBasouChoice>& Options, TFunction<void(int32)> OnDone);
	void CloseChoice();
	bool IsMenuOpen() const { return Menu != EMenu::None; }
	bool IsPauseMenu() const { return Menu == EMenu::Pause; }
	void OpenTitle();
	void OpenPause();
	void OpenMap();
	void OpenPhone();
	void OpenItems();
	void MenuMove(int32 DX, int32 DY);
	void MenuConfirm();
	void MenuBack();
	void MenuZoom(float D);

private:
	int32 KiyoCalls = 0;
	enum class EMenu : uint8 { None, Title, Pause, Map, Choice };
	void SetMenu(EMenu M);

	struct FRun { FString Text; bool bHot = false; };
	/** [[語]] で区切る */
	static TArray<FRun> SplitRuns(const FString& Text);
	FSlateFontInfo Font(float Size, float Outline) const;
	FVector2D Measure(const FString& Text, float Size) const;
	void Text(const FString& S, float X, float Y, float Size, const FLinearColor& Color, float AlignX = 0.f, float Outline = 2.f, float Alpha = 1.f);
	/** 赤橙の強調つき・自動折り返し。描いた高さを返す */
	float RichText(const FString& S, float CenterX, float Y, float Size, float MaxWidth, float Outline, float Alpha, bool bLeft = false);
	void Box(float X, float Y, float W, float H, const FLinearColor& C);
	void Disc(float X, float Y, float R, const FLinearColor& C);
	void Ring(float X, float Y, float R, float Thick, const FLinearColor& C, float Ratio = 1.f);
	void Line2D(const FVector2D& A, const FVector2D& B, float Thick, const FLinearColor& C);
	void Star(float X, float Y, float R, const FLinearColor& C);
	void Tri(const FVector2D& A, const FVector2D& B, const FVector2D& C, const FLinearColor& Col);

	void DrawStatus();
	void DrawMinimap();
	void DrawWorldMarkers();
	void DrawSpeech();
	void DrawObjective();
	void DrawSubtitle();
	void DrawMini();
	void DrawCards();
	void DrawVehicle();
	void DrawMenu();
	void DrawBigMap();
	void MakeWaterTexture();
	/** 地図の拠点の絵柄。漁港は錨、岬は灯台、浜は波。ほかは白い点 */
	void PoiMark(const FBasouPoi& P, const FVector2D& Q, float Size);
	void DrawTitle();

	UPROPERTY() TObjectPtr<UTexture2D> MapTexture;
	/** 海と川。水のデータから起動時に描き、地図の絵の上に重ねる */
	UPROPERTY() TObjectPtr<UTexture2D> WaterTexture;
	UPROPERTY() TObjectPtr<UTexture2D> LogoTexture;
	/** 文字の形。Content/Fonts の TTF があればそれ、なければエンジン標準 */
	TSharedPtr<const FCompositeFont> Typeface;

	float S = 1.f;     // 画面の高さ1080を基準にした倍率
	float W = 1920.f;
	float H = 1080.f;
	double Now = 0.0;
	float Dt = 0.f;

	FString SubWho;
	FString SubText;
	float SubTime = 0.f;
	struct FToast { FString Text; float Time = 0.f; };
	TArray<FToast> Toasts;
	FString HelpText;
	float HelpTime = 0.f;
	FString ObjectiveText;
	float ObjectiveAge = 0.f;
	float TimerLeft = -1.f;
	struct FBar { FString Label; float Ratio = 0.f; };
	TMap<FName, FBar> Bars;
	TMap<FName, FBasouMarker> Markers;
	TArray<FVector> Route;
	FString Big;
	float BigTime = 0.f;
	FString CardTitle;
	FString CardSub;
	TArray<FString> CardLines;
	float CardTime = 0.f;
	int32 CardKind = 0;    // 1=開始 2=達成 3=失敗
	float Fade = 1.f;
	float FadeTarget = 0.f;
	float FadeSpeed = 1.f;
	bool bLetterbox = false;
	float LetterboxK = 0.f;
	FString PromptText;
	float PromptHold = 0.f;

	EMenu Menu = EMenu::None;
	FString MenuTitle;
	TArray<FBasouChoice> Options;
	TFunction<void(int32)> OnChoice;
	int32 Cursor = 0;
	float MapZoom = 1.f;
	FVector2D MapPan = FVector2D::ZeroVector;
};
