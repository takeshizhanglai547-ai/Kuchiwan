#!/usr/bin/env python3
"""UE5.9 の公式APIページから、このプロジェクトが使う分だけの「宣言だけのヘッダー」を作る（開発時に一度だけ使う道具）。
使い方: python3 -I tests/gen_stubs.py <used.json>   出力: tests/stubs/ 以下
used.json は公式ページの表（クラス名 → 書かれている宣言）を抜き出したもの。引数の省略値はページに載らないため DEF に手で持つ。"""
import json, os, re, sys
HERE = os.path.dirname(os.path.abspath(__file__))
OUT = os.path.join(HERE, 'stubs')
D = json.load(open(sys.argv[1], encoding='utf8'))

BASE = {
 'UMaterialParameterCollection': 'UObject', 'UKismetMaterialLibrary': 'UBlueprintFunctionLibrary',
 'AActor': 'UObject', 'APawn': 'AActor', 'AController': 'AActor', 'APlayerController': 'AController', 'ACharacter': 'APawn',
 'AInfo': 'AActor', 'AGameModeBase': 'AActor', 'AHUD': 'AActor', 'UWorld': 'UObject', 'UEngine': 'UObject', 'UGameInstance': 'UObject',
 'UGameInstanceSubsystem': 'USubsystem', 'USaveGame': 'UObject', 'UBlueprintFunctionLibrary': 'UObject',
 'UGameplayStatics': 'UBlueprintFunctionLibrary', 'UKismetSystemLibrary': 'UBlueprintFunctionLibrary',
 'UActorComponent': 'UObject', 'USceneComponent': 'UActorComponent', 'UPrimitiveComponent': 'USceneComponent', 'UMeshComponent': 'UPrimitiveComponent',
 'UStaticMeshComponent': 'UMeshComponent', 'USkinnedMeshComponent': 'UMeshComponent', 'USkeletalMeshComponent': 'USkinnedMeshComponent',
 'UInstancedStaticMeshComponent': 'UStaticMeshComponent', 'UShapeComponent': 'UPrimitiveComponent', 'UBoxComponent': 'UShapeComponent',
 'USphereComponent': 'UShapeComponent', 'UCapsuleComponent': 'UShapeComponent', 'UAudioComponent': 'USceneComponent', 'UCameraComponent': 'USceneComponent',
 'USpringArmComponent': 'USceneComponent', 'ULightComponentBase': 'USceneComponent', 'ULightComponent': 'ULightComponentBase', 'ULocalLightComponent': 'ULightComponent',
 'UPointLightComponent': 'ULocalLightComponent', 'USpotLightComponent': 'UPointLightComponent', 'UDirectionalLightComponent': 'ULightComponent',
 'USkyLightComponent': 'ULightComponentBase', 'UExponentialHeightFogComponent': 'USceneComponent', 'USkyAtmosphereComponent': 'USceneComponent',
 'UMovementComponent': 'UActorComponent', 'UNavMovementComponent': 'UMovementComponent', 'UPawnMovementComponent': 'UNavMovementComponent',
 'UCharacterMovementComponent': 'UPawnMovementComponent', 'ALight': 'AActor', 'ASkyLight': 'AActor', 'ADirectionalLight': 'ALight',
 'AExponentialHeightFog': 'AActor', 'ASkyAtmosphere': 'AActor', 'ACameraActor': 'AActor', 'AStaticMeshActor': 'AActor', 'APlayerCameraManager': 'AActor',
 'UStaticMesh': 'UObject', 'USkinnedAsset': 'UObject', 'USkeletalMesh': 'USkinnedAsset', 'UBodySetupCore': 'UObject', 'UBodySetup': 'UBodySetupCore',
 'UTexture': 'UObject', 'UTexture2D': 'UTexture', 'UCanvas': 'UObject', 'UFont': 'UObject', 'USoundBase': 'UObject', 'UMaterialInterface': 'UObject',
 'UMaterialInstanceDynamic': 'UMaterialInterface', 'UAnimInstance': 'UObject', 'UAnimationAsset': 'UObject', 'UAnimSequenceBase': 'UAnimationAsset', 'UAnimSequence': 'UAnimSequenceBase',
 'UDamageType': 'UObject', 'UPlayer': 'UObject', 'ULocalPlayer': 'UPlayer', 'UInputComponent': 'UActorComponent',
 'FCanvasTextItemBase': 'FCanvasItem', 'FCanvasTextItem': 'FCanvasTextItemBase', 'FCanvasTileItem': 'FCanvasItem', 'FCanvasTriangleItem': 'FCanvasItem',
 'FKBoxElem': 'FKShapeElem', 'FBodyInstance': 'FBodyInstanceCore', 'FTextureResource': 'FTexture',
 'UInputAction': 'UObject', 'UInputMappingContext': 'UObject', 'UInputModifier': 'UObject', 'UInputModifierNegate': 'UInputModifier', 'UInputModifierSwizzleAxis': 'UInputModifier',
 'UEnhancedInputComponent': 'UInputComponent', 'FStandaloneCompositeFont': 'FCompositeFont', 'FSlateApplication': 'FSlateApplicationBase', 'FJsonValueObject': 'FJsonValue',
}
# 省略できる引数の数（後ろから何個）。ページに載らないので、公開されている使い方から手で決めた
DEF = {
 'AActor': {'AddActorLocalRotation': 3, 'AttachToActor': 1, 'AttachToComponent': 1, 'Destroy': 2, 'SetActorLocation': 3, 'SetActorLocationAndRotation': 3, 'SetActorRelativeLocation': 3, 'SetActorRelativeRotation': 3, 'SetActorRotation': 1, 'Modify': 1},
 'UGameplayStatics': {'GetCurrentLevelName': 1, 'OpenLevel': 2, 'PlaySound2D': 6, 'PlaySoundAtLocation': 6, 'FinishSpawningActor': 1},
 'APawn': {'AddMovementInput': 2}, 'APlayerController': {'SetViewTargetWithBlend': 4}, 'ACharacter': {'Crouch': 1, 'UnCrouch': 1}, 'AHUD': {'Project': 1},
 'UWorld': {'LineTraceSingleByChannel': 2, 'LineTraceSingleByObjectType': 1, 'OverlapBlockingTestByChannel': 2, 'SpawnActor': 1, 'SpawnActorDeferred': 4, 'SweepMultiByObjectType': 1, 'SweepSingleByChannel': 2, 'SweepSingleByObjectType': 1},
 'UKismetSystemLibrary': {'DrawDebugLine': 3},
 'USceneComponent': {'SetRelativeLocation': 3, 'SetRelativeLocationAndRotation': 3, 'SetRelativeRotation': 3, 'SetupAttachment': 1, 'SetVisibility': 1, 'SetWorldRotation': 3, 'SetWorldLocation': 3, 'SetWorldLocationAndRotation': 3, 'AttachToComponent': 1, 'GetSocketLocation': 0},
 'UPrimitiveComponent': {'GetPhysicsAngularVelocityInRadians': 1, 'GetPhysicsLinearVelocity': 1, 'GetPhysicsLinearVelocityAtPoint': 1, 'SetCenterOfMass': 1, 'SetPhysicsAngularVelocityInDegrees': 2, 'AddForce': 2, 'AddForceAtLocation': 1, 'AddImpulse': 2, 'AddTorqueInRadians': 2, 'SetAllPhysicsLinearVelocity': 1, 'SetCollisionProfileName': 1, 'SetMassOverrideInKg': 2, 'SetPhysicsLinearVelocity': 2},
 'UStaticMeshComponent': {'SetCollisionProfileName': 1}, 'USkinnedMeshComponent': {'SetSkeletalMesh': 1}, 'USkeletalMeshComponent': {'SetSkeletalMesh': 1, 'SetAllPhysicsLinearVelocity': 1},
 'UInstancedStaticMeshComponent': {'GetInstanceTransform': 1, 'AddInstances': 2, 'UpdateInstanceTransform': 3, 'AddInstance': 1}, 'UBoxComponent': {'SetBoxExtent': 1}, 'UCapsuleComponent': {'SetCapsuleSize': 1},
 'UAudioComponent': {'FadeOut': 1, 'Play': 1}, 'ULightComponent': {'SetLightColor': 1}, 'UCharacterMovementComponent': {'Crouch': 1, 'UnCrouch': 1, 'SetMovementMode': 1},
 'UStaticMesh': {'Build': 2}, 'UCanvas': {'Project': 1, 'Reset': 1}, 'UMaterialInstanceDynamic': {'Create': 1},
 'FPoseContext': {'FPoseContext': 1}, 'FAnimExtractContext': {'FAnimExtractContext': 4}, 'FHitResult': {'Reset': 2},
 'FCollisionQueryParams': {'FCollisionQueryParams': 2}, 'FReferenceSkeleton': {'FReferenceSkeleton': 1}, 'FAttachmentTransformRules': {}, 'FDetachmentTransformRules': {'FDetachmentTransformRules': 1},
 'TActorIterator': {'TActorIterator': 2}, 'IFileManager': {'FindFiles': 0}, 'IEnhancedInputSubsystemInterface': {'AddMappingContext': 1},
 'FSlateFontInfo': {'FSlateFontInfo': 2}, 'FFontOutlineSettings': {'FFontOutlineSettings': 1}, 'FSlateFontMeasure': {'Measure': 1}, 'FCoreStyle': {'GetDefaultFontStyle': 1},
}
CORE = {'FString', 'FName', 'FText', 'FStringView', 'FMath', 'FVector', 'FVector2D', 'FRotator', 'FQuat', 'FTransform', 'FLinearColor', 'FColor', 'FIntPoint', 'FBox', 'FRandomStream', 'FCString', 'UObject', 'UClass',
        'TActorIterator', 'FInputModeGameOnly', 'FCollisionShape', 'ESpawnActorCollisionHandlingMethod', 'FNavigationSystem', 'FSubsystemCollectionBase', 'UEnhancedInputLocalPlayerSubsystem', 'IEnhancedInputSubsystemInterface',
        'FJsonSerializer', 'TJsonReader', 'TJsonReaderFactory', 'UEnhancedInputComponent', 'FInputActionValue', 'EKeys', 'FKey', 'EAutoPossessAI', 'FFileHelper', 'FPlatformTime', 'EVisibilityBasedAnimTickOption', 'USubsystem', 'FAnimationPoseData',
        'FCanvasUVTri', 'FCollisionObjectQueryParams', 'FTimerManager', 'FAnimExtractContext'}
SKIPM = {'Name', 'Type', 'UMETA', 'FVTableHelper'}
KNOWN = set()          # CoreMinimal.h と EngineEnums.h にある型
for f in ('CoreMinimal.h', 'EngineEnums.h', 'EngineTypesStub.h'):
    p = os.path.join(OUT, f)
    if os.path.exists(p):
        KNOWN |= set(re.findall(r'\b(?:struct|class|enum class|enum|namespace|using)\s+(\w+)\s*[{:=]', open(p, encoding='utf8').read()))

def conv(s):
    s = re.sub(r'UE_FORCEINLINE_HINT|PRAGMA_\w+|FORCEINLINE|\bvirtual\b|\bconstexpr\b', '', s)
    s = re.sub(r'\b(enum|struct|class)\s+(?=\w)', '', s)
    return re.sub(r'\s+', ' ', s).strip()

def split_args(a):
    out, depth, cur = [], 0, ''
    for ch in a:
        if ch in '<(': depth += 1
        if ch in '>)': depth -= 1
        if ch == ',' and depth == 0: out.append(cur.strip()); cur = ''
        else: cur += ch
    if cur.strip(): out.append(cur.strip())
    return out

def default_for(arg):
    t = re.sub(r'\s*\w+$', '', arg).strip()
    if t.endswith('*'): return 'nullptr'
    if t.endswith('&'): return re.sub(r'^const |\s*const$', '', t[:-1].strip()).strip() + '()'
    if t.startswith('TObjectPtr') or t.startswith('TSharedPtr'): return 'nullptr'
    return re.sub(r'^const ', '', t) + '{}'

types_used = {}
files = {}
report = []
for cls, o in D.items():
    if cls in CORE or not o['include'] or o['include'] == 'None': continue
    lines, need, seen = [], set(), set()
    isenum = cls.startswith('E')
    has_ctor = False
    for sect, nm, sig, *rest in o['members']:
        if (nm in SKIPM and not sect) or nm == 'UMETA' or isenum: continue
        if nm.startswith('Receive') or 'FVTableHelper' in sig: continue
        typ = rest[0] if rest else ''
        if '(' not in sig:                                  # 変数。型は2列目
            t = conv(typ)
            if not t or t == 'Type': continue
            bits = ''
            if re.search(r'uint8uint|ISlateStyle|\)|Delegate|elegateReg|NetQuantize10|TMulticast|FBlendedCurve|FStackAttr|IAnimationData|FNavMovementP|SubsystemType', t): continue
            if cls == 'USpringArmComponent' and sig == 'SocketName': t = 'static const FName'
            if cls in ('FAttachmentTransformRules', 'FDetachmentTransformRules') and sig[0] in 'KS': t = 'static ' + cls
            if sig in seen: continue
            seen.add(sig)
            if 'FOnComponentHit' in t or 'Signature' in t:
                t = {'FComponentHitSignature': 'TDynamicMulticast<UPrimitiveComponent*, AActor*, UPrimitiveComponent*, FVector, const FHitResult&>'}.get(t)
                if not t: continue
            lines.append((('Protected' in sect and 'protected' or 'public'), f'{t} {sig}{bits};')); need |= set(re.findall(r'\b[AUFTE][A-Z]\w+', t)); continue
        s = conv(sig)
        if re.search(r'typename|TArrayView|IAnimationData|FNavMovementP|ISlateStyle|EFileRead|TMulticast|TSharedRef< FSlate|TStatId|FDeltaTimeRecord|SubsystemType|UE::Math|UE::Slate|template|FStackAttribute|FBlendedCurve|UE::Anim|\?|FArchive|GenericApplication|ISlateStyle|FAsyncPhysics|FBuildParam|FFontOutlineSettings\* |FObjectInitializer|FModifyContext|FMaterialRenderProxy', s) and 'Measure' not in s: 
            if not ('FObjectInitializer' in s): continue
        s = s.replace('UE::Slate::FDeprecateVector2DResult', 'FVector2D')
        m = re.match(r'(.*?)(~?\w+)\s*\((.*)\)\s*(const)?\s*$', s)
        if not m: report.append((cls, sig)); continue
        ret, name, args, cst = m.group(1).strip(), m.group(2), split_args(m.group(3)), m.group(4)
        ctor = name == cls
        if ctor: has_ctor = True
        n = DEF.get(cls, {}).get(name, 0)
        for i in range(len(args)):
            if i >= len(args) - n and '&' == args[i][-1:]: pass
            if i >= len(args) - n and re.search(r'\w+$', args[i]): args[i] += ' = ' + default_for(args[i])
        if not args and not ctor and 'static' not in ret and re.match(r'(Get|Is|Has|Was|Can|K2_Get|Num)', name): cst = 'const'
        tmpl = ''
        if re.search(r'\bT\b', ret): tmpl = 'template <class T> '
        if 'TSubsystemClass' in ret: tmpl = 'template <class TSubsystemClass> '; 
        if 'TSubsystemClass' in ret and args: continue
        virt = 'virtual ' if 'virtual' in sig and not tmpl else ''
        key = (tmpl, name, tuple(re.sub(r'\s*=.*', '', a) for a in args), cst)
        if key in seen: continue
        seen.add(key)
        acc = 'protected' if sect.startswith('rotected') or 'Protected' in sect else 'public'
        d = f"{tmpl}{virt}{ret + ' ' if ret else ''}{name}({', '.join(args)}){' const' if cst else ''};"
        if ctor and len(args) == 1 and 'FObjectInitializer' in d and not cls.startswith('F'): d = f'{name}(const FObjectInitializer&);'
        lines.append((acc, d)); need |= set(re.findall(r'\b[AUFTE][A-Z]\w+', d))
    if cls[0] in 'AU' and not any(l[1].startswith(cls + '();') for l in lines): lines.append(('public', f'{cls}();'))
    if cls[0] in 'AU': lines.append(('public', 'static UClass* StaticClass();'))
    if cls[0] == 'F' and not any(l[1].startswith(cls + '()') for l in lines): lines.append(('public', f'{cls}();'))
    files.setdefault(o['include'], []).append((cls, lines, need))
    types_used[cls] = o['include']

EXTRA = json.load(open(os.path.join(HERE, 'stub_extra.json'), encoding='utf8'))   # ページの表に出ない（基底クラスや内部構造体の）宣言
where = dict(types_used)
for inc, cl in files.items():
    if inc in EXTRA['handwritten']: continue
    names = [c[0] for c in cl]
    body, incs, fwd = '', set(), set()
    depth = lambda n: 1 + depth(BASE[n]) if BASE.get(n) in names else 0
    order = sorted(cl, key=lambda c: (depth(c[0]), c[0] not in EXTRA['value_types'], EXTRA['value_types'].index(c[0]) if c[0] in EXTRA['value_types'] else names.index(c[0])))
    for cls, lines, need in order:
        if cls.startswith('E'): continue
        b = BASE.get(cls)
        if b and b not in names and b not in KNOWN:
            incs.add(where.get(b) if b not in EXTRA['headers'] else EXTRA['headers'][b])
        kind = 'class' if cls[0] in 'AU' or cls in EXTRA['classes'] else 'struct'
        ex = EXTRA['members'].get(cls, [])
        need = set(need)
        if cls == 'FCollisionQueryParams': pass
        for l in ex: lines.insert(0, ('public', l)); need |= set(re.findall(r'\b[AUFTE][A-Z]\w+', l))
        body += f"\n{kind} {cls}{' : public ' + b if b else ''}\n{{\n"
        if cls[0] in 'AU': body += f'public:\n\tusing Super = {b};\n'
        for acc in ('public', 'protected'):
            L = [l[1] for l in lines if l[0] == acc]
            if L: body += f'{acc}:\n' + ''.join('\t' + x + '\n' for x in L)
        body += '};\n'
        for t in need:
            if t in KNOWN or t in names or t in ('T', 'TArray', 'TObjectPtr', 'TSharedPtr', 'TSharedRef', 'TSubclassOf', 'TEnumAsByte', 'TWeakObjectPtr', 'TMap', 'TDynamicMulticast', 'TSubsystemClass'): continue
            if t in EXTRA['value_types']: incs.add(where.get(t) or EXTRA['headers'][t])
            else: fwd.add(t)
    incs |= set(EXTRA['includes'].get(inc, []))
    incs.discard(inc)
    txt = '// 自動生成（tests/gen_stubs.py）。UE5.9公式APIページの宣言を写した、構文検査専用の偽ヘッダー\n#pragma once\n#include "CoreMinimal.h"\n#include "EngineEnums.h"\n'
    txt += ''.join(f'#include "{i}"\n' for i in sorted(incs))
    KIND = lambda t: 'class' if t[0] in 'AU' or t in EXTRA['classes'] else 'struct'
    txt += ''.join(f'{KIND(t)} {t};\n' for t in sorted(fwd) if t[0] != 'E' and t[0] != 'T')
    txt += ''.join(f'// 未知の列挙 {t}\n' for t in sorted(fwd) if t[0] == 'E')
    txt += body
    txt += ''.join(x + '\n' for x in EXTRA['raw'].get(inc, []))
    p = os.path.join(OUT, inc); os.makedirs(os.path.dirname(p), exist_ok=True); open(p, 'w', encoding='utf8').write(txt)
print('stubs', len(files), 'unparsed', report[:20])
