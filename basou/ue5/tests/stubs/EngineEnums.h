// 構文検査専用。エンジンのほぼ全ヘッダーから見える列挙だけ
#pragma once
#include "CoreMinimal.h"
namespace ECollisionEnabled { enum Type : int { NoCollision, QueryOnly, PhysicsOnly, QueryAndPhysics }; }
namespace EComponentMobility { enum Type : int { Static, Stationary, Movable }; }
namespace EEndPlayReason { enum Type : int { Destroyed, LevelTransition, EndPlayInEditor, RemovedFromWorld, Quit }; }
enum ECollisionChannel { ECC_WorldStatic, ECC_WorldDynamic, ECC_Pawn, ECC_Visibility, ECC_Camera, ECC_PhysicsBody, ECC_Vehicle, ECC_Destructible };
enum ECollisionResponse { ECR_Ignore, ECR_Overlap, ECR_Block };
enum class ETeleportType : uint8 { None, TeleportPhysics, ResetPhysics };
enum class ESpawnActorCollisionHandlingMethod : uint8 { Undefined, AlwaysSpawn, AdjustIfPossibleButAlwaysSpawn, AdjustIfPossibleButDontSpawnIfColliding, DontSpawnIfColliding };
enum class ESpawnActorScaleMethod : uint8 { OverrideRootScale, MultiplyWithRoot, SelectDefaultAtRuntime };
enum class EAutoPossessAI : uint8 { Disabled, PlacedInWorld, Spawned, PlacedInWorldOrSpawned };
enum class EVisibilityBasedAnimTickOption : uint8 { AlwaysTickPoseAndRefreshBones, AlwaysTickPose, OnlyTickMontagesWhenNotRendered, OnlyTickPoseWhenRendered };
enum class EAttachmentRule : uint8 { KeepRelative, KeepWorld, SnapToTarget };
enum class EDetachmentRule : uint8 { KeepRelative, KeepWorld };
enum EMovementMode { MOVE_None, MOVE_Walking, MOVE_NavWalking, MOVE_Falling, MOVE_Swimming, MOVE_Flying, MOVE_Custom };
enum ECollisionTraceFlag { CTF_UseDefault, CTF_UseSimpleAndComplex, CTF_UseSimpleAsComplex, CTF_UseComplexAsSimple };
enum ESimpleElementBlendMode { SE_BLEND_Opaque, SE_BLEND_Masked, SE_BLEND_Translucent, SE_BLEND_Additive };
enum EBlendMode : int { BLEND_Opaque, BLEND_Masked, BLEND_Translucent };
enum EViewTargetBlendFunction : int { VTBlend_Linear, VTBlend_Cubic };
enum ELevelTick : int { LEVELTICK_TimeOnly, LEVELTICK_All };
enum class EAudioFaderCurve : uint8 { Linear, Logarithmic };
enum EDrawDebugSceneDepthPriorityGroup : int { ForegroundDepth };
enum EObjectTypeQuery : int { OQ };
enum EActorIteratorType { AIT };
enum class EActorIteratorFlags : uint32 { AllActors = 0, SkipPendingKill = 1, OnlyActiveLevels = 2 };
enum ESlateTickType { STT };
enum class EFontHinting : uint8 { Default, Auto, AutoLight, Monochrome, None };
enum class EFontLoadingPolicy : uint8 { LazyLoad, Stream, Inline };
enum class EJson { None, Null, String, Number, Boolean, Array, Object };
enum class ERichCurveInterpModeX { X };
enum class ETextGender : uint8 { X };
namespace EQuitPreference { enum Type : int { Quit, Background }; }
enum EInputEvent { IE_Pressed, IE_Released };
enum class EFrictionCombineModeX { X };
namespace ECsgOperX { enum Type { X }; }
enum ESceneDepthPriorityGroup : int { SDPG_World, SDPG_Foreground };
struct FAttachmentTransformRules; struct FDetachmentTransformRules;
struct FCollisionShape { static FCollisionShape MakeBox(const FVector&); static FCollisionShape MakeSphere(float); static FCollisionShape MakeCapsule(float, float); };
struct FCanvasUVTri { FCanvasUVTri(); FVector2D V0_Pos, V0_UV; FLinearColor V0_Color; FVector2D V1_Pos, V1_UV; FLinearColor V1_Color; FVector2D V2_Pos, V2_UV; FLinearColor V2_Color; };
