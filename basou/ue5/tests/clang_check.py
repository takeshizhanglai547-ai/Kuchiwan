#!/usr/bin/env python3
"""偽ヘッダー(tests/stubs)を使って、全C++ファイルを clang で構文検査する。
*.generated.h は UnrealHeaderTool と同じ「行番号つきマクロ」方式で作るので、GENERATED_BODY の置き忘れや include 忘れも見つかる。
本物のUE5.9でのビルドの代わりにはならない。"""
import glob, os, re, shutil, subprocess, sys, tempfile
from concurrent.futures import ThreadPoolExecutor
HERE = os.path.dirname(os.path.abspath(__file__))
SRC = os.path.join(HERE, '..', 'Source', 'Basou')

def generated(tmp):
    for h in glob.glob(SRC + '/*.h'):
        t = open(h, encoding='utf8').read()
        base = os.path.basename(h)[:-2]
        if f'{base}.generated.h' not in t: continue
        out = ['#undef CURRENT_FILE_ID', f'#define CURRENT_FILE_ID FID_{base}']
        lines = t.split('\n')
        cur = None
        for i, l in enumerate(lines, 1):
            m = re.match(r'\s*(class|struct)\s+(?:BASOU_API\s+)?(\w+)\s*(?:final\s*)?(?::\s*public\s+(\w+))?', l)
            if m and not l.rstrip().endswith(';'): cur = m
            if re.match(r'\s*GENERATED_BODY\(', l):
                if not cur: sys.exit(f'{h}:{i}: GENERATED_BODY の前にクラスがない')
                k, n, b = cur.groups()
                body = f'public: using ThisClass = {n}; ' + (f'using Super = {b}; ' if b else '')
                if k == 'class': body += f'static UClass* StaticClass(); {n}({n}&&) = delete; {n}(const {n}&) = delete; private:'
                out.append(f'#define FID_{base}_{i}_GENERATED_BODY {body}')
        # UHT と同じく、UFUNCTION を持つクラスは前方宣言される
        out.append('')
        open(os.path.join(tmp, base + '.generated.h'), 'w').write('\n'.join(out))

def main():
    if not shutil.which('clang++'): print('clang++ が無いので省略'); return 0
    tmp = tempfile.mkdtemp(prefix='basou_gen_')
    generated(tmp)
    files = [a for a in sys.argv[1:]] or sorted(glob.glob(SRC + '/*.cpp'))
    def run(f):
        r = subprocess.run(['clang++', '-std=c++20', '-fsyntax-only', '-ferror-limit=0', '-Wall', '-Wextra', '-Wshadow-all', '-Wno-unused-parameter', '-Wno-undefined-var-template', '-Wno-undefined-inline', '-Wno-undefined-internal', 
                            '-I', tmp, '-I', SRC, '-isystem', os.path.join(HERE, 'stubs'), f], capture_output=True, text=True)
        return f, r.returncode, r.stderr
    bad = 0
    with ThreadPoolExecutor(2) as ex:
        for f, c, e in ex.map(run, files):
            # 「中身のない偽テンプレートをローカル型で使った」という指摘だけは、偽ヘッダーの都合なので数えない
            hits = [l for l in e.split('\n') if re.search(r'(error|warning): ', l) and 'does not have linkage' not in l]
            if hits: bad += 1; print('\n'.join(hits))
    shutil.rmtree(tmp)
    print(f'clang 構文検査: {len(files)}ファイル中 {bad}ファイルに指摘')
    return 1 if bad else 0
sys.exit(main())
