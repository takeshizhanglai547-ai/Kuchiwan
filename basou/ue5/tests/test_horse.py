#!/usr/bin/env python3
"""馬の歩き方（Source/Basou/BasouHorse.h）を、Web版の計算（src/player/vehicles.js の _horse）と突き合わせる。

  python tests/test_horse.py

Unreal は要らない。clang++ か g++ と Node.js が要る。無ければ、そう言って失敗にする。
合格の線（埋まり・蹄の上がり・滑り）は Web版の試験 tests/a_horse.test.mjs と同じ。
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


def main():
    node, cxx = shutil.which('node'), [c for c in ('clang++', 'g++') if shutil.which(c)]
    if not node or not cxx:
        print('馬の突き合わせ: できません（%s がありません）' % ('Node.js' if not node else 'clang++ / g++'))
        return 1
    r = subprocess.run([node, os.path.join(HERE, 'horse_ref.mjs'), ROOT], capture_output=True, text=True)
    if r.returncode:
        print('馬の突き合わせ: Web版の計算を動かせませんでした\n' + r.stderr[-2000:])
        return 1
    bad = 0
    with tempfile.TemporaryDirectory() as tmp:
        for c in cxx:
            exe = os.path.join(tmp, 'horse_' + c.strip('+'))
            b = subprocess.run([c, '-std=c++20', '-O2', '-Wall', '-Wextra', '-Wshadow', '-Werror', '-I', os.path.join(UE, 'Source', 'Basou'), os.path.join(HERE, 'horse_check.cpp'), '-o', exe], capture_output=True, text=True)
            if b.returncode:
                print('%s: 組み立てに失敗\n%s' % (c, b.stderr[-3000:]))
                bad += 1
                continue
            q = subprocess.run([exe], input=r.stdout, capture_output=True, text=True)
            if q.returncode:
                print('%s: 異常終了 %d' % (c, q.returncode))
                bad += 1
                continue
            d = json.loads(q.stdout)
            ng = not d['worst'] < 1e-6
            bad += ng
            print('%s: %s Web版との差の最大 %.3g' % (c, '×' if ng else '○', d['worst']))
            for x in d['rows']:
                if x['v'] < 1.5:
                    continue
                ng = not (x['low'] > -.035 and x['high'] > .08 and x['slip'] < x['v'] * .12)
                bad += ng
                print('  %s %4.1f m/s 埋まり %.3f・蹄の上がり %.3f・滑り %.2f m/s' % ('×' if ng else '○', x['v'], x['low'], x['high'], x['slip']))
    print('馬の突き合わせ: ' + ('失敗 %d' % bad if bad else '合格'))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
