# API 照合の記録（UE 5.9 公式ドキュメント）

> **Unreal Engine 5.9 の実機では未検証です。** ここにあるのは「公式の説明ページに同じ名前が載っているか」を確かめた記録で、組み立てや動作の保証ではありません。

- 照合の仕方: 説明ページを機械で読み、このプロジェクトのソースに出てくる名前と突き合わせました。C++ は、ページから読み取った宣言で作った仮のヘッダー（`tests/stubs`）を使い、clang で引数の数と型まで検査しています。
- 「使っている名前」は、ソースに出てくる名前のうち、そのクラスのページに載っているものです。名前が同じなら別クラスのものも含みうるので、少し多めに出ます。
- C++ のページも Python のページも 5.9 版です（Python のページは 2026-12-22 には見出しが 5.8 のままでしたが、2026-12-27 に見出しが 5.9 になっているのを確かめ、使っている名前を全部取り直しました）。
- 表にない `FString` `FVector` `FMath` `TArray` などの基本の型は、細かく照合していません。

## 1. C++

ページの住所は `https://dev.epicgames.com/documentation/en-us/unreal-engine/` に下の「ページ」を続けたものです。

| 型 | ヘッダー | 使っている名前 | 判定 |
|---|---|---|---|
| [AActor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AActor) | `GameFramework/Actor.h` | `AddActorLocalRotation`, `AddActorWorldOffset`, `AttachToActor`, `AttachToComponent`, `BeginPlay`, `Destroy`, `DetachFromActor`, `EndPlay`, `FellOutOfWorld`, `GetActorForwardVector`, `GetActorLocation`, `GetActorRightVector`, `GetActorRotation`, `GetActorTransform`, `GetActorUpVector`, `GetGameInstance`, `GetLevel`, `GetVelocity`, `GetWorld`, `HasActorBegunPlay`, `InputComponent`, `IsActorBeingDestroyed`, `IsHidden`, `Layers`, `Modify`, `Owner`, `PrimaryActorTick`, `ReceiveHit`, `Reset`, `SetActorEnableCollision`, `SetActorHiddenInGame`, `SetActorLocation`, `SetActorLocationAndRotation`, `SetActorRelativeLocation`, `SetActorRelativeRotation`, `SetActorRotation`, `SetActorScale3D`, `SetActorTickEnabled`, `SetActorTickInterval`, `SetLifeSpan`, `Tags`, `Tick` | ok |
| [ACameraActor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ACameraActor) | `Camera/CameraActor.h` | `BeginPlay`, `CameraComponent`, `GetCameraComponent`, `SceneComponent` | ok |
| [ACharacter](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ACharacter) | `GameFramework/Character.h` | `BeginPlay`, `CapsuleComponent`, `Crouch`, `GetCapsuleComponent`, `GetCharacterMovement`, `GetMesh`, `IsCrouched`, `Jump`, `LaunchCharacter`, `Mesh`, `UnCrouch`, `View` | ok |
| [AController](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AController) | `GameFramework/Controller.h` | `Character`, `GetControlRotation`, `GetNavAgentPropertiesRef`, `GetPawn`, `Pawn`, `Reset`, `SetControlRotation` | ok |
| [ADirectionalLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ADirectionalLight) | `Engine/DirectionalLight.h` | `DirectionalLightComponent`, `GetComponent` | ok |
| [AExponentialHeightFog](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AExponentialHeightFog) | `Engine/ExponentialHeightFog.h` | `GetComponent`, `bEnabled` | ok |
| [AGameModeBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AGameModeBase) | `GameFramework/GameModeBase.h` | `DefaultPawnClass`, `HUDClass`, `PlayerControllerClass`, `Reset`, `RestartPlayer`, `RestartPlayerAtTransform` | ok |
| [AHUD](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AHUD) | `GameFramework/HUD.h` | `DrawHUD`, `GetOwningPlayerController`, `Project` | ok |
| [ALight](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ALight) | `Engine/Light.h` | `GetLightComponent`, `SetLightColor`, `SetMobility`, `bEnabled` | ok |
| [APawn](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APawn) | `GameFramework/Pawn.h` | `AddMovementInput`, `AutoPossessAI`, `BeginPlay`, `EndPlay`, `GetControlRotation`, `GetController`, `GetNavAgentPropertiesRef`, `GetVelocity`, `IsPlayerControlled`, `Reset`, `bUseControllerRotationYaw` | ok |
| [APlayerCameraManager](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APlayerCameraManager) | `Camera/PlayerCameraManager.h` | `EndPlay`, `GetCameraLocation`, `GetOwningPlayerController` | ok |
| [APlayerController](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/APlayerController) | `GameFramework/PlayerController.h` | `BeginPlay`, `Camera`, `EndPlay`, `FellOutOfWorld`, `GetHUD`, `GetLocalPlayer`, `Pause`, `PlayerCameraManager`, `PlayerTick`, `Reset`, `SetInputMode`, `SetViewTargetWithBlend`, `SetupInputComponent`, `bShowMouseCursor` | ok |
| [ASkyAtmosphere](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ASkyAtmosphere) | `Components/SkyAtmosphereComponent.h` | `GetComponent`, `SkyAtmosphereComponent` | ok |
| [ASkyLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ASkyLight) | `Engine/SkyLight.h` | `GetLightComponent`, `bEnabled` | ok |
| [AStaticMeshActor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/AStaticMeshActor) | `Engine/StaticMeshActor.h` | `GetStaticMeshComponent`, `SetMobility`, `StaticMeshComponent` | ok |
| [EAutoPossessAI](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EAutoPossessAI) | `Engine/EngineTypes.h` | `Disabled` | ok |
| [ECollisionEnabled](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ECollisionEnabled__Type) | `Engine/EngineTypes.h` | （型だけ） | ok |
| [ECollisionTraceFlag](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/PhysicsCore/ECollisionTraceFlag) | `BodySetupEnums.h` | `CTF_UseComplexAsSimple`, `CTF_UseSimpleAsComplex` | ok |
| [EComponentMobility](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EComponentMobility__Type) | `Engine/EngineTypes.h` | （型だけ） | ok |
| [EEndPlayReason](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EEndPlayReason__Type) | `Engine/EngineTypes.h` | （型だけ） | ok |
| [EFontHinting](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/EFontHinting) | `Fonts/CompositeFont.h` | `Default`, `None` | ok |
| [EFontLoadingPolicy](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/EFontLoadingPolicy) | `Fonts/CompositeFont.h` | `LazyLoad`, `Stream` | ok |
| [EInputActionValueType](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/EInputActionValueType) | `InputActionValue.h` | `UMETA` | ok |
| [EJson](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/EJson) | `Serialization/JsonTypes.h` | `Array`, `Boolean`, `None`, `Null`, `Number`, `Object`, `String` | ok |
| [EKeys](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/InputCore/EKeys) | `InputCoreTypes.h` | `A`, `Add`, `B`, `BackSpace`, `C`, `D`, `Down`, `E`, `Eight`, `End`, `Enter`, `Escape`, `F`, `Five`, `Four`, `G`, `Gamepad_DPad_Down`, `Gamepad_DPad_Left`, `Gamepad_DPad_Right`, `Gamepad_DPad_Up`, `Gamepad_FaceButton_Bottom`, `Gamepad_FaceButton_Left`, `Gamepad_FaceButton_Right`, `Gamepad_FaceButton_Top`, `Gamepad_Left2D`, `Gamepad_LeftShoulder`, `Gamepad_LeftThumbstick`, `Gamepad_LeftTrigger`, `Gamepad_Right2D`, `Gamepad_RightShoulder`, `Gamepad_RightThumbstick`, `Gamepad_RightTrigger`, `Gamepad_Special_Left`, `Gamepad_Special_Right`, `Gravity`, `H`, `Home`, `I`, `Initialize`, `Insert`, `J`, `K`, `L`, `Left`, `LeftControl`, `LeftMouseButton`, `LeftShift`, `M`, `Mouse2D`, `MouseScrollDown`, `MouseScrollUp`, `N`, `O`, `One`, `P`, `Pause`, `Q`, `R`, `Right`, `RightMouseButton`, `RightShift`, `RotationRate`, `S`, `Seven`, `Six`, `SpaceBar`, `T`, `Tab`, `Three`, `Tilt`, `Two`, `U`, `Up`, `V`, `W`, `X`, `Y`, `Z` | ok |
| [EPixelFormat](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/EPixelFormat) | `PixelFormat.h` | `PF_B8G8R8A8` | ok |
| [EQuitPreference](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EQuitPreference__Type) | `Kismet/KismetSystemLibrary.h` | （型だけ） | ok |
| [ESearchCase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/ESearchCase__Type) | `Misc/CString.h` | （型だけ） | ok |
| [ETeleportType](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ETeleportType) | `Engine/EngineTypes.h` | （型だけ） | ok |
| [ETriggerEvent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/ETriggerEvent) | `InputTriggers.h` | `Completed`, `None`, `Started`, `Triggered` | ok |
| [EVisibilityBasedAnimTickOption](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/EVisibilityBasedAnimTickOption) | `Components/SkinnedMeshComponent.h` | `OnlyTickPoseWhenRendered` | ok |
| [FActorSpawnParameters](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FActorSpawnParameters) | `Engine/World.h` | `Owner`, `SpawnCollisionHandlingOverride` | ok |
| [FAnimExtractContext](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAnimExtractContext) | `Animation/AnimationAsset.h` | （型だけ） | ok |
| [FAnimInstanceProxy](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAnimInstanceProxy) | `Animation/AnimInstanceProxy.h` | `Evaluate`, `Evaluate_WithRoot`, `GetActorTransform`, `GetComponentTransform`, `GetDeltaSeconds`, `GetSkeleton`, `Initialize`, `SkeletalMeshComponent`, `Skeleton`, `Update` | ok |
| [FAnimNode_Base](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAnimNode_Base) | `Animation/AnimNodeBase.h` | （型だけ） | ok |
| [FAnimationPoseData](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAnimationPoseData) | `Animation/AnimationPoseData.h` | （型だけ） | ok |
| [FAttachmentTransformRules](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FAttachmentTransformRules) | `Engine/EngineTypes.h` | `KeepWorldTransform`, `SnapToTargetNotIncludingScale` | ok |
| [FBodyInstance](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FBodyInstance) | `PhysicsEngine/BodyInstance.h` | `AddForce`, `AddImpulse`, `AddTorqueInRadians`, `GetBodySetup`, `GetWorld`, `SetCollisionEnabled`, `SetCollisionProfileName` | ok |
| [FBodyInstanceCore](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/PhysicsCore/FBodyInstanceCore) | `BodyInstanceCore.h` | `BodySetup` | ok |
| [FBoneContainer](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FBoneContainer) | `BoneContainer.h` | `Asset`, `Contains`, `GetNumBones`, `GetParentBoneIndex`, `GetReferenceSkeleton`, `GetSkeletalMeshAsset`, `IsValid`, `MakeMeshPoseIndex`, `Reset` | ok |
| [FCanvasItem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasItem) | `CanvasItem.h` | `BlendMode`, `SetColor` | ok |
| [FCanvasTextItem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasTextItem) | `CanvasItem.h` | `Text` | ok |
| [FCanvasTextItemBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasTextItemBase) | `CanvasItem.h` | `Depth`, `Scale`, `SetColor` | ok |
| [FCanvasTileItem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasTileItem) | `CanvasItem.h` | `Rotation`, `Size`, `Z` | ok |
| [FCanvasTriangleItem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasTriangleItem) | `CanvasItem.h` | `SetColor` | ok |
| [FCanvasUVTri](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCanvasUVTri) | `Engine/EngineTypes.h` | `V0_Color`, `V0_Pos`, `V0_UV`, `V1_Color`, `V1_Pos`, `V1_UV`, `V2_Color`, `V2_Pos`, `V2_UV` | ok |
| [FCollisionObjectQueryParams](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCollisionObjectQueryParams) | `CollisionQueryParams.h` | `AddObjectTypesToQuery`, `IsValid` | ok |
| [FCollisionQueryParams](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCollisionQueryParams) | `CollisionQueryParams.h` | `AddIgnoredActor`, `ToString` | ok |
| [FColor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FColor) | `Math/Color.h` | `A`, `B`, `Black`, `FromHex`, `G`, `R`, `ToString`, `White`, `WithAlpha` | ok |
| [FCompactPose](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FCompactPose) | `BonePose.h` | `NormalizeRotations` | ok |
| [FCompositeFont](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FCompositeFont) | `Fonts/CompositeFont.h` | （型だけ） | ok |
| [FCoreStyle](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FCoreStyle) | `Styling/CoreStyle.h` | `Create`, `Get`, `GetDefaultFontStyle`, `Instance`, `IsInitialized` | ok |
| [FDateTime](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FDateTime) | `Misc/DateTime.h` | `GetDay`, `GetHour`, `GetTicks`, `Now`, `Parse`, `ToString` | ok |
| [FDefaultGameModuleImpl](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FDefaultGameModuleImpl) | `Modules/ModuleManager.h` | （型だけ） | ok |
| [FDeltaTimeRecord](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FDeltaTimeRecord) | `Animation/AnimationAsset.h` | （型だけ） | ok |
| [FDetachmentTransformRules](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FDetachmentTransformRules) | `Engine/EngineTypes.h` | `KeepWorldTransform` | ok |
| [FEnhancedActionKeyMapping](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/FEnhancedActionKeyMapping) | `EnhancedActionKeyMapping.h` | `Key`, `Modifiers` | ok |
| [FFileHelper](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FFileHelper) | `Misc/FileHelper.h` | `LoadFileToArray`, `LoadFileToString` | ok |
| [FFontOutlineSettings](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FFontOutlineSettings) | `Fonts/SlateFontInfo.h` | （型だけ） | ok |
| [FHitResult](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FHitResult) | `Engine/HitResult.h` | `BoneName`, `Distance`, `GetActor`, `GetComponent`, `ImpactNormal`, `ImpactPoint`, `Init`, `Item`, `Reset`, `Time`, `ToString` | ok |
| [FInputActionInstance](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/FInputActionInstance) | `InputAction.h` | `GetSourceAction` | ok |
| [FInputActionValue](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/FInputActionValue) | `InputActionValue.h` | `Axis2D`, `Get`, `Reset`, `ToString` | ok |
| [FInputModeGameOnly](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FInputModeGameOnly) | `GameFramework/PlayerController.h` | （型だけ） | ok |
| [FJsonObject](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/FJsonObject) | `Dom/JsonObject.h` | `RemoveIf`, `TryGetField` | ok |
| [FJsonValue](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/FJsonValue) | `Dom/JsonValue.h` | `AsArray`, `AsBool`, `AsObject`, `GetType`, `IsNull`, `TryGetBool`, `TryGetNumber`, `TryGetString` | ok |
| [FJsonValueObject](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/FJsonValueObject) | `Dom/JsonValue.h` | `GetType` | ok |
| [FKAggregateGeom](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FKAggregateGeom) | `PhysicsEngine/AggregateGeom.h` | `BoxElems` | ok |
| [FKBoxElem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FKBoxElem) | `PhysicsEngine/BoxElem.h` | `Center`, `Rotation`, `X`, `Y`, `Z` | ok |
| [FKShapeElem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FKShapeElem) | `PhysicsEngine/ShapeElem.h` | `GetName`, `SetCollisionEnabled` | ok |
| [FKey](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/InputCore/FKey) | `InputCoreTypes.h` | `IsValid`, `ToString` | ok |
| [FLinearColor](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FLinearColor) | `Math/Color.h` | `A`, `B`, `Black`, `Dist`, `G`, `MakeFromHSV8`, `R`, `ToString`, `White` | ok |
| [FMath](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FMath) | `Math/UnrealMathUtility.h` | `Clamp`, `ClosestPointOnSegment`, `Cube`, `DegreesToRadians`, `FInterpConstantTo`, `FInterpTo`, `FRandRange`, `Floor`, `GetMappedRangeValueClamped`, `IsNearlyEqual`, `IsNearlyZero`, `Lerp`, `RInterpConstantTo`, `RadiansToDegrees`, `RandRange`, `SmoothStep`, `Square`, `VInterpTo`, `VRandCone` | ok |
| [FName](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FName) | `UObject/NameTypes.h` | `IsNone`, `IsValid`, `Number`, `ToString` | ok |
| [FPaths](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FPaths) | `Misc/Paths.h` | `ConvertRelativePathToFull`, `FileExists`, `ProjectContentDir`, `Split` | ok |
| [FPoseContext](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FPoseContext) | `Animation/AnimNodeBase.h` | `Curve`, `Pose`, `ResetToRefPose` | ok |
| [FRandomStream](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FRandomStream) | `Math/RandomStream.h` | `FRand`, `FRandRange`, `GetUnitVector`, `Initialize`, `RandRange`, `Reset`, `Seed`, `ToString`, `VRandCone` | ok |
| [FReferenceSkeleton](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FReferenceSkeleton) | `ReferenceSkeleton.h` | `GetBoneName`, `IsValidIndex` | ok |
| [FRootMotionMovementParams](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FRootMotionMovementParams) | `Animation/AnimationAsset.h` | `Clear` | ok |
| [FSlateApplication](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Slate/FSlateApplication) | `Framework/Application/SlateApplication.h` | `Create`, `Get`, `IsInitialized`, `Scale`, `Tick` | ok |
| [FSlateApplicationBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FSlateApplicationBase) | `Application/SlateApplicationBase.h` | `Get`, `GetRenderer`, `IsInitialized` | ok |
| [FSlateFontInfo](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FSlateFontInfo) | `Fonts/SlateFontInfo.h` | `CompositeFont`, `OutlineSettings`, `Size` | ok |
| [FSlateFontMeasure](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FSlateFontMeasure) | `Fonts/FontMeasure.h` | `Create`, `Measure` | ok |
| [FSlateRenderer](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FSlateRenderer) | `Rendering/SlateRenderer.h` | `Destroy`, `GetFontMeasureService`, `Initialize` | ok |
| [FStandaloneCompositeFont](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/SlateCore/FStandaloneCompositeFont) | `Fonts/CompositeFont.h` | （型だけ） | ok |
| [FString](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FString) | `Containers/UnrealString.h.inl` | `Append`, `AppendChar`, `ConstructFromPtrSize`, `Contains`, `EndsWith`, `Find`, `FindChar`, `FromInt`, `InsertAt`, `IsEmpty`, `IsValidIndex`, `Left`, `Len`, `Mid`, `Printf`, `RemoveAt`, `Replace`, `Reset`, `Right`, `Split`, `StartsWith`, `begin`, `end` | ok |
| [FText](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/FText) | `Internationalization/Text.h` | `Flags`, `FromString`, `IsEmpty`, `ToString` | ok |
| [FTimerManager](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/FTimerManager) | `TimerManager.h` | `Tick` | ok |
| [IEnhancedInputSubsystemInterface](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/IEnhancedInputSubsystemInterface) | `EnhancedInputSubsystemInterface.h` | `AddMappingContext`, `SetInputMode` | ok |
| [IFileManager](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/IFileManager) | `HAL/FileManager.h` | `Copy`, `FileExists`, `FindFiles`, `Get` | ok |
| [TActorIterator](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/TActorIterator) | `EngineUtils.h` | `Super` | ok |
| [TArrayView](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Core/TArrayView) | `Containers/ArrayView.h` | （先頭の番地と個数で作る形） | ok |
| [TJsonReader](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/TJsonReader) | `Serialization/JsonReader.h` | `Create` | ok |
| [TJsonReaderFactory](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Json/TJsonReaderFactory) | `Serialization/JsonReader.h` | `Create` | ok |
| [UActorComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UActorComponent) | `Components/ActorComponent.h` | `BeginPlay`, `EndPlay`, `GetWorld`, `MarkRenderStateDirty`, `Modify`, `RegisterComponent`, `bAutoActivate` | ok |
| [UAnimInstance](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UAnimInstance) | `Animation/AnimInstance.h` | `CreateAnimInstanceProxy`, `CurrentSkeleton`, `DestroyAnimInstanceProxy`, `GetDeltaSeconds`, `GetProxyOnGameThread`, `GetSubsystem`, `GetWorld`, `IsInitialized`, `NativeUpdateAnimation` | ok |
| [UAnimSequence](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UAnimSequence) | `Animation/AnimSequence.h` | `GetAnimationPose` | ok |
| [UAnimSequenceBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UAnimSequenceBase) | `Animation/AnimSequenceBase.h` | `GetAnimationPose`, `GetController`, `GetPlayLength`, `bLoop` | ok |
| [UAnimationAsset](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UAnimationAsset) | `Animation/AnimationAsset.h` | `GetPlayLength`, `GetSkeleton`, `Skeleton` | ok |
| [UAudioComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UAudioComponent) | `Components/AudioComponent.h` | `EndPlay`, `FadeOut`, `GetSound`, `IsPlaying`, `Play`, `Priority`, `SetPitchMultiplier`, `SetSound`, `SetVolumeMultiplier`, `Sound`, `Stop` | ok |
| [UBlueprintFunctionLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UBlueprintFunctionLibrary) | `Kismet/BlueprintFunctionLibrary.h` | （型だけ） | ok |
| [UBodySetup](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UBodySetup) | `PhysicsEngine/BodySetup.h` | `AggGeom`, `CreatePhysicsMeshes`, `InvalidatePhysicsData`, `RemoveSimpleCollision` | ok |
| [UBodySetupCore](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/PhysicsCore/UBodySetupCore) | `BodySetupCore.h` | `BoneName`, `CollisionTraceFlag` | ok |
| [UBoxComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UBoxComponent) | `Components/BoxComponent.h` | `SetBoxExtent` | ok |
| [UCameraComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCameraComponent) | `Camera/CameraComponent.h` | `FieldOfView`, `SetConstraintAspectRatio`, `SetFieldOfView`, `bUsePawnControlRotation` | ok |
| [UCanvas](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCanvas) | `Engine/Canvas.h` | `Canvas`, `ClipX`, `ClipY`, `DrawItem`, `GetCenter`, `Init`, `Project`, `Reset`, `Update` | ok |
| [UCapsuleComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCapsuleComponent) | `Components/CapsuleComponent.h` | `GetScaledCapsuleHalfHeight`, `GetUnscaledCapsuleHalfHeight`, `InitCapsuleSize`, `SetCapsuleSize` | ok |
| [UCharacterMovementComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UCharacterMovementComponent) | `GameFramework/CharacterMovementComponent.h` | `AddForce`, `AddImpulse`, `AirControl`, `BeginPlay`, `BrakingDecelerationFlying`, `BrakingDecelerationWalking`, `Crouch`, `DisableMovement`, `IsFalling`, `IsFlying`, `IsMovingOnGround`, `IsSwimming`, `JumpZVelocity`, `Launch`, `Mass`, `MaxAcceleration`, `MaxFlySpeed`, `MaxStepHeight`, `MaxWalkSpeed`, `MaxWalkSpeedCrouched`, `RotationRate`, `SetMovementMode`, `SetWalkableFloorAngle`, `UnCrouch`, `View`, `bOrientRotationToMovement`, `bRunPhysicsWithNoController`, `bUseControllerDesiredRotation` | ok |
| [UDamageType](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UDamageType) | `GameFramework/DamageType.h` | （型だけ） | ok |
| [UDirectionalLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UDirectionalLightComponent) | `Components/DirectionalLightComponent.h` | `SetAtmosphereSunLight` | ok |
| [UEngine](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UEngine) | `Engine/Engine.h` | `Init`, `IsInitialized`, `Start`, `Tick` | ok |
| [UEnhancedInputComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UEnhancedInputComponent) | `EnhancedInputComponent.h` | `BindAction` | ok |
| [UExponentialHeightFogComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UExponentialHeightFogComponent) | `Components/ExponentialHeightFogComponent.h` | `SetFogDensity` | ok |
| [UFont](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UFont) | `Engine/Font.h` | `Characters`, `CompositeFont` | ok |
| [UGameInstance](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameInstance) | `Engine/GameInstance.h` | `GetSubsystem`, `GetWorld`, `Init` | ok |
| [UGameInstanceSubsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameInstanceSubsystem) | `Subsystems/GameInstanceSubsystem.h` | `GetGameInstance` | ok |
| [UGameplayStatics](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UGameplayStatics) | `Kismet/GameplayStatics.h` | `DoesSaveGameExist`, `FinishSpawningActor`, `GetCurrentLevelName`, `GetGameInstance`, `GetPlayerCameraManager`, `GetPlayerController`, `GetPlayerPawn`, `GetTimeSeconds`, `LoadGameFromSlot`, `OpenLevel`, `PlaySound2D`, `PlaySoundAtLocation`, `SaveGameToSlot`, `SetGamePaused` | ok |
| [UInputAction](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UInputAction) | `InputAction.h` | `Modifiers`, `ValueType`, `bTriggerWhenPaused` | ok |
| [UInputComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UInputComponent) | `Components/InputComponent.h` | `BindAction`, `Priority` | ok |
| [UInputMappingContext](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UInputMappingContext) | `InputMappingContext.h` | `MapKey` | ok |
| [UInputModifierNegate](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UInputModifierNegate) | `InputModifiers.h` | `bY` | ok |
| [UInputModifierSwizzleAxis](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Plugins/EnhancedInput/UInputModifierSwizzleAxis) | `InputModifiers.h` | （型だけ） | ok |
| [UInstancedStaticMeshComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UInstancedStaticMeshComponent) | `Components/InstancedStaticMeshComponent.h` | `AddInstances`, `ClearInstances`, `GetInstanceCount`, `GetInstanceTransform`, `RemoveInstance`, `SetCullDistances`, `SetRemoveSwap`, `UpdateInstanceTransform` | ok |
| [UKismetMaterialLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UKismetMaterialLibrary) | `Kismet/KismetMaterialLibrary.h` | `SetScalarParameterValue`, `SetVectorParameterValue` | ok |
| [UKismetSystemLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UKismetSystemLibrary) | `Kismet/KismetSystemLibrary.h` | `DrawDebugLine`, `IsValid`, `QuitGame` | ok |
| [ULightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ULightComponent) | `Components/LightComponent.h` | `GetBoundingBox`, `GetMaterial`, `GetNumMaterials`, `SetIntensity`, `SetLightColor`, `SetMaterial` | ok |
| [ULocalLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ULocalLightComponent) | `Components/LocalLightComponent.h` | `GetBoundingBox`, `SetAttenuationRadius` | ok |
| [ULocalPlayer](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/ULocalPlayer) | `Engine/LocalPlayer.h` | `GetGameInstance`, `GetSubsystem`, `GetWorld`, `Origin`, `Size` | ok |
| [UMaterialInstanceDynamic](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UMaterialInstanceDynamic) | `Materials/MaterialInstanceDynamic.h` | `Create`, `SetScalarParameterValue`, `SetVectorParameterValue` | ok |
| [UMaterialInterface](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UMaterialInterface) | `Materials/MaterialInterface.h` | `GetMaterial` | ok |
| [UMaterialParameterCollection](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UMaterialParameterCollection) | `Materials/MaterialParameterCollection.h` | `Base`, `GetScalarParameterIndexByName`, `GetVectorParameterIndexByName` | ok |
| [UMeshComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UMeshComponent) | `Components/MeshComponent.h` | `BeginPlay`, `EndPlay`, `GetMaterial`, `GetNumMaterials`, `SetMaterial` | ok |
| [UMovementComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UMovementComponent) | `GameFramework/MovementComponent.h` | `StopMovementImmediately`, `Velocity` | ok |
| [UNavMovementComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UNavMovementComponent) | `GameFramework/NavMovementComponent.h` | `GetActorLocation`, `GetActorTransform`, `GetLocation`, `GetNavAgentPropertiesRef`, `IsFalling`, `IsFlying`, `IsMovingOnGround`, `IsSwimming`, `StopMovementImmediately` | ok |
| [UObject](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/CoreUObject/UObject) | `UObject/Object.h` | `CreateDefaultSubobject`, `Modify` | ok |
| [UPawnMovementComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UPawnMovementComponent) | `GameFramework/PawnMovementComponent.h` | `GetController` | ok |
| [UPlayer](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UPlayer) | `Engine/Player.h` | `GetPlayerController`, `PlayerController` | ok |
| [UPointLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UPointLightComponent) | `Components/PointLightComponent.h` | （型だけ） | ok |
| [UPrimitiveComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UPrimitiveComponent) | `Components/PrimitiveComponent.h` | `AddForce`, `AddForceAtLocation`, `AddImpulse`, `AddTorqueInRadians`, `BeginPlay`, `CreateAndSetMaterialInstanceDynamic`, `GetBodySetup`, `GetCenterOfMass`, `GetMaterial`, `GetNumMaterials`, `GetPhysicsAngularVelocityInRadians`, `GetPhysicsLinearVelocity`, `GetPhysicsLinearVelocityAtPoint`, `OnComponentHit`, `SetAllPhysicsLinearVelocity`, `SetAngularDamping`, `SetCastShadow`, `SetCenterOfMass`, `SetCollisionEnabled`, `SetCollisionProfileName`, `SetCollisionResponseToChannel`, `SetLinearDamping`, `SetMassOverrideInKg`, `SetMaterial`, `SetNotifyRigidBodyCollision`, `SetPhysicsAngularVelocityInDegrees`, `SetPhysicsAngularVelocityInRadians`, `SetPhysicsLinearVelocity`, `SetSimulatePhysics` | ok |
| [USaveGame](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USaveGame) | `GameFramework/SaveGame.h` | （型だけ） | ok |
| [USceneComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USceneComponent) | `Components/SceneComponent.h` | `AttachToComponent`, `Bounds`, `EndPlay`, `GetBounds`, `GetComponentLocation`, `GetComponentTransform`, `GetRelativeLocation`, `GetSocketLocation`, `Mobility`, `SetMobility`, `SetRelativeLocation`, `SetRelativeLocationAndRotation`, `SetRelativeRotation`, `SetRelativeScale3D`, `SetVisibility`, `SetWorldLocation`, `SetWorldRotation`, `SetupAttachment` | ok |
| [UShapeComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UShapeComponent) | `Components/ShapeComponent.h` | `GetBodySetup` | ok |
| [USkeletalMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USkeletalMesh) | `Engine/SkeletalMesh.h` | `BodySetup`, `Build`, `Clear`, `CreateBodySetup`, `GetBodySetup`, `GetBounds`, `GetPhysicsAsset`, `GetSkeleton`, `Materials`, `Skeleton` | ok |
| [USkeletalMeshComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USkeletalMeshComponent) | `Components/SkeletalMeshComponent.h` | `AddForceToAllBodiesBelow`, `BeginPlay`, `Bodies`, `BodySetup`, `CreateBodySetup`, `GetAnimInstance`, `GetBodySetup`, `GetSkeletalMeshAsset`, `IsPlaying`, `Play`, `SetAllPhysicsLinearVelocity`, `SetAnimInstanceClass`, `SetNotifyRigidBodyCollision`, `SetSimulatePhysics`, `SetSkeletalMesh`, `Stop` | ok |
| [USkinnedAsset](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USkinnedAsset) | `Engine/SkinnedAsset.h` | `GetBounds`, `GetNumMaterials`, `GetPhysicsAsset`, `GetSkeleton` | ok |
| [USkinnedMeshComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USkinnedMeshComponent) | `Components/SkinnedMeshComponent.h` | `BeginPlay`, `GetBoneIndex`, `GetBoneName`, `GetMaterial`, `GetNumBones`, `GetNumMaterials`, `GetPhysicsAsset`, `SetSkeletalMesh`, `SkeletalMesh`, `VisibilityBasedAnimTickOption` | ok |
| [USkyLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USkyLightComponent) | `Components/SkyLightComponent.h` | `SetIntensity`, `SetLightColor`, `SetRealTimeCapture` | ok |
| [USoundBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USoundBase) | `Sound/SoundBase.h` | `Parse`, `Priority` | ok |
| [USphereComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USphereComponent) | `Components/SphereComponent.h` | （型だけ） | ok |
| [USpotLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USpotLightComponent) | `Components/SpotLightComponent.h` | `SetOuterConeAngle` | ok |
| [USpringArmComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/USpringArmComponent) | `GameFramework/SpringArmComponent.h` | `CameraLagSpeed`, `ProbeSize`, `SocketName`, `SocketOffset`, `TargetArmLength`, `TargetOffset`, `bEnableCameraLag`, `bUsePawnControlRotation` | ok |
| [UStaticMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UStaticMesh) | `Engine/StaticMesh.h` | `BodySetup`, `Build`, `CreateBodySetup`, `GetBodySetup`, `GetBoundingBox`, `GetBounds`, `GetMaterial`, `SetMaterial` | ok |
| [UStaticMeshComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UStaticMeshComponent) | `Components/StaticMeshComponent.h` | `BeginPlay`, `GetBodySetup`, `GetMaterial`, `GetNumMaterials`, `GetStaticMesh`, `SetCollisionProfileName`, `SetStaticMesh`, `StaticMesh` | ok |
| [UTexture](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UTexture) | `Engine/Texture.h` | `GetResource`, `Modify`, `SRGB`, `UpdateResource` | ok |
| [UTexture2D](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UTexture2D) | `Engine/Texture2D.h` | `CreateTransient`, `GetSizeX`, `GetSizeY` | ok |
| [UWorld](https://dev.epicgames.com/documentation/en-us/unreal-engine/API/Runtime/Engine/UWorld) | `Engine/World.h` | `BeginPlay`, `EndPlay`, `GetAuthGameMode`, `GetDeltaSeconds`, `GetGameInstance`, `GetLevel`, `GetSubsystem`, `GetTimeSeconds`, `GetWorld`, `IsInitialized`, `Layers`, `LineTraceSingleByChannel`, `LineTraceSingleByObjectType`, `OverlapBlockingTestByChannel`, `SpawnActor`, `SpawnActorDeferred`, `SweepMultiByObjectType`, `SweepSingleByChannel`, `SweepSingleByObjectType`, `Tick`, `void` | ok |

### ページで確かめられなかったもの

- 2026-12-27 追加分（水・泳ぎ・音・地図）: 新しく使った型を公式ページから取り直し、表に足しました。次の3つはページに詳しい説明が無く、名前か使い方の一部しか確かめられていません。
  - `TConstArrayView64`: 単独のページが空。`UTexture2D::CreateTransient` の引数の型として載っていることだけ確認。
  - 省略できる引数の初期値: ページに載りません。`Destroy()` や `SetWorldLocation(位置)` のように省いて書いた所は、省けるという前提で書いています。
  - `UMaterialParameterCollection` の値を毎フレーム書き換えたときの負荷: 実機でしか測れません。

- 2026-12-28 追加分（馬の歩き方・踏切・雨・作り直した滝と洞・立ち姿・道の網・跳び台）: 新しいエンジンの型は使っていません。どれも上の表か、前から使っている型と関数です。村づくりの Python に新しく出てくる `unreal.BasouCrossing` は、このプロジェクトの C++ です。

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
| [AnimSequence](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AnimSequence) | `loop`, `skeleton` | ok |
| [AssetImportTask](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetImportTask) | `async_`, `automated`, `destination_name`, `destination_path`, `filename`, `imported_object_paths`, `options`, `replace_existing`, `replace_existing_settings`, `save` | ok |
| [AssetToolsHelpers](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/AssetToolsHelpers) | `get_asset_tools` | ok |
| [BlendMode](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/BlendMode) | `BLEND_MASKED`, `BLEND_OPAQUE`, `BLEND_TRANSLUCENT` | ok |
| [CollectionScalarParameter](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/CollectionScalarParameter) | `default_value`, `parameter_name` | ok |
| [CollectionVectorParameter](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/CollectionVectorParameter) | `default_value`, `parameter_name` | ok |
| [CollisionTraceFlag](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/CollisionTraceFlag) | `CTF_USE_COMPLEX_AS_SIMPLE`, `CTF_USE_SIMPLE_AS_COMPLEX` | ok |
| [Color](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Color) | `a`, `b`, `g`, `r` | ok |
| [ComponentMobility](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/ComponentMobility) | `MOVABLE` | ok |
| [CustomInput](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/CustomInput) | `input_name` | ok |
| [CustomMaterialOutputType](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/CustomMaterialOutputType) | `CMOT_FLOAT1`, `CMOT_FLOAT2`, `CMOT_FLOAT3`, `CMOT_FLOAT4` | ok |
| [CustomOutput](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/CustomOutput) | `output_name`, `output_type` | ok |
| [DirectionalLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/DirectionalLight) | `hidden`, `layers`, `tags` | ok |
| [DirectionalLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/DirectionalLightComponent) | `atmosphere_sun_light`, `bloom_scale`, `cast_cloud_shadows`, `cast_shadows`, `contact_shadow_length`, `enable_light_shaft_bloom`, `enable_light_shaft_occlusion`, `intensity`, `light_color`, `light_source_angle`, `max_distance_fade_range`, `max_draw_distance`, `occlusion_mask_darkness` | ok |
| [EditorActorSubsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/EditorActorSubsystem) | `destroy_actors`, `get_all_level_actors`, `spawn_actor_from_class` | ok |
| [EditorAssetLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/EditorAssetLibrary) | `delete_asset`, `does_asset_exist`, `list_assets`, `load_asset`, `make_directory`, `rename_asset`, `save_directory`, `save_loaded_asset` | ok |
| [ExponentialHeightFog](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/ExponentialHeightFog) | `hidden`, `layers`, `tags` | ok |
| [ExponentialHeightFogComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/ExponentialHeightFogComponent) | `enable_volumetric_fog`, `fog_density`, `fog_height_falloff`, `fog_max_opacity`, `second_fog_data`, `volumetric_fog_distance`, `volumetric_fog_scattering_distribution` | ok |
| [InterchangeGenericAnimationPipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericAnimationPipeline) | `import_animations` | ok |
| [InterchangeGenericAssetsPipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericAssetsPipeline) | `animation_pipeline`, `asset_type_sub_folders`, `common_meshes_properties`, `common_skeletal_meshes_and_animations_properties`, `material_pipeline`, `mesh_pipeline`, `scene_name_sub_folder`, `use_source_name_for_asset` | ok |
| [InterchangeGenericCommonMeshesProperties](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericCommonMeshesProperties) | `recompute_normals`, `recompute_tangents`, `use_full_precision_u_vs`, `vertex_color_import_option` | ok |
| [InterchangeGenericCommonSkeletalMeshesAndAnimationsProperties](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericCommonSkeletalMeshesAndAnimationsProperties) | `import_only_animations`, `skeleton` | ok |
| [InterchangeGenericMaterialPipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericMaterialPipeline) | `import_materials`, `texture_pipeline` | ok |
| [InterchangeGenericMeshPipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericMeshPipeline) | `build_nanite`, `collision`, `combine_static_meshes`, `create_physics_asset`, `generate_lightmap_u_vs`, `import_collision`, `import_morph_targets`, `import_skeletal_meshes`, `import_static_meshes`, `lod_group` | ok |
| [InterchangeGenericTexturePipeline](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeGenericTexturePipeline) | `allow_non_power_of_two`, `detect_long_lat_cubemap`, `detect_normal_map_texture`, `import_textures` | ok |
| [InterchangePipelineBase](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangePipelineBase) | （型だけ） | ok |
| [InterchangePipelineStackOverride](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangePipelineStackOverride) | `add_pipeline` | ok |
| [InterchangeVertexColorImportOption](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/InterchangeVertexColorImportOption) | `IVCIO_REPLACE` | ok |
| [LevelEditorSubsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LevelEditorSubsystem) | `load_level`, `new_level`, `save_current_level` | ok |
| [LightUnits](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LightUnits) | `EV`, `LUMENS` | ok |
| [LinearColor](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/LinearColor) | `a`, `add`, `b`, `g`, `r`, `set` | ok |
| [Material](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Material) | `blend_mode`, `max_world_position_offset_displacement`, `opacity_mask_clip_value`, `shading_model`, `tangent_space_normal`, `translucency_lighting_mode`, `two_sided`, `use_material_attributes`, `used_with_instanced_static_meshes`, `used_with_nanite`, `used_with_skeletal_mesh`, `used_with_water` | ok |
| [MaterialEditingLibrary](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialEditingLibrary) | `connect_material_expressions`, `connect_material_property`, `create_material_expression`, `delete_all_material_expressions`, `get_material_expression_input_names`, `get_scalar_parameter_names`, `get_vector_parameter_names`, `recompile_material` | ok |
| [MaterialExposedViewProperty](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExposedViewProperty) | `MEVP_TAN_HALF_FIELD_OF_VIEW`, `MEVP_VIEW_SIZE` | ok |
| [MaterialExpression](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpression) | `desc` | ok |
| [MaterialExpressionAdd](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionAdd) | `desc` | ok |
| [MaterialExpressionAppendVector](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionAppendVector) | `desc` | ok |
| [MaterialExpressionCameraPositionWS](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionCameraPositionWS) | `desc` | ok |
| [MaterialExpressionClamp](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionClamp) | `desc` | ok |
| [MaterialExpressionCollectionParameter](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionCollectionParameter) | `collection`, `desc`, `group`, `parameter_name` | ok |
| [MaterialExpressionComponentMask](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionComponentMask) | `a`, `b`, `desc`, `g`, `r` | ok |
| [MaterialExpressionConstant](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionConstant) | `desc`, `r` | ok |
| [MaterialExpressionConstant3Vector](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionConstant3Vector) | `constant`, `desc` | ok |
| [MaterialExpressionCustom](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionCustom) | `additional_outputs`, `code`, `desc`, `description`, `inputs`, `output_type` | ok |
| [MaterialExpressionCustomOutput](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionCustomOutput) | `desc` | ok |
| [MaterialExpressionFresnel](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionFresnel) | `desc` | ok |
| [MaterialExpressionLinearInterpolate](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionLinearInterpolate) | `desc` | ok |
| [MaterialExpressionMakeMaterialAttributes](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionMakeMaterialAttributes) | `desc` | ok |
| [MaterialExpressionMultiply](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionMultiply) | `desc` | ok |
| [MaterialExpressionOneMinus](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionOneMinus) | `desc` | ok |
| [MaterialExpressionPerInstanceRandom](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionPerInstanceRandom) | `desc` | ok |
| [MaterialExpressionPixelDepth](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionPixelDepth) | `desc` | ok |
| [MaterialExpressionScalarParameter](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionScalarParameter) | `default_value`, `desc`, `group`, `parameter_name` | ok |
| [MaterialExpressionSine](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionSine) | `desc`, `period` | ok |
| [MaterialExpressionSingleLayerWaterMaterialOutput](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionSingleLayerWaterMaterialOutput) | `desc` | ok |
| [MaterialExpressionTextureCoordinate](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionTextureCoordinate) | `desc`, `u_tiling`, `v_tiling` | ok |
| [MaterialExpressionTextureObjectParameter](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionTextureObjectParameter) | `desc`, `group`, `parameter_name`, `sampler_source`, `sampler_type`, `texture` | ok |
| [MaterialExpressionTextureSample](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionTextureSample) | `desc`, `sampler_source`, `sampler_type`, `texture` | ok |
| [MaterialExpressionTime](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionTime) | `desc`, `override_period`, `period` | ok |
| [MaterialExpressionTruncateLWC](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionTruncateLWC) | `desc` | ok |
| [MaterialExpressionVectorParameter](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionVectorParameter) | `default_value`, `desc`, `group`, `parameter_name` | ok |
| [MaterialExpressionVertexColor](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionVertexColor) | `desc` | ok |
| [MaterialExpressionVertexNormalWS](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionVertexNormalWS) | `desc` | ok |
| [MaterialExpressionVertexTangentWS](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionVertexTangentWS) | `desc` | ok |
| [MaterialExpressionViewProperty](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionViewProperty) | `desc`, `property_` | ok |
| [MaterialExpressionWorldPosition](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialExpressionWorldPosition) | `desc` | ok |
| [MaterialFactoryNew](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialFactoryNew) | `text` | ok |
| [MaterialParameterCollection](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialParameterCollection) | `base`, `get_scalar_parameter_names`, `get_vector_parameter_names`, `scalar_parameters`, `vector_parameters` | ok |
| [MaterialParameterCollectionFactoryNew](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialParameterCollectionFactoryNew) | `text` | ok |
| [MaterialProperty](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialProperty) | `MP_MATERIAL_ATTRIBUTES` | ok |
| [MaterialSamplerType](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialSamplerType) | （型だけ） | ok |
| [MaterialShadingModel](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/MaterialShadingModel) | `MSM_CLEAR_COAT`, `MSM_DEFAULT_LIT`, `MSM_SINGLE_LAYER_WATER`, `MSM_TWO_SIDED_FOLIAGE`, `MSM_UNLIT` | ok |
| [Name](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Name) | `cast` | ok |
| [NaniteFallbackTarget](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/NaniteFallbackTarget) | `PERCENT_TRIANGLES` | ok |
| [NaniteShapePreservation](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/NaniteShapePreservation) | `PRESERVE_AREA` | ok |
| [Paths](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Paths) | `convert_relative_path_to_full`, `project_dir`, `split` | ok |
| [PlayerStart](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PlayerStart) | `hidden`, `layers`, `tags` | ok |
| [PointLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PointLight) | `hidden`, `layers`, `point_light_component`, `tags` | ok |
| [PostProcessVolume](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/PostProcessVolume) | `enabled`, `hidden`, `layers`, `settings`, `tags`, `unbound` | ok |
| [Rotator](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Rotator) | `lerp`, `pitch`, `roll`, `scale`, `yaw` | ok |
| [SamplerSourceMode](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SamplerSourceMode) | `SSM_CLAMP_WORLD_GROUP_SETTINGS`, `SSM_WRAP_WORLD_GROUP_SETTINGS` | ok |
| [SkeletalMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkeletalMesh) | `materials`, `negative_bounds_extension`, `never_stream`, `positive_bounds_extension`, `skeleton` | ok |
| [SkyAtmosphere](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkyAtmosphere) | `hidden`, `layers`, `tags` | ok |
| [SkyLight](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkyLight) | `hidden`, `layers`, `tags` | ok |
| [SkyLightComponent](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SkyLightComponent) | `cast_shadows`, `intensity`, `light_color`, `lower_hemisphere_is_black`, `real_time_capture` | ok |
| [SoundAttenuation](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SoundAttenuation) | `attenuation` | ok |
| [SoundAttenuationFactory](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SoundAttenuationFactory) | `text` | ok |
| [SoundWave](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/SoundWave) | `attenuation_settings`, `looping`, `pitch` | ok |
| [StaticMesh](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/StaticMesh) | `generate_mesh_distance_field`, `get_material`, `get_static_mesh_description`, `lod_group`, `negative_bounds_extension`, `never_stream`, `positive_bounds_extension`, `set_material`, `static_materials` | ok |
| [StaticMeshActor](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/StaticMeshActor) | `hidden`, `layers`, `set_mobility`, `static_mesh_component`, `tags` | ok |
| [StaticMeshEditorSubsystem](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/StaticMeshEditorSubsystem) | `get_collision_complexity`, `get_nanite_settings`, `get_simple_collision_count`, `set_nanite_settings` | ok |
| [Texture](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Texture) | `compression_settings`, `flip_green_channel`, `lod_group`, `mip_gen_settings`, `never_stream`, `srgb` | ok |
| [Texture2D](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Texture2D) | `address_x`, `address_y`, `compression_settings`, `flip_green_channel`, `lod_group`, `mip_gen_settings`, `never_stream`, `srgb` | ok |
| [TextureAddress](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TextureAddress) | `TA_CLAMP` | ok |
| [TextureCompressionSettings](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TextureCompressionSettings) | `TC_BC7`, `TC_DEFAULT`, `TC_EDITOR_ICON`, `TC_MASKS`, `TC_NORMALMAP`, `TC_VECTOR_DISPLACEMENTMAP` | ok |
| [TextureGroup](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TextureGroup) | `TEXTUREGROUP_UI` | ok |
| [TextureMipGenSettings](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TextureMipGenSettings) | `TMGS_NO_MIPMAPS` | ok |
| [Transform](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Transform) | `lerp`, `rotation`, `translation` | ok |
| [TranslucencyLightingMode](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/TranslucencyLightingMode) | `TLM_SURFACE_PER_PIXEL_LIGHTING` | ok |
| [Vector](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Vector) | `add`, `assign`, `cross`, `dot`, `length`, `normal`, `normalize`, `set`, `x`, `y`, `z` | ok |
| [Vector4](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/Vector4) | `add`, `assign`, `dot`, `length`, `set`, `vector`, `w`, `x`, `y`, `z` | ok |
| [VertexInstanceID](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/VertexInstanceID) | （型だけ） | ok |
| [VolumetricCloud](https://dev.epicgames.com/documentation/en-us/unreal-engine/python-api/class/VolumetricCloud) | `hidden`, `layers`, `tags` | ok |

### 5.9 のページの文で確かめた決まり（2026-12-27）

- `recompile_material` は、シェーダーの組み立てが終わるまで待ち、間違いを文字で返す。描画の係がいない起動（`-nullrhi`、または `-AllowCommandletRendering` の無いコマンド実行）では、部品のつなぎだけを素材へ届けてから**例外になる**。だから `tools/basou.ps1` は `-AllowCommandletRendering` を付け、それでも例外なら報告に `RETRY=EDITOR` を書いてエディターでやり直す
- `connect_material_expressions` の名前は大文字小文字を区別しない。出力も入力も、空文字は「1番目」。`Custom` の1番目の出力（return の値）は空文字で指す
- `get_material_expression_input_names` は画面に出ている名前を返す。画面で名前の無い端子は設定名（`Input` など）で返す。端子が見つからないと `False` が返るだけなので、`Mat.link` が失敗として数える
- Single Layer Water の入力名は Scattering Coefficients / Absorption Coefficients / PhaseG / Color Scale Behind Water（水の説明ページ）
- `ViewProperty` の設定名は `property_`
- 絵の取り込みの設定（`InterchangeGenericTexturePipeline`）: `allow_non_power_of_two`、`detect_normal_map_texture`、`detect_long_lat_cubemap`、`import_textures`。初期値はページに書かれていないので、4つとも必ず指定する
- 当たり判定の確かめは `StaticMeshEditorSubsystem.get_collision_complexity` と `get_simple_collision_count`

## 3. 設定ファイル（.ini）とコマンド

`r.Nanite` などの設定名、`UnrealEditor-Cmd -run=pythonscript -AllowCommandletRendering`、`RunUAT BuildCookRun` の引数は、C++ のように型で検査する方法が無く、実機で試すまで確かめられません。

## 4. 見た目に関わる、確かめられていない前提

| 前提 | 外れたときに起きること | 直す所 |
|---|---|---|
| glTF（Y が上）は取り込みで (x, z, y)×100 に変わる | 建物の向きや位置がずれる。村づくりの最初に見本の箱で自動的に確かめ、違えば報告に出る | basou_geo.py の `ue_pos` |
| 頂点の色は sRGB として渡ってくる | 建物や車の色が濃すぎる・薄すぎる | 素材の数値 `VtxGamma`（1 か 0） |
| glTF の法線の絵は緑の向きが逆 | 凹凸が裏返って見える | basou_mats.py の `flip_green_channel` |
| 骨の回転は、基準の姿勢（回転ゼロ）どうしでそのまま使い回せる | 手足が変な向きになる | BasouAnimInstance.cpp |
| 1つの GLB に入った62個の動きが、それぞれ AnimSequence になる | 人が立ったまま滑る。報告に「取り込めていない動き」と出る | basou_build.py の `import_chars` |
| `PerInstanceRandom` は、Nanite で描くインスタンスでも1軒ごとに違う数を返す（公式の Python 一覧には部品の名前だけがある） | 夜の窓明かりが、同じ型の家で全部同じになる | basou_mats.py の `WINDOW` |
| 滝の水の筋は、すき間を切り抜き（Masked）で見せる。ブラウザー版のような半透明ではない | 筋のふちがぎざぎざに見える | basou_mats.py の `falls`、basou_hlsl.py の `FALL_PIX` |
| 雨は 1400 本の細い箱と 240 個のはねを毎コマ動かす。Niagara は使わない | 雨の日だけコマ数が落ちる。筋が太すぎる・見えない | BasouSky.h の `DropNum` `SplashNum`、BasouSky.cpp の `UpdateRain`、素材 `M_FxRain` |
| 水の濃さの単位は 1cm あたり | 水が濃すぎる・透けすぎる | 素材の数値 `WaterUnit`（0.01 が初期値。1 と 0.0001 も試す）、濁りは `WaterMilk` |
| `-AllowCommandletRendering` を付ければ、画面なしの起動でも素材を組み立てられる（説明ページの文からの読み取り。実機では未確認） | 自動でエディターが開き、同じ作業をやり直す | tools/basou.ps1、basou_ue.py の `Mat.finish` |
| 絵を取り込むときも `InterchangeGenericAssetsPipeline` を渡せる（形の取り込みと同じ渡し方） | 絵が取り込めないと報告に出る | basou_mats.py の `texture_pipeline` |
| `MakeMaterialAttributes` の入力名（BaseColor, ClearCoat など） | 車の塗装だけ灰色になる | basou_ue.py の `PACK` |
| 絵の番地（UV）の縦は glTF と同じ向きで読まれる | 川の流れの模様がでたらめになる。村づくりの最初に見本の箱で確かめ、逆なら自動で直す | basou_glb.py の `FLIP_V` |
| 数値を詰めた絵（`T_raw_*`）は `TC_VECTOR_DISPLACEMENTMAP` で圧縮も色の変換もされない | 波の高さがぎざぎざになる。体の浮く高さと見た目がずれる | basou_mats.py の `make_textures` |
| Nanite の `position_precision` 3（1/8cm）を全部の板でそろえれば、地面の継ぎ目にすき間が出ない | 128m ごとに細い線が見える | basou_build.py の `exact` |
| 波の高さは World Position Offset で動かす。水の面は片面 | 水にもぐって見上げると水面が見えない。速い波で残像が出ることがある | basou_mats.py の `site_jobs` |
