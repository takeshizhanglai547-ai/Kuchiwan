#!/usr/bin/env python3
"""UEのC++・設定・データの静的チェック（UE本体なしで動く）。
使い方: python3 tools/lint_ue.py        Windowsでは py -3 tools\\lint_ue.py
見るもの: GENERATED_BODY と .generated.h の並び / 宣言と定義の食い違い / かっこの釣り合い / 使う型のinclude /
          UObjectポインタの UPROPERTY 忘れ / Build.cs のモジュール / JSON・ini・uproject の書式 / 素材パスと取り込み側の一致"""
import glob, json, os, re, sys
ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
SRC = os.path.join(ROOT, 'Source', 'Basou')
errs, notes = [], []
def err(f, l, m): errs.append(f'{os.path.relpath(f, ROOT)}:{l}: {m}')
def read(p): return open(p, encoding='utf-8-sig').read()
def lineno(t, i): return t.count('\n', 0, i) + 1

def strip(t, strings=True):
    """コメントと文字列を同じ長さの空白にする（行番号を保つ）"""
    def f(m):
        s = m.group(0)
        if s.startswith('/') or strings: return re.sub(r'[^\n]', ' ', s)
        return s
    return re.sub(r'//[^\n]*|/\*.*?\*/|"(?:\\.|[^"\\\n])*"|\'(?:\\.|[^\'\\\n])\'', f, t, flags=re.S)

# ヘッダー → 必要なモジュール
MODULE = [(r'^(Animation|Camera|Components|Engine|GameFramework|Kismet|Materials|PhysicsEngine|Sound|Subsystems)/', 'Engine'),
          (r'^(EnhancedInput|InputAction|InputMapping|InputModif|InputTrig)', 'EnhancedInput'), (r'^InputCoreTypes', 'InputCore'),
          (r'^(Dom|Serialization)/Json', 'Json'), (r'^Framework/Application', 'Slate'), (r'^(Fonts|Rendering|Styling)/', 'SlateCore'),
          (r'^(RenderUtils|TextureResource)', 'RenderCore'), (r'^BodySetup', 'PhysicsCore')]
# 値として使うなら定義が見えていないといけない型 → それを持つヘッダー（どれか）
NEED = {'FHitResult': ['Engine/HitResult.h'], 'FCollisionQueryParams': ['CollisionQueryParams.h'], 'FCollisionShape': ['CollisionShape.h'], 'TActorIterator': ['EngineUtils.h'],
        'UGameplayStatics': ['Kismet/GameplayStatics.h'], 'FSlateFontInfo': ['Fonts/SlateFontInfo.h'], 'FPaths': ['Misc/Paths.h'], 'FFileHelper': ['Misc/FileHelper.h'],
        'ConstructorHelpers': ['UObject/ConstructorHelpers.h'], 'UMaterialInstanceDynamic': ['Materials/MaterialInstanceDynamic.h'], 'FDateTime': ['Misc/DateTime.h'],
        'FSlateApplication': ['Framework/Application/SlateApplication.h'], 'FInputActionValue': ['InputActionValue.h'], 'FCanvasTileItem': ['CanvasItem.h'], 'ACameraActor': ['Camera/CameraActor.h']}

def includes(path, seen=None):
    seen = seen if seen is not None else set()
    for inc in re.findall(r'#include "([^"]+)"', read(path)):
        if inc in seen: continue
        seen.add(inc)
        p = os.path.join(SRC, inc)
        if os.path.exists(p): includes(p, seen)
    return seen

def check_cpp():
    files = sorted(glob.glob(SRC + '/*.h') + glob.glob(SRC + '/*.cpp'))
    build = read(os.path.join(SRC, 'Basou.Build.cs'))
    deps = set(re.findall(r'"(\w+)"', build))
    decls, defs = {}, set()
    for f in files:
        raw = read(f); t = strip(raw)
        for a, b, n in (('{', '}', '波かっこ'), ('(', ')', '丸かっこ'), ('[', ']', '角かっこ')):
            if t.count(a) != t.count(b): err(f, 1, f'{n}の数が合わない {t.count(a)}/{t.count(b)}')
        incs = re.findall(r'^#include "([^"]+)"', raw, re.M)
        for i in incs:
            if i.startswith('Basou') and not i.endswith('.generated.h') and not os.path.exists(os.path.join(SRC, i)): err(f, 1, f'無いファイルを include: {i}')
            for pat, mod in MODULE:
                if re.search(pat, i) and mod not in deps: err(f, 1, f'{i} には Build.cs に "{mod}" が必要')
        if len(incs) != len(set(incs)): err(f, 1, '同じ include が2回ある: ' + ', '.join(sorted({i for i in incs if incs.count(i) > 1})))
        allinc = includes(f)
        for ty, hs in NEED.items():
            m = re.search(r'\b' + ty + r'\b(?!\s*[;*])', t)
            if m and not any(h in allinc for h in hs) and not re.search(r'\b(class|struct)\s+' + ty + ';', t): err(f, lineno(t, m.start()), f'{ty} を使うのに {hs[0]} が無い')
        if f.endswith('.h'):
            if not raw.lstrip().startswith('#pragma once'): err(f, 1, '#pragma once が無い')
            base = os.path.basename(f)[:-2]
            refl = re.search(r'\b(UCLASS|USTRUCT|UENUM|UINTERFACE)\s*\(', t)
            gen = f'{base}.generated.h'
            if refl and (not incs or incs[-1] != gen): err(f, 1, f'最後の include が "{gen}" になっていない')
            if not refl and any('.generated.h' in i for i in incs): err(f, 1, 'UCLASS等が無いのに .generated.h を include している')
            for m in re.finditer(r'\b(UCLASS|USTRUCT)\s*\(', t):
                b = t.find('{', m.end())
                nx = t[b + 1:].lstrip()
                if not nx.startswith('GENERATED_BODY()'): err(f, lineno(t, m.start()), f'{m.group(1)} の直後の波かっこの中が GENERATED_BODY() で始まっていない')
                head = t[m.end():b]
                if m.group(1) == 'UCLASS' and 'BASOU_API' not in head: err(f, lineno(t, m.start()), 'BASOU_API が無い')
            for m in re.finditer(r'\bclass\s+(?:BASOU_API\s+)?([AU]Basou\w+)\s*:', t):
                if not re.search(r'UCLASS\s*\([^)]*\)\s*$', t[:m.start()]): err(f, lineno(t, m.start()), f'{m.group(1)} の前に UCLASS() が無い')
        # クラスごとの宣言と、UObjectポインタの UPROPERTY
        for m in re.finditer(r'\b(class|struct)\s+(?:BASOU_API\s+)?(\w+)\s*(?:final\s*)?(?::[^{;]*)?\{', t):
            name = m.group(2)
            if re.search(r'enum\s*$', t[:m.start()]): continue
            i, d = m.end(), 1
            while d and i < len(t): d += {'{': 1, '}': -1}.get(t[i], 0); i += 1
            body = t[m.end():i - 1]
            flat, d = '', 0
            for ch in body:                                    # 中の関数本体を消す
                if ch == '{': d += 1; flat += ';' if d == 1 else ''
                elif ch == '}': d -= 1
                elif d == 0: flat += ch
                elif ch == '\n': flat += '\n'
            is_refl = re.search(r'\b(UCLASS|USTRUCT)\s*\([^)]*\)\s*$', t[:m.start()]) is not None
            for s in re.finditer(r'[^;]+;', flat):
                st = re.sub(r'\s+', ' ', re.sub(r'\b(public|private|protected)\s*:', ' ', s.group(0))).strip()
                st0 = st
                st = re.sub(r'\b(UPROPERTY|UFUNCTION|GENERATED_BODY)\s*\((?:[^()]|\([^()]*\))*\)', ' ', st).strip()
                ln = lineno(t, m.end()) + flat[:s.start()].count('\n') + (len(s.group(0)) - len(s.group(0).lstrip()) and s.group(0)[:len(s.group(0)) - len(s.group(0).lstrip())].count('\n'))
                if f.endswith('.h') and is_refl and 'UPROPERTY' not in st0 and '(' not in st and re.search(r'TObjectPtr<|\b[AU](?!nimNode)[A-Z]\w+\s*\*\s*\w+\s*(=|;)', st) and 'using' not in st and not re.match(r'(class|struct|enum)\b', st):
                    err(f, ln, f'UObjectポインタに UPROPERTY() が無い: {st[:70]}')
                if '=' in st and ('(' not in st or st.index('=') < st.index('(')): continue
                mm = re.search(r'(?:^|[\s*&>])(~?\w+)\s*\(', st)
                if not mm or '= 0' in st or '= default' in st or '= delete' in st or 'operator' in st: continue
                if re.match(r'(return|if|for|while|else|friend|using|typedef|static_assert)\b', st): continue
                nxt = flat[s.end() - 1:s.end()]
                pos = s.end()
                inline = body and re.search(re.escape(mm.group(1)) + r'\s*\((?:[^()]|\((?:[^()]|\([^()]*\))*\))*\)[^;{]*(?::[^;{]*)?\{', body)
                if inline: continue
                if 'BlueprintImplementableEvent' in st0: continue
                decls[(name, mm.group(1))] = (f, ln)
        if f.endswith('.cpp'):
            for m in re.finditer(r'\b(\w+)::(~?\w+)\s*\(', t): defs.add((m.group(1), m.group(2)))
            for m in re.finditer(r'^[\w<>:*&\s,]+?\b(\w+)::(~?\w+)\s*\([^;{]*\)[^;{]*\{', t, re.M):
                k = (m.group(1), m.group(2))
                if k[0].startswith(('ABasou', 'UBasou', 'FBasou')): defs.add(('DEF',) + k)
    real = {k[1:] for k in defs if k[0] == 'DEF'} | {k for k in defs if k[0] != 'DEF' and k[0] == k[1]}
    for k, (f, l) in decls.items():
        if k not in real and k[0].startswith(('ABasou', 'UBasou', 'FBasou')): err(f, l, f'宣言だけで中身が無い: {k[0]}::{k[1]}')

def check_text():
    up = json.loads(read(os.path.join(ROOT, 'Basou.uproject')))
    mods = [m['Name'] for m in up['Modules']]
    for m in mods:
        if not os.path.exists(os.path.join(ROOT, 'Source', m, m + '.Build.cs')): err('Basou.uproject', 1, f'モジュール {m} の Build.cs が無い')
    for f in glob.glob(ROOT + '/Config/*.ini'):
        sect = None
        for i, l in enumerate(read(f).split('\n'), 1):
            l = l.strip()
            if not l or l[0] in ';#': continue
            if l[0] == '[':
                if not l.endswith(']'): err(f, i, '見出しのかっこが閉じていない')
                sect = l
            elif not sect: err(f, i, '見出しの前に設定がある')
            elif '=' not in l: err(f, i, f'「名前=値」になっていない: {l}')
            elif l.count('(') != l.count(')') or l.count('"') % 2: err(f, i, 'かっこか引用符の数が合わない')
    data = [d for d in (os.path.join(ROOT, 'Content', 'Data'), os.path.join(ROOT, '..', 'data')) if glob.glob(d + '/*.json')]
    for d in data:
        for f in glob.glob(d + '/*.json'):
            try: json.loads(read(f))
            except ValueError as e: err(f, 1, f'JSONが壊れている: {e}')
    if not data: notes.append('data/*.json が見つからないのでデータの検査は省略')
    return data[0] if data else None

def check_assets():
    """C++ が呼ぶ素材の名前を、取り込みスクリプトが本当に作るか"""
    cpp = '\n'.join(strip(read(f), False) for f in glob.glob(SRC + '/*.cpp') + glob.glob(SRC + '/*.h'))
    helper = '\n'.join(read(f) for f in glob.glob(ROOT + '/Content/Python/*.py'))
    if not helper: notes.append('取り込みスクリプトがまだ無い'); return
    for m in sorted(set(re.findall(r'TEXT\("(M_\w+)"\)', cpp))):
        if m not in helper: err(SRC, 1, f'素材 {m} を取り込みスクリプトが作っていない')
    sfx = set(re.findall(r'(?:PlaySfx|PlayUi|LoadSfx|LoadSound)\(TEXT\("(\w+)"\)', cpp))
    for s in sorted(sfx):
        if not re.search(r"""['"]""" + s + r"""['"]""", helper): err(SRC, 1, f'音 {s} を取り込みスクリプトが作っていない')

def main():
    check_cpp(); check_text(); check_assets()
    for n in notes: print('メモ:', n)
    for e in errs: print('NG', e)
    print(f'静的チェック: 指摘 {len(errs)}件')
    return 1 if errs else 0
if __name__ == '__main__': sys.exit(main())
