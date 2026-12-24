#!/usr/bin/env python3
"""海の波と川の流れ（Source/Basou/BasouWaves.h）を、Web版の計算（src/world/hydro.js）と突き合わせる。

  python tests/test_waves.py

Unreal は要らない。C++ の組み立て道具（clang++ か g++）と Node.js が要る。無い物があれば、そう言って失敗にする
（黙って合格にはしない）。Web版が式や water.bin を変えたら、ここで食い違いが出る。
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
UE = os.path.dirname(HERE)
ROOT = os.path.dirname(UE)
# 合格の線。遊びの上では高さ 2cm・流速 5% まで許せるが、同じ式を写しただけなので、ずれは本来ほぼ 0。
# ゆるくすると「片方だけ数値を少し直した」を見逃すので、0.1mm・0.01% で見る
LIMITS = {'地面の高さ(m)': 1e-4, '水面の高さ(m)': 1e-4, '海の波の高さ(m)': 1e-4, '川の水面の高さ(m)': 1e-4, '川の流速(割合)': 1e-4, '海の流速(割合)': 1e-4, '波の位相': 1e-4, '泡・河口の混ざり': 1e-4, '位相': 1e-6}


def main():
    node = shutil.which('node')
    cxx = [c for c in ('clang++', 'g++') if shutil.which(c)]
    if not node or not cxx:
        print('突き合わせ: できません（%s がありません）' % ('Node.js' if not node else 'clang++ / g++'))
        return 1
    hm = json.load(open(os.path.join(ROOT, 'data', 'world.json'), encoding='utf-8'))['heightmap']
    bad = 0
    with tempfile.TemporaryDirectory() as tmp:
        ref = os.path.join(tmp, 'ref.bin')
        r = subprocess.run([node, os.path.join(HERE, 'waves_ref.mjs'), ROOT, ref], capture_output=True, text=True)
        if r.returncode:
            print('突き合わせ: Web版の計算を動かせませんでした\n' + r.stderr[-2000:])
            return 1
        info = json.loads(r.stdout)
        print('Web版の答え: %d点 × %d時刻（川 %s、海 %s）' % (info['points'], info['times'], '・'.join(info['rivers']), 'あり' if info['sea'] else 'なし'))
        for c in cxx:
            exe = os.path.join(tmp, 'check_' + c.strip('+'))
            r = subprocess.run([c, '-std=c++20', '-O2', '-Wall', '-Wextra', '-Wshadow', '-Werror', '-I', os.path.join(UE, 'Source', 'Basou'), os.path.join(HERE, 'waves_check.cpp'), '-o', exe], capture_output=True, text=True)
            if r.returncode:
                print('%s: 組み立てに失敗\n%s' % (c, r.stderr[-3000:]))
                bad += 1
                continue
            r = subprocess.run([exe, os.path.join(ROOT, 'data', 'heightmap.bin'), str(hm['size']), str(hm['cell']), repr(hm['min']), repr(hm['max']), os.path.join(ROOT, 'data', 'water.bin'), ref], capture_output=True, text=True)
            if r.returncode:
                print('%s: %s' % (c, r.stderr.strip()[-2000:] or '異常終了 %d' % r.returncode))
                bad += 1
                continue
            d = json.loads(r.stdout)
            print('%s: %d 回比べた（乾いた所 %d・川 %d・海 %d）' % (c, d['samples'], d['dry'], d['river'], d['sea']))
            for w in d['worst']:
                ng = not (w['max'] <= LIMITS[w['name']]) or w['n'] == 0
                bad += ng
                print('  %s %-14s 差の最大 %.3g（%d 回。x=%.1f z=%.1f t=%.2f）' % ('×' if ng else '○', w['name'], w['max'], w['n'], w['x'], w['z'], w['t']))
            # 水のあるなし・種類は、水際ちょうどの丸めの差だけを許す
            wrong = max(d['kindWrong'], d['haveWrong'])
            ng = wrong > d['samples'] * 1e-5 or min(d['river'], d['sea'], d['dry']) < 1000
            bad += ng
            print('  %s 水の種類の食い違い %d 回・有無の食い違い %d 回' % ('×' if ng else '○', d['kindWrong'], d['haveWrong']))
    print('突き合わせ: ' + ('合格' if not bad else '%d 件 不合格' % bad))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
