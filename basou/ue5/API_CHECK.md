# API 照合の記録（UE 5.9 公式ドキュメント）

> **Unreal Engine 5.9 の実機では未検証です。** ここにあるのは「公式の説明ページに同じ名前が載っているか」を確かめた記録で、組み立てや動作の保証ではありません。

- 照合の仕方: 説明ページを機械で読み、このプロジェクトのソースに出てくる名前と突き合わせました。C++ は、ページから読み取った宣言で作った仮のヘッダー（`tests/stubs`）を使い、clang で引数の数と型まで検査しています。
- 「使っている名前」は、ソースに出てくる名前のうち、そのクラスのページに載っているものです。名前が同じなら別クラスのものも含みうるので、少し多めに出ます。
- C++ のページは 5.9 版です。**Python のページは、5.9 の住所で開いても見出しが 5.8 のまま**でした（2026-12-22 時点）。5.9 での変更を見落としている可能性があります。
- 表にない `FString` `FVector` `FMath` `TArray` などの基本の型は、細かく照合していません。

## 1. C++

ページの住所は `https://dev.epicgames.com/documentation/en-us/unreal-engine/` に下の「ページ」を続けたものです。

| 型 | ヘッダー | 使っている名前 | 判定 |
|---|---|---|---|
| [AActor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AActor) | `GameFramework/Actor.h` | `AddActorLocalRotation`, `AttachToActor`, `AttachToComponent`, `BeginPlay`, `Destroy`, `DetachFromActor`, `EndPlay`, `FellOutOfWorld`, `GetActorForwardVector`, `GetActorLocation`, `GetActorRightVector`, `GetActorRotation`, `GetActorTransform`, `GetActorUpVector`, `GetGameInstance`, `GetLevel`, `GetVelocity`, `GetWorld`, `HasActorBegunPlay`, `IsHidden`, `Modify`, `Owner`, `ReceiveHit`, `Reset`, `SetActorEnableCollision`, `SetActorHiddenInGame`, `SetActorLocation`, `SetActorLocationAndRotation`, `SetActorRelativeLocation`, `SetActorRelativeRotation`, `SetActorRotation`, `SetActorScale3D`, `SetActorTickEnabled`, `SetActorTickInterval`, `SetLifeSpan`, `Tags`, `Tick` | ok |
| [ACameraActor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ACameraActor) | `Camera/CameraActor.h` | `BeginPlay`, `GetCameraComponent` | ok |
| [ACharacter](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ACharacter) | `GameFramework/Character.h` | `BeginPlay`, `Crouch`, `GetCapsuleComponent`, `GetCharacterMovement`, `GetMesh`, `IsCrouched`, `Jump`, `LaunchCharacter`, `UnCrouch` | ok |
| [AController](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AController) | `GameFramework/Controller.h` | `GetControlRotation`, `GetNavAgentPropertiesRef`, `GetPawn`, `Reset`, `SetControlRotation` | ok |
| [ADirectionalLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ADirectionalLight) | `Engine/DirectionalLight.h` | `GetComponent` | ok |
| [AExponentialHeightFog](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AExponentialHeightFog) | `Engine/ExponentialHeightFog.h` | `GetComponent`, `bEnabled` | ok |
| [AGameModeBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AGameModeBase) | `GameFramework/GameModeBase.h` | `Reset`, `RestartPlayer`, `RestartPlayerAtTransform` | ok |
| [AHUD](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AHUD) | `GameFramework/HUD.h` | `DrawHUD`, `GetOwningPlayerController`, `Project` | ok |
| [APawn](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APawn) | `GameFramework/Pawn.h` | `AddMovementInput`, `BeginPlay`, `EndPlay`, `GetControlRotation`, `GetController`, `GetNavAgentPropertiesRef`, `GetVelocity`, `Reset` | ok |
| [APlayerCameraManager](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APlayerCameraManager) | `Camera/PlayerCameraManager.h` | `EndPlay`, `GetCameraLocation`, `GetOwningPlayerController` | ok |
| [APlayerController](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APlayerController) | `GameFramework/PlayerController.h` | `BeginPlay`, `EndPlay`, `FellOutOfWorld`, `GetHUD`, `GetLocalPlayer`, `Pause`, `PlayerTick`, `Reset`, `SetInputMode`, `SetViewTargetWithBlend`, `SetupInputComponent` | ok |
| [ASkyAtmosphere](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ASkyAtmosphere) | `Components/SkyAtmosphereComponent.h` | `GetComponent` | ok |
| [ASkyLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ASkyLight) | `Engine/SkyLight.h` | `GetLightComponent`, `bEnabled` | ok |
| [AStaticMeshActor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AStaticMeshActor) | `Engine/StaticMeshActor.h` | `GetStaticMeshComponent`, `SetMobility` | ok |
| [EAutoPossessAI](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EAutoPossessAI) | `Engine/EngineTypes.h` | `Disabled` | ok |
| [EFontHinting](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/EFontHinting) | `Fonts/CompositeFont.h` | `Default`, `None` | ok |
| [EFontLoadingPolicy](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/EFontLoadingPolicy) | `Fonts/CompositeFont.h` | `LazyLoad` | ok |
| [EInputActionValueType](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/EInputActionValueType) | `InputActionValue.h` | `UMETA` | ok |
| [EJson](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/EJson) | `Serialization/JsonTypes.h` | `Array`, `Boolean`, `None`, `Null`, `Number`, `Object`, `String` | ok |
| [EKeys](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/InputCore/EKeys) | `InputCoreTypes.h` | `A`, `Add`, `B`, `BackSpace`, `C`, `D`, `Down`, `E`, `Eight`, `End`, `Enter`, `Escape`, `F`, `Five`, `Four`, `G`, `Gamepad_DPad_Down`, `Gamepad_DPad_Left`, `Gamepad_DPad_Right`, `Gamepad_DPad_Up`, `Gamepad_FaceButton_Bottom`, `Gamepad_FaceButton_Left`, `Gamepad_FaceButton_Right`, `Gamepad_FaceButton_Top`, `Gamepad_Left2D`, `Gamepad_LeftShoulder`, `Gamepad_LeftThumbstick`, `Gamepad_LeftTrigger`, `Gamepad_Right2D`, `Gamepad_RightShoulder`, `Gamepad_RightThumbstick`, `Gamepad_RightTrigger`, `Gamepad_Special_Left`, `Gamepad_Special_Right`, `Gravity`, `H`, `Home`, `I`, `Initialize`, `Insert`, `J`, `K`, `L`, `Left`, `LeftControl`, `LeftMouseButton`, `LeftShift`, `M`, `Mouse2D`, `MouseScrollDown`, `MouseScrollUp`, `N`, `O`, `One`, `P`, `Pause`, `Q`, `R`, `Right`, `RightMouseButton`, `RightShift`, `RotationRate`, `S`, `Seven`, `Six`, `SpaceBar`, `T`, `Tab`, `Three`, `Tilt`, `Two`, `U`, `Up`, `V`, `W`, `X`, `Y`, `Z` | ok |
| [ETriggerEvent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/ETriggerEvent) | `InputTriggers.h` | `Completed`, `None`, `Started`, `Triggered` | ok |
| [EVisibilityBasedAnimTickOption](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EVisibilityBasedAnimTickOption) | `Components/SkinnedMeshComponent.h` | `OnlyTickPoseWhenRendered` | ok |
| [FActorSpawnParameters](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FActorSpawnParameters) | `Engine/World.h` | `Owner`, `SpawnCollisionHandlingOverride` | ok |
| [FAnimExtractContext](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAnimExtractContext) | `Animation/AnimationAsset.h` | （型だけ） | ok |
| [FAnimInstanceProxy](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAnimInstanceProxy) | `Animation/AnimInstanceProxy.h` | `Evaluate`, `Evaluate_WithRoot`, `GetActorTransform`, `GetComponentTransform`, `GetDeltaSeconds`, `GetSkeleton`, `Initialize`, `Update` | ok |
| [FAnimationPoseData](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAnimationPoseData) | `Animation/AnimationPoseData.h` | （型だけ） | ok |
| [FAttachmentTransformRules](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAttachmentTransformRules) | `Engine/EngineTypes.h` | `KeepWorldTransform`, `SnapToTargetNotIncludingScale` | ok |
| [FBoneContainer](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FBoneContainer) | `BoneContainer.h` | `Asset`, `Contains`, `GetNumBones`, `GetParentBoneIndex`, `GetReferenceSkeleton`, `GetSkeletalMeshAsset`, `IsValid`, `MakeMeshPoseIndex`, `Reset` | ok |
| [FCanvasTextItem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasTextItem) | `CanvasItem.h` | `Text` | ok |
| [FCanvasTileItem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasTileItem) | `CanvasItem.h` | `Rotation`, `Size`, `Z` | ok |
| [FCanvasTriangleItem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasTriangleItem) | `CanvasItem.h` | `SetColor` | ok |
| [FCanvasUVTri](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasUVTri) | `Engine/EngineTypes.h` | `V0_Color`, `V0_Pos`, `V0_UV`, `V1_Color`, `V1_Pos`, `V1_UV`, `V2_Color`, `V2_Pos`, `V2_UV` | ok |
| [FCollisionObjectQueryParams](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCollisionObjectQueryParams) | `CollisionQueryParams.h` | `AddObjectTypesToQuery`, `IsValid` | ok |
| [FCollisionQueryParams](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCollisionQueryParams) | `CollisionQueryParams.h` | `AddIgnoredActor`, `ToString` | ok |
| [FColor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FColor) | `Math/Color.h` | `A`, `B`, `Black`, `FromHex`, `G`, `R`, `ToString`, `White`, `WithAlpha` | ok |
| [FCompositeFont](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FCompositeFont) | `Fonts/CompositeFont.h` | （型だけ） | ok |
| [FCoreStyle](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FCoreStyle) | `Styling/CoreStyle.h` | `Create`, `Get`, `GetDefaultFontStyle`, `IsInitialized` | ok |
| [FDateTime](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FDateTime) | `Misc/DateTime.h` | `GetDay`, `GetHour`, `GetTicks`, `Now`, `Parse`, `ToString` | ok |
| [FDetachmentTransformRules](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FDetachmentTransformRules) | `Engine/EngineTypes.h` | `KeepWorldTransform` | ok |
| [FEnhancedActionKeyMapping](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/FEnhancedActionKeyMapping) | `EnhancedActionKeyMapping.h` | `Key`, `Modifiers` | ok |
| [FFileHelper](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FFileHelper) | `Misc/FileHelper.h` | `LoadFileToArray`, `LoadFileToString` | ok |
| [FFontOutlineSettings](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FFontOutlineSettings) | `Fonts/SlateFontInfo.h` | （型だけ） | ok |
| [FHitResult](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FHitResult) | `Engine/HitResult.h` | `Distance`, `GetActor`, `GetComponent`, `ImpactNormal`, `ImpactPoint`, `Init`, `Item`, `Reset`, `Time`, `ToString` | ok |
| [FInputActionInstance](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/FInputActionInstance) | `InputAction.h` | `GetSourceAction` | ok |
| [FInputActionValue](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/FInputActionValue) | `InputActionValue.h` | `Axis2D`, `Get`, `Reset`, `ToString` | ok |
| [FInputModeGameOnly](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FInputModeGameOnly) | `GameFramework/PlayerController.h` | （型だけ） | ok |
| [FJsonObject](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/FJsonObject) | `Dom/JsonObject.h` | `RemoveIf`, `TryGetField` | ok |
| [FJsonValue](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/FJsonValue) | `Dom/JsonValue.h` | `AsArray`, `AsBool`, `AsObject`, `GetType`, `TryGetBool`, `TryGetNumber`, `TryGetString` | ok |
| [FJsonValueObject](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/FJsonValueObject) | `Dom/JsonValue.h` | `GetType` | ok |
| [FKBoxElem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FKBoxElem) | `PhysicsEngine/BoxElem.h` | `Center`, `Rotation`, `X`, `Y`, `Z` | ok |
| [FKey](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/InputCore/FKey) | `InputCoreTypes.h` | `IsValid`, `ToString` | ok |
| [FLinearColor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FLinearColor) | `Math/Color.h` | `A`, `B`, `Black`, `Dist`, `G`, `MakeFromHSV8`, `R`, `ToString`, `White` | ok |
| [FMath](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FMath) | `Math/UnrealMathUtility.h` | `Clamp`, `ClosestPointOnSegment`, `DegreesToRadians`, `FInterpConstantTo`, `FInterpTo`, `FRandRange`, `GetMappedRangeValueClamped`, `IsNearlyEqual`, `IsNearlyZero`, `Lerp`, `RInterpConstantTo`, `RadiansToDegrees`, `RandRange`, `SmoothStep`, `Square`, `VInterpTo`, `VRandCone` | ok |
| [FName](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FName) | `UObject/NameTypes.h` | `IsNone`, `IsValid`, `Number`, `ToString` | ok |
| [FPaths](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FPaths) | `Misc/Paths.h` | `ConvertRelativePathToFull`, `FileExists`, `ProjectContentDir`, `Split` | ok |
| [FPoseContext](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FPoseContext) | `Animation/AnimNodeBase.h` | `Curve`, `Pose`, `ResetToRefPose` | ok |
| [FRandomStream](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FRandomStream) | `Math/RandomStream.h` | `FRand`, `FRandRange`, `GetUnitVector`, `Initialize`, `RandRange`, `Reset`, `ToString`, `VRandCone` | ok |
| [FReferenceSkeleton](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FReferenceSkeleton) | `ReferenceSkeleton.h` | `GetBoneName`, `IsValidIndex` | ok |
| [FSlateApplication](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Slate/FSlateApplication) | `Framework/Application/SlateApplication.h` | `Create`, `Get`, `IsInitialized`, `Tick` | ok |
| [FSlateFontInfo](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FSlateFontInfo) | `Fonts/SlateFontInfo.h` | `OutlineSettings`, `Size` | ok |
| [FStandaloneCompositeFont](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FStandaloneCompositeFont) | `Fonts/CompositeFont.h` | （型だけ） | ok |
| [FString](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FString) | `Containers/UnrealString.h.inl` | `Append`, `AppendChar`, `ConstructFromPtrSize`, `Contains`, `Find`, `FindChar`, `FromInt`, `InsertAt`, `IsEmpty`, `IsValidIndex`, `Left`, `Len`, `Mid`, `Printf`, `RemoveAt`, `Replace`, `Reset`, `Right`, `Split`, `StartsWith` | ok |
| [FText](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FText) | `Internationalization/Text.h` | `Flags`, `FromString`, `IsEmpty`, `ToString` | ok |
| [IFileManager](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/IFileManager) | `HAL/FileManager.h` | `FileExists`, `FindFiles`, `Get` | ok |
| [TActorIterator](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/TActorIterator) | `EngineUtils.h` | （型だけ） | ok |
| [TJsonReader](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/TJsonReader) | `Serialization/JsonReader.h` | `Create` | ok |
| [TJsonReaderFactory](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/TJsonReaderFactory) | `Serialization/JsonReader.h` | `Create` | ok |
| [UAnimInstance](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UAnimInstance) | `Animation/AnimInstance.h` | `CreateAnimInstanceProxy`, `DestroyAnimInstanceProxy`, `GetDeltaSeconds`, `GetSubsystem`, `GetWorld`, `IsInitialized`, `NativeUpdateAnimation` | ok |
| [UAnimSequence](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UAnimSequence) | `Animation/AnimSequence.h` | `GetAnimationPose` | ok |
| [UAudioComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UAudioComponent) | `Components/AudioComponent.h` | `EndPlay`, `GetSound`, `IsPlaying`, `Play`, `Priority`, `SetPitchMultiplier`, `SetSound`, `SetVolumeMultiplier`, `Stop` | ok |
| [UBlueprintFunctionLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UBlueprintFunctionLibrary) | `Kismet/BlueprintFunctionLibrary.h` | （型だけ） | ok |
| [UBodySetup](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UBodySetup) | `PhysicsEngine/BodySetup.h` | `AggGeom`, `CreatePhysicsMeshes`, `InvalidatePhysicsData`, `RemoveSimpleCollision` | ok |
| [UBoxComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UBoxComponent) | `Components/BoxComponent.h` | `SetBoxExtent` | ok |
| [UCameraComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCameraComponent) | `Camera/CameraComponent.h` | `FieldOfView`, `SetConstraintAspectRatio`, `SetFieldOfView`, `bUsePawnControlRotation` | ok |
| [UCharacterMovementComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCharacterMovementComponent) | `GameFramework/CharacterMovementComponent.h` | `AddForce`, `AddImpulse`, `AirControl`, `BeginPlay`, `BrakingDecelerationWalking`, `Crouch`, `DisableMovement`, `IsFalling`, `IsMovingOnGround`, `JumpZVelocity`, `Launch`, `Mass`, `MaxAcceleration`, `MaxStepHeight`, `MaxWalkSpeed`, `MaxWalkSpeedCrouched`, `RotationRate`, `SetMovementMode`, `SetWalkableFloorAngle`, `UnCrouch`, `bOrientRotationToMovement`, `bRunPhysicsWithNoController`, `bUseControllerDesiredRotation` | ok |
| [UDamageType](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UDamageType) | `GameFramework/DamageType.h` | （型だけ） | ok |
| [UDirectionalLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UDirectionalLightComponent) | `Components/DirectionalLightComponent.h` | `SetAtmosphereSunLight` | ok |
| [UEnhancedInputComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UEnhancedInputComponent) | `EnhancedInputComponent.h` | `BindAction` | ok |
| [UExponentialHeightFogComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UExponentialHeightFogComponent) | `Components/ExponentialHeightFogComponent.h` | `SetFogDensity` | ok |
| [UFont](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UFont) | `Engine/Font.h` | （型だけ） | ok |
| [UGameInstance](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameInstance) | `Engine/GameInstance.h` | `GetSubsystem`, `GetWorld`, `Init` | ok |
| [UGameInstanceSubsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameInstanceSubsystem) | `Subsystems/GameInstanceSubsystem.h` | `GetGameInstance` | ok |
| [UGameplayStatics](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameplayStatics) | `Kismet/GameplayStatics.h` | `DoesSaveGameExist`, `FinishSpawningActor`, `GetCurrentLevelName`, `GetGameInstance`, `GetPlayerCameraManager`, `GetPlayerController`, `GetPlayerPawn`, `GetTimeSeconds`, `LoadGameFromSlot`, `OpenLevel`, `PlaySound2D`, `PlaySoundAtLocation`, `SaveGameToSlot`, `SetGamePaused` | ok |
| [UInputAction](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UInputAction) | `InputAction.h` | `Modifiers`, `ValueType`, `bTriggerWhenPaused` | ok |
| [UInputMappingContext](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UInputMappingContext) | `InputMappingContext.h` | `MapKey` | ok |
| [UInputModifierNegate](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UInputModifierNegate) | `InputModifiers.h` | （型だけ） | ok |
| [UInputModifierSwizzleAxis](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UInputModifierSwizzleAxis) | `InputModifiers.h` | （型だけ） | ok |
| [UInstancedStaticMeshComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UInstancedStaticMeshComponent) | `Components/InstancedStaticMeshComponent.h` | `AddInstances`, `ClearInstances`, `GetInstanceCount`, `GetInstanceTransform`, `RemoveInstance`, `SetCullDistances`, `UpdateInstanceTransform` | ok |
| [UKismetSystemLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UKismetSystemLibrary) | `Kismet/KismetSystemLibrary.h` | `DrawDebugLine`, `IsValid`, `QuitGame` | ok |
| [ULocalPlayer](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ULocalPlayer) | `Engine/LocalPlayer.h` | `GetGameInstance`, `GetSubsystem`, `GetWorld`, `Origin`, `Size` | ok |
| [UMaterialInstanceDynamic](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UMaterialInstanceDynamic) | `Materials/MaterialInstanceDynamic.h` | `Create`, `SetVectorParameterValue` | ok |
| [UMaterialInterface](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UMaterialInterface) | `Materials/MaterialInterface.h` | `GetMaterial` | ok |
| [UObject](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/CoreUObject/UObject) | `UObject/Object.h` | `Modify` | ok |
| [UPointLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UPointLightComponent) | `Components/PointLightComponent.h` | （型だけ） | ok |
| [UPrimitiveComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UPrimitiveComponent) | `Components/PrimitiveComponent.h` | `AddForce`, `AddForceAtLocation`, `AddImpulse`, `AddTorqueInRadians`, `BeginPlay`, `CreateAndSetMaterialInstanceDynamic`, `GetBodySetup`, `GetMaterial`, `GetNumMaterials`, `GetPhysicsAngularVelocityInRadians`, `GetPhysicsLinearVelocity`, `GetPhysicsLinearVelocityAtPoint`, `OnComponentHit`, `SetAllPhysicsLinearVelocity`, `SetAngularDamping`, `SetCastShadow`, `SetCenterOfMass`, `SetCollisionEnabled`, `SetCollisionProfileName`, `SetCollisionResponseToChannel`, `SetLinearDamping`, `SetMassOverrideInKg`, `SetMaterial`, `SetNotifyRigidBodyCollision`, `SetPhysicsAngularVelocityInDegrees`, `SetPhysicsLinearVelocity`, `SetSimulatePhysics` | ok |
| [USaveGame](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USaveGame) | `GameFramework/SaveGame.h` | （型だけ） | ok |
| [USceneComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USceneComponent) | `Components/SceneComponent.h` | `AttachToComponent`, `Bounds`, `EndPlay`, `GetBounds`, `GetComponentLocation`, `GetComponentTransform`, `GetRelativeLocation`, `GetSocketLocation`, `SetMobility`, `SetRelativeLocation`, `SetRelativeLocationAndRotation`, `SetRelativeRotation`, `SetRelativeScale3D`, `SetVisibility`, `SetWorldRotation`, `SetupAttachment` | ok |
| [USkeletalMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USkeletalMesh) | `Engine/SkeletalMesh.h` | `Build`, `Clear`, `CreateBodySetup`, `GetBodySetup`, `GetBounds`, `GetPhysicsAsset`, `GetSkeleton` | ok |
| [USkeletalMeshComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USkeletalMeshComponent) | `Components/SkeletalMeshComponent.h` | `BeginPlay`, `CreateBodySetup`, `GetAnimInstance`, `GetBodySetup`, `GetSkeletalMeshAsset`, `IsPlaying`, `Play`, `SetAllPhysicsLinearVelocity`, `SetAnimInstanceClass`, `SetNotifyRigidBodyCollision`, `SetSimulatePhysics`, `SetSkeletalMesh`, `Stop` | ok |
| [USkyLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USkyLightComponent) | `Components/SkyLightComponent.h` | `SetIntensity`, `SetLightColor`, `SetRealTimeCapture` | ok |
| [USoundBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USoundBase) | `Sound/SoundBase.h` | `Parse`, `Priority` | ok |
| [USphereComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USphereComponent) | `Components/SphereComponent.h` | （型だけ） | ok |
| [USpotLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USpotLightComponent) | `Components/SpotLightComponent.h` | `SetOuterConeAngle` | ok |
| [USpringArmComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USpringArmComponent) | `GameFramework/SpringArmComponent.h` | `CameraLagSpeed`, `ProbeSize`, `SocketName`, `SocketOffset`, `TargetArmLength`, `TargetOffset`, `bEnableCameraLag`, `bUsePawnControlRotation` | ok |
| [UStaticMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UStaticMesh) | `Engine/StaticMesh.h` | `Build`, `CreateBodySetup`, `GetBodySetup`, `GetBoundingBox`, `GetBounds`, `GetMaterial`, `SetMaterial` | ok |
| [UStaticMeshComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UStaticMeshComponent) | `Components/StaticMeshComponent.h` | `BeginPlay`, `GetBodySetup`, `GetMaterial`, `GetNumMaterials`, `GetStaticMesh`, `SetCollisionProfileName`, `SetStaticMesh` | ok |
| [UTexture2D](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UTexture2D) | `Engine/Texture2D.h` | `GetSizeX`, `GetSizeY` | ok |
| [UWorld](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UWorld) | `Engine/World.h` | `BeginPlay`, `EndPlay`, `GetAuthGameMode`, `GetDeltaSeconds`, `GetGameInstance`, `GetLevel`, `GetSubsystem`, `GetTimeSeconds`, `GetWorld`, `IsInitialized`, `LineTraceSingleByChannel`, `LineTraceSingleByObjectType`, `OverlapBlockingTestByChannel`, `SpawnActor`, `SpawnActorDeferred`, `SweepMultiByObjectType`, `SweepSingleByChannel`, `SweepSingleByObjectType`, `Tick`, `void` | ok |
| [ECollisionEnabled](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ECollisionEnabled__Type) | `Engine/EngineTypes.h` | （型だけ） | ok |
| [EComponentMobility](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EComponentMobility__Type) | `Engine/EngineTypes.h` | （型だけ） | ok |
| [EEndPlayReason](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EEndPlayReason__Type) | `Engine/EngineTypes.h` | （型だけ） | ok |
| [EQuitPreference](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EQuitPreference__Type) | `Kismet/KismetSystemLibrary.h` | （型だけ） | ok |
| [ESearchCase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/ESearchCase__Type) | `Misc/CString.h` | （型だけ） | ok |
| [ETeleportType](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ETeleportType) | `Engine/EngineTypes.h` | （型だけ） | ok |
| [FAnimNode_Base](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAnimNode_Base) | `Animation/AnimNodeBase.h` | （型だけ） | ok |
| [FDefaultGameModuleImpl](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FDefaultGameModuleImpl) | `Modules/ModuleManager.h` | （型だけ） | ok |
| [FDeltaTimeRecord](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FDeltaTimeRecord) | `Animation/AnimationAsset.h` | （型だけ） | ok |

### ページで確かめられなかったもの

組み立てエラーが出たら、まずここを疑ってください。

| 名前 | 使っている所 | 事情 |
|---|---|---|
| `AHUD::Canvas` | BasouHUD.cpp | 5.9 のクラスページの一覧に出てこない（protected のため載らない可能性）。昔からある変数として使用 |
| `AActor::RootComponent` | 各アクター | 同上。protected の変数 |
| `ESpawnActorCollisionHandlingMethod`、`FBox`、`FCString`、`FCollisionShape`、`FIntPoint`、`FJsonSerializer`、`FPlatformTime`、`FQuat`、`FRotator`、`FStringView`、`FSubsystemCollectionBase`、`FTransform`、`FVector`、`FVector2D`、`UEnhancedInputLocalPlayerSubsystem`、`FCompactPoseBoneIndex` | ソース全体 | 説明ページが見つからないか、中身を読み取れなかった。エンジンの土台にある型で、昔からの使い方だけをしている |

## 2. Python（unreal モジュール）

住所は `https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/クラス名` です。

| クラス | 使っている名前 | 判定 |
|---|---|---|
| [AnimSequence](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AnimSequence) | `skeleton` | ok |
| [AssetImportTask](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetImportTask) | `async_`, `automated`, `destination_name`, `destination_path`, `filename`, `imported_object_paths`, `options`, `replace_existing`, `replace_existing_settings`, `save` | ok |
| [AssetToolsHelpers](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetToolsHelpers) | `get_asset_tools` | ok |
| [BlendMode](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/BlendMode) | `BLEND_MASKED`, `BLEND_OPAQUE`, `BLEND_TRANSLUCENT` | ok |
| [Color](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Color) | `a`, `b`, `g`, `r` | ok |
| [ComponentMobility](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/ComponentMobility) | `MOVABLE` | ok |
| [DirectionalLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/DirectionalLight) | `hidden`, `tags` | ok |
| [DirectionalLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/DirectionalLightComponent) | `atmosphere_sun_light`, `cast_cloud_shadows`, `cast_shadows`, `enable_light_shaft_bloom`, `intensity`, `light_color`, `light_source_angle`, `max_distance_fade_range`, `max_draw_distance` | ok |
| [EditorActorSubsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/EditorActorSubsystem) | `destroy_actors`, `get_all_level_actors`, `spawn_actor_from_class` | ok |
| [EditorAssetLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/EditorAssetLibrary) | `delete_asset`, `does_asset_exist`, `does_directory_have_assets`, `list_assets`, `load_asset`, `make_directory`, `rename_asset`, `save_directory`, `save_loaded_asset` | ok |
| [ExponentialHeightFog](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/ExponentialHeightFog) | `hidden`, `tags` | ok |
| [ExponentialHeightFogComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/ExponentialHeightFogComponent) | `enable_volumetric_fog`, `fog_density`, `fog_height_falloff`, `fog_max_opacity`, `volumetric_fog_distance` | ok |
| [InterchangeGenericAnimationPipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericAnimationPipeline) | `import_animations` | ok |
| [InterchangeGenericAssetsPipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericAssetsPipeline) | `animation_pipeline`, `asset_type_sub_folders`, `common_meshes_properties`, `common_skeletal_meshes_and_animations_properties`, `material_pipeline`, `mesh_pipeline`, `scene_name_sub_folder`, `use_source_name_for_asset` | ok |
| [InterchangeGenericCommonMeshesProperties](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericCommonMeshesProperties) | `recompute_normals`, `recompute_tangents`, `use_full_precision_u_vs`, `vertex_color_import_option` | ok |
| [InterchangeGenericCommonSkeletalMeshesAndAnimationsProperties](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericCommonSkeletalMeshesAndAnimationsProperties) | `import_only_animations`, `skeleton` | ok |
| [InterchangeGenericMaterialPipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericMaterialPipeline) | `import_materials`, `texture_pipeline` | ok |
| [InterchangeGenericMeshPipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericMeshPipeline) | `build_nanite`, `collision`, `combine_static_meshes`, `create_physics_asset`, `generate_lightmap_u_vs`, `import_collision`, `import_morph_targets`, `import_skeletal_meshes`, `import_static_meshes`, `lod_group` | ok |
| [InterchangeGenericTexturePipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericTexturePipeline) | `import_textures` | ok |
| [InterchangePipelineBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangePipelineBase) | （型だけ） | ok |
| [InterchangePipelineStackOverride](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangePipelineStackOverride) | `add_pipeline` | ok |
| [InterchangeVertexColorImportOption](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeVertexColorImportOption) | `IVCIO_REPLACE` | ok |
| [LevelEditorSubsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LevelEditorSubsystem) | `load_level`, `new_level`, `save_current_level` | ok |
| [LightUnits](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LightUnits) | `LUMENS` | ok |
| [LinearColor](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LinearColor) | `a`, `add`, `b`, `g`, `r`, `set` | ok |
| [Material](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Material) | `blend_mode`, `opacity_mask_clip_value`, `shading_model`, `translucency_lighting_mode`, `two_sided`, `used_with_instanced_static_meshes`, `used_with_nanite`, `used_with_skeletal_mesh` | ok |
| [MaterialEditingLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialEditingLibrary) | `connect_material_expressions`, `connect_material_property`, `create_material_expression`, `delete_all_material_expressions`, `get_material_expression_input_names`, `recompile_material` | ok |
| [MaterialExpression](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpression) | （型だけ） | ok |
| [MaterialExpressionAdd](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionAdd) | （型だけ） | ok |
| [MaterialExpressionClamp](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionClamp) | （型だけ） | ok |
| [MaterialExpressionComponentMask](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionComponentMask) | `a`, `b`, `g`, `r` | ok |
| [MaterialExpressionConstant](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionConstant) | `r` | ok |
| [MaterialExpressionConstant3Vector](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionConstant3Vector) | `constant` | ok |
| [MaterialExpressionFresnel](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionFresnel) | （型だけ） | ok |
| [MaterialExpressionLinearInterpolate](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionLinearInterpolate) | （型だけ） | ok |
| [MaterialExpressionMultiply](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionMultiply) | （型だけ） | ok |
| [MaterialExpressionOneMinus](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionOneMinus) | （型だけ） | ok |
| [MaterialExpressionPanner](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionPanner) | `speed_x`, `speed_y` | ok |
| [MaterialExpressionScalarParameter](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionScalarParameter) | `default_value`, `group`, `parameter_name` | ok |
| [MaterialExpressionSine](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionSine) | （型だけ） | ok |
| [MaterialExpressionTextureCoordinate](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionTextureCoordinate) | `u_tiling`, `v_tiling` | ok |
| [MaterialExpressionTextureSample](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionTextureSample) | `sampler_source`, `sampler_type`, `texture` | ok |
| [MaterialExpressionTime](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionTime) | （型だけ） | ok |
| [MaterialExpressionVectorParameter](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionVectorParameter) | `default_value`, `group`, `parameter_name` | ok |
| [MaterialExpressionVertexColor](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionVertexColor) | （型だけ） | ok |
| [MaterialExpressionWorldPosition](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionWorldPosition) | （型だけ） | ok |
| [MaterialFactoryNew](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialFactoryNew) | （型だけ） | ok |
| [MaterialProperty](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialProperty) | （型だけ） | ok |
| [MaterialSamplerType](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialSamplerType) | （型だけ） | ok |
| [MaterialShadingModel](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialShadingModel) | `MSM_DEFAULT_LIT`, `MSM_TWO_SIDED_FOLIAGE`, `MSM_UNLIT` | ok |
| [Name](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Name) | `cast` | ok |
| [Paths](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Paths) | `convert_relative_path_to_full`, `project_dir`, `split` | ok |
| [PlayerStart](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PlayerStart) | `hidden`, `tags` | ok |
| [PointLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PointLight) | `hidden`, `point_light_component`, `tags` | ok |
| [PostProcessVolume](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PostProcessVolume) | `hidden`, `settings`, `tags`, `unbound` | ok |
| [Rotator](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Rotator) | `lerp`, `pitch`, `roll`, `scale`, `yaw` | ok |
| [SamplerSourceMode](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SamplerSourceMode) | `SSM_WRAP_WORLD_GROUP_SETTINGS` | ok |
| [SkeletalMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkeletalMesh) | `skeleton` | ok |
| [SkyAtmosphere](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkyAtmosphere) | `hidden`, `tags` | ok |
| [SkyLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkyLight) | `hidden`, `tags` | ok |
| [SkyLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkyLightComponent) | `cast_shadows`, `intensity`, `light_color`, `lower_hemisphere_is_black`, `real_time_capture` | ok |
| [SoundAttenuation](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SoundAttenuation) | `attenuation` | ok |
| [SoundAttenuationFactory](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SoundAttenuationFactory) | （型だけ） | ok |
| [SoundWave](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SoundWave) | `attenuation_settings`, `looping`, `pitch` | ok |
| [StaticMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/StaticMesh) | `lod_group`, `set_material`, `static_materials` | ok |
| [StaticMeshActor](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/StaticMeshActor) | `hidden`, `set_mobility`, `static_mesh_component`, `tags` | ok |
| [Texture](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Texture) | `compression_settings`, `flip_green_channel`, `lod_group`, `mip_gen_settings`, `srgb` | ok |
| [TextureCompressionSettings](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TextureCompressionSettings) | `TC_DEFAULT`, `TC_EDITOR_ICON`, `TC_MASKS`, `TC_NORMALMAP` | ok |
| [TextureGroup](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TextureGroup) | `TEXTUREGROUP_UI` | ok |
| [TextureMipGenSettings](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TextureMipGenSettings) | `TMGS_NO_MIPMAPS` | ok |
| [Transform](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Transform) | `lerp`, `rotation` | ok |
| [TranslucencyLightingMode](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TranslucencyLightingMode) | `TLM_SURFACE_PER_PIXEL_LIGHTING` | ok |
| [Vector](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Vector) | `add`, `assign`, `normal`, `set`, `x`, `y`, `z` | ok |
| [Vector4](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Vector4) | `add`, `assign`, `set`, `vector`, `w`, `x`, `y`, `z` | ok |
| [VolumetricCloud](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/VolumetricCloud) | `hidden`, `tags` | ok |

## 3. 設定ファイル（.ini）とコマンド

`r.Nanite` などの設定名、`UnrealEditor-Cmd -run=pythonscript`、`RunUAT BuildCookRun` の引数は、C++ のように型で検査する方法が無く、実機で試すまで確かめられません。

## 4. 見た目に関わる、確かめられていない前提

| 前提 | 外れたときに起きること | 直す所 |
|---|---|---|
| glTF（Y が上）は取り込みで (x, z, y)×100 に変わる | 建物の向きや位置がずれる。村づくりの最初に見本の箱で自動的に確かめ、違えば報告に出る | basou_geo.py の `ue_pos` |
| 頂点の色は sRGB として渡ってくる | 建物や車の色が濃すぎる・薄すぎる | 素材の数値 `VtxGamma`（1 か 0） |
| glTF の法線の絵は緑の向きが逆 | 凹凸が裏返って見える | basou_build.py の `flip_green_channel` |
| 骨の回転は、基準の姿勢（回転ゼロ）どうしでそのまま使い回せる | 手足が変な向きになる | BasouAnimInstance.cpp |
| 1つの GLB に入った53個の動きが、それぞれ AnimSequence になる | 人が立ったまま滑る。報告に「取り込めていない動き」と出る | basou_build.py の `import_chars` |
