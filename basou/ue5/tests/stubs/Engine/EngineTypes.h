// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー
#pragma once
#include "CoreMinimal.h"
#include "EngineEnums.h"

struct FAttachmentTransformRules
{
public:
	FAttachmentTransformRules(EAttachmentRule InRule, bool bInWeldSimulatedBodies);
	FAttachmentTransformRules(EAttachmentRule InLocationRule, EAttachmentRule InRotationRule, EAttachmentRule InScaleRule, bool bInWeldSimulatedBodies);
	static FAttachmentTransformRules KeepWorldTransform;
	static FAttachmentTransformRules SnapToTargetNotIncludingScale;
	FAttachmentTransformRules();
};

struct FDetachmentTransformRules
{
public:
	FDetachmentTransformRules(EDetachmentRule InRule, bool bInCallModify = bool{});
	FDetachmentTransformRules(const FAttachmentTransformRules& AttachmentRules, bool bInCallModify = bool{});
	FDetachmentTransformRules(EDetachmentRule InLocationRule, EDetachmentRule InRotationRule, EDetachmentRule InScaleRule, bool bInCallModify = bool{});
	static FDetachmentTransformRules KeepWorldTransform;
	FDetachmentTransformRules();
};
