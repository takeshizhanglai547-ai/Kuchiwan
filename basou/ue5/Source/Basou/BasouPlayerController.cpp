#include "BasouPlayerController.h"
#include "Basou.h"
#include "BasouActivities.h"
#include "BasouGameInstance.h"
#include "BasouGameMode.h"
#include "BasouHUD.h"
#include "BasouInteract.h"
#include "BasouMissionRunner.h"
#include "BasouNpc.h"
#include "BasouPlayer.h"
#include "BasouPopulation.h"
#include "BasouVehicle.h"
#include "Engine/LocalPlayer.h"
#include "Engine/World.h"
#include "EnhancedInputComponent.h"
#include "EnhancedInputSubsystems.h"
#include "InputAction.h"
#include "InputMappingContext.h"
#include "InputModifiers.h"

ABasouPlayerController::ABasouPlayerController()
{
	PrimaryActorTick.bCanEverTick = true;
	bShowMouseCursor = false;
}

ABasouPlayer* ABasouPlayerController::Ume() const { return Cast<ABasouPlayer>(GetPawn()); }

UInputAction* ABasouPlayerController::MakeButton(EAct A)
{
	UInputAction* I = NewObject<UInputAction>(this, FName(*FString::Printf(TEXT("IA_Button%d"), static_cast<int32>(A))));
	I->ValueType = EInputActionValueType::Boolean;
	I->bTriggerWhenPaused = true;
	Buttons.Add(I);
	return I;
}

void ABasouPlayerController::BuildInput()
{
	if (Context) { return; }
	Context = NewObject<UInputMappingContext>(this, TEXT("IMC_Basou"));
	auto Axis = [this](const TCHAR* Name)
	{
		UInputAction* A = NewObject<UInputAction>(this, FName(Name));
		A->ValueType = EInputActionValueType::Axis2D;
		A->bTriggerWhenPaused = true;
		return A;
	};
	MoveAction = Axis(TEXT("IA_Move"));
	LookAction = Axis(TEXT("IA_Look"));
	StickAction = Axis(TEXT("IA_Stick"));

	// 前後左右（Y=前）。Swizzle で縦軸に、Negate で反対向きにする
	auto MapMove = [this](const FKey& K, bool bY, bool bNeg)
	{
		FEnhancedActionKeyMapping& M = Context->MapKey(MoveAction, K);
		if (bNeg) { M.Modifiers.Add(NewObject<UInputModifierNegate>(Context)); }
		if (bY) { M.Modifiers.Add(NewObject<UInputModifierSwizzleAxis>(Context)); }
	};
	MapMove(EKeys::W, true, false);
	MapMove(EKeys::S, true, true);
	MapMove(EKeys::A, false, true);
	MapMove(EKeys::D, false, false);
	MapMove(EKeys::Up, true, false);
	MapMove(EKeys::Down, true, true);
	MapMove(EKeys::Left, false, true);
	MapMove(EKeys::Right, false, false);
	Context->MapKey(MoveAction, EKeys::Gamepad_Left2D);
	Context->MapKey(LookAction, EKeys::Mouse2D);
	Context->MapKey(StickAction, EKeys::Gamepad_Right2D);

	for (int32 I = 0; I < static_cast<int32>(EAct::COUNT); ++I) { MakeButton(static_cast<EAct>(I)); }
	auto Map = [this](EAct A, std::initializer_list<FKey> Keys)
	{
		for (const FKey& K : Keys) { Context->MapKey(Buttons[static_cast<int32>(A)], K); }
	};
	Map(EAct::Jump, { EKeys::SpaceBar, EKeys::Gamepad_FaceButton_Bottom });
	Map(EAct::Sprint, { EKeys::LeftShift, EKeys::RightShift, EKeys::Gamepad_LeftThumbstick });
	Map(EAct::Interact, { EKeys::E, EKeys::Gamepad_FaceButton_Left });
	Map(EAct::Enter, { EKeys::F, EKeys::Gamepad_FaceButton_Top });
	Map(EAct::Attack, { EKeys::LeftMouseButton, EKeys::X, EKeys::Gamepad_RightTrigger });
	Map(EAct::Aim, { EKeys::RightMouseButton, EKeys::Z, EKeys::Gamepad_LeftTrigger });
	Map(EAct::Crouch, { EKeys::C, EKeys::LeftControl, EKeys::Gamepad_RightThumbstick });
	Map(EAct::Dodge, { EKeys::V, EKeys::Gamepad_FaceButton_Right });
	Map(EAct::Horn, { EKeys::H, EKeys::Gamepad_DPad_Right });
	Map(EAct::Taunt, { EKeys::T, EKeys::Gamepad_DPad_Down });
	Map(EAct::Reload, { EKeys::R, EKeys::Gamepad_DPad_Left });
	Map(EAct::Drop, { EKeys::G });
	Map(EAct::WeaponNext, { EKeys::MouseScrollDown, EKeys::Tab, EKeys::Gamepad_RightShoulder });
	Map(EAct::WeaponPrev, { EKeys::MouseScrollUp, EKeys::Q, EKeys::Gamepad_LeftShoulder });
	Map(EAct::Slot1, { EKeys::One });
	Map(EAct::Slot2, { EKeys::Two });
	Map(EAct::Slot3, { EKeys::Three });
	Map(EAct::Slot4, { EKeys::Four });
	Map(EAct::Slot5, { EKeys::Five });
	Map(EAct::Slot6, { EKeys::Six });
	Map(EAct::Slot7, { EKeys::Seven });
	Map(EAct::Slot8, { EKeys::Eight });
	Map(EAct::Pause, { EKeys::Escape, EKeys::BackSpace, EKeys::Gamepad_Special_Right });
	Map(EAct::Map, { EKeys::M, EKeys::Gamepad_Special_Left });
	Map(EAct::Phone, { EKeys::P, EKeys::Gamepad_DPad_Up });
	Map(EAct::Items, { EKeys::I });
	Map(EAct::Kiyo, { EKeys::K });
	Map(EAct::Confirm, { EKeys::Enter });
}

void ABasouPlayerController::SetupInputComponent()
{
	Super::SetupInputComponent();
	BuildInput();
	UEnhancedInputComponent* E = Cast<UEnhancedInputComponent>(InputComponent);
	if (!E)
	{
		UE_LOG(LogBasou, Error, TEXT("Enhanced Input が使われていません。Config/DefaultInput.ini の DefaultInputComponentClass を確認してください。"));
		return;
	}
	E->BindAction(MoveAction, ETriggerEvent::Triggered, this, &ABasouPlayerController::OnMove);
	E->BindAction(MoveAction, ETriggerEvent::Completed, this, &ABasouPlayerController::OnMoveEnd);
	E->BindAction(LookAction, ETriggerEvent::Triggered, this, &ABasouPlayerController::OnLook);
	E->BindAction(StickAction, ETriggerEvent::Triggered, this, &ABasouPlayerController::OnStick);
	for (UInputAction* B : Buttons)
	{
		E->BindAction(B, ETriggerEvent::Started, this, &ABasouPlayerController::OnButton);
		E->BindAction(B, ETriggerEvent::Completed, this, &ABasouPlayerController::OnButtonUp);
	}
}

void ABasouPlayerController::BeginPlay()
{
	Super::BeginPlay();
	if (const ULocalPlayer* L = GetLocalPlayer())
	{
		if (UEnhancedInputLocalPlayerSubsystem* S = L->GetSubsystem<UEnhancedInputLocalPlayerSubsystem>()) { S->AddMappingContext(Context, 0); }
	}
	SetInputMode(FInputModeGameOnly());
	AutoSaveTime = 180.0;
}

ABasouPlayerController::EAct ABasouPlayerController::ActOf(const UInputAction* A) const
{
	for (int32 I = 0; I < Buttons.Num(); ++I) { if (Buttons[I] == A) { return static_cast<EAct>(I); } }
	return EAct::COUNT;
}

void ABasouPlayerController::OnMove(const FInputActionValue& Value) { LastMove = Value.Get<FVector2D>(); }
void ABasouPlayerController::OnMoveEnd(const FInputActionValue& Value) { LastMove = FVector2D::ZeroVector; }

void ABasouPlayerController::OnLook(const FInputActionValue& Value)
{
	const ABasouHUD* H = ABasouHUD::Get(this);
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	ABasouPlayer* U = Ume();
	if (!U || (H && H->IsMenuOpen())) { return; }
	const double K = 2.0 * (GI ? GI->State->LookSpeed : 1.f) * (U->IsAiming() ? 0.55 : 1.0);
	const FVector2D V = Value.Get<FVector2D>();
	U->AddLook(FVector2D(V.X * K, V.Y * K));   // Mouse2D はマウスを上へ動かすと正（見上げる）
}

void ABasouPlayerController::OnStick(const FInputActionValue& Value)
{
	const ABasouHUD* H = ABasouHUD::Get(this);
	const UBasouGameInstance* GI = UBasouGameInstance::Get(this);
	ABasouPlayer* U = Ume();
	const UWorld* W = GetWorld();
	if (!U || !W || (H && H->IsMenuOpen())) { return; }
	const FVector2D V = Value.Get<FVector2D>();
	if (V.Size() < 0.15) { return; }
	const double K = W->GetDeltaSeconds() * (GI ? GI->State->LookSpeed : 1.f);
	U->AddLook(FVector2D(V.X * 165.0 * K, V.Y * 105.0 * K));
}

void ABasouPlayerController::OnButton(const FInputActionInstance& Instance) { Press(ActOf(Instance.GetSourceAction())); }
void ABasouPlayerController::OnButtonUp(const FInputActionInstance& Instance) { Unpress(ActOf(Instance.GetSourceAction())); }

void ABasouPlayerController::Press(EAct A)
{
	ABasouHUD* H = ABasouHUD::Get(this);
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouPlayer* U = Ume();
	if (!H || !G || !U) { return; }

	// 1) メニューが開いている
	if (H->IsMenuOpen())
	{
		switch (A)
		{
		case EAct::Jump: case EAct::Interact: case EAct::Confirm: case EAct::Attack: H->MenuConfirm(); break;
		case EAct::Pause: case EAct::Dodge: case EAct::Aim: case EAct::Map: case EAct::Back: H->MenuBack(); break;
		case EAct::WeaponNext: H->MenuZoom(-1.f); break;
		case EAct::WeaponPrev: H->MenuZoom(1.f); break;
		case EAct::Taunt: H->MenuMove(0, 1); break;
		case EAct::Phone: H->MenuMove(0, -1); break;
		case EAct::Reload: H->MenuMove(-1, 0); break;
		case EAct::Horn: H->MenuMove(1, 0); break;
		default: break;
		}
		return;
	}
	if (A == EAct::Pause && !G->GetActivities()->IsPlaying()) { H->OpenPause(); return; }

	// 2) 遊びの最中
	if (ABasouActivities* Act = G->GetActivities(); Act && Act->IsPlaying())
	{
		if (A == EAct::Jump || A == EAct::Interact || A == EAct::Confirm || A == EAct::Attack) { Act->MiniKey(EBasouMiniKey::Ok, true); }
		else if (A == EAct::Pause) { Act->MiniKey(EBasouMiniKey::Cancel, true); }
		return;
	}
	// 3) 会話劇
	if (G->GetMissions() && G->GetMissions()->IsCutscene())
	{
		if (A == EAct::Jump || A == EAct::Interact || A == EAct::Confirm || A == EAct::Attack) { G->GetMissions()->SkipCut(); }
		return;
	}
	if (U->IsRespawning()) { return; }

	// 4) ふつうの操作
	switch (A)
	{
	case EAct::Jump: U->PressJump(); break;
	case EAct::Sprint: U->SetSprint(true); break;
	case EAct::Attack: U->SetAttack(true); break;
	case EAct::Aim: U->SetAim(true); break;
	case EAct::Crouch: U->PressCrouch(); break;
	case EAct::Dodge: U->Dodge(); break;
	case EAct::Horn: U->SetHornHeld(true); break;
	case EAct::Taunt: U->Taunt(); break;
	case EAct::Reload: U->Reload(); break;
	case EAct::Drop: U->DropWeapon(); break;
	case EAct::WeaponNext: U->CycleWeapon(1); break;
	case EAct::WeaponPrev: U->CycleWeapon(-1); break;
	case EAct::Enter: U->EnterExit(); break;
	case EAct::Map: H->OpenMap(); break;
	case EAct::Phone: H->OpenPhone(); break;
	case EAct::Items: H->OpenItems(); break;
	case EAct::Kiyo: if (G->GetPopulation()) { G->GetPopulation()->ToggleKiyo(); } break;
	case EAct::Interact:
	{
		if (G->GetInteractions() && G->GetInteractions()->Press()) { break; }
		// 何もなければ、近くの人に話しかける（通報中なら止める）
		ABasouNpc* Best = nullptr;
		double BestD = 260.0;
		for (ABasouCharacter* C : G->GetCharacters())
		{
			ABasouNpc* N = Cast<ABasouNpc>(C);
			if (!IsValid(N) || N->IsDown() || N->IsHidden() || N->IsAnimal() || N->GetVehicle()) { continue; }
			const double D = FVector::Dist2D(N->GetActorLocation(), U->GetActorLocation());
			if (D < BestD) { BestD = D; Best = N; }
		}
		if (Best && !U->GetVehicle()) { if (!Best->CancelCall()) { Best->Talk(U); } }
		break;
	}
	default:
		if (A >= EAct::Slot1 && A <= EAct::Slot8) { U->SelectSlot(static_cast<int32>(A) - static_cast<int32>(EAct::Slot1) + 1); }
		break;
	}
}

void ABasouPlayerController::Unpress(EAct A)
{
	const ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouPlayer* U = Ume();
	if (!U || !G) { return; }
	switch (A)
	{
	case EAct::Jump: U->ReleaseJump(); break;
	case EAct::Sprint: U->SetSprint(false); break;
	case EAct::Attack: U->SetAttack(false); break;
	case EAct::Aim: U->SetAim(false); break;
	case EAct::Horn: U->SetHornHeld(false); break;
	case EAct::Interact: if (G->GetInteractions()) { G->GetInteractions()->Release(); } break;
	default: break;
	}
	if (G->GetActivities() && G->GetActivities()->IsPlaying() && (A == EAct::Jump || A == EAct::Interact || A == EAct::Confirm || A == EAct::Attack)) { G->GetActivities()->MiniKey(EBasouMiniKey::Ok, false); }
}

void ABasouPlayerController::PlayerTick(float DeltaTime)
{
	Super::PlayerTick(DeltaTime);
	ABasouHUD* H = ABasouHUD::Get(this);
	ABasouGameMode* G = GetWorld()->GetAuthGameMode<ABasouGameMode>();
	ABasouPlayer* U = Ume();
	if (!H || !G || !U) { return; }

	const FIntPoint Step(LastMove.X > 0.5 ? 1 : LastMove.X < -0.5 ? -1 : 0, LastMove.Y > 0.5 ? -1 : LastMove.Y < -0.5 ? 1 : 0);
	const bool bMini = G->GetActivities() && G->GetActivities()->IsPlaying();
	if (H->IsMenuOpen() || bMini)
	{
		U->SetMoveInput(FVector2D::ZeroVector);
		RepeatTime -= DeltaTime;
		const bool bNew = Step != LastStep;
		if (Step != FIntPoint::ZeroValue && (bNew || (RepeatTime <= 0.f && !bMini)))
		{
			RepeatTime = bNew ? 0.35f : 0.1f;
			if (H->IsMenuOpen()) { H->MenuMove(Step.X, Step.Y); }
			else if (Step.X != 0) { G->GetActivities()->MiniKey(Step.X < 0 ? EBasouMiniKey::Left : EBasouMiniKey::Right, true); }
			else { G->GetActivities()->MiniKey(Step.Y < 0 ? EBasouMiniKey::Up : EBasouMiniKey::Down, true); }
		}
	}
	else { U->SetMoveInput(U->HasControl() ? LastMove : FVector2D::ZeroVector); }
	LastStep = Step;

	// 3分ごとに自動で記録（任務や手配の最中はしない）
	AutoSaveTime -= DeltaTime;
	if (AutoSaveTime <= 0.0)
	{
		AutoSaveTime = 180.0;
		if (G->GetMissions() && !G->GetMissions()->IsRunning() && !U->IsRespawning() && !bMini) { G->SaveNow(); }
	}
}
