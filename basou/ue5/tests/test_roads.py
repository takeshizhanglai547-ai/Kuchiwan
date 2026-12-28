#!/usr/bin/env python3
"""道の網（Source/Basou/BasouRoads.h）を、Web版の網（src/world/graph.js の roadGraph）と突き合わせる。

  python tests/test_roads.py

Unreal は要らない。clang++ か g++ と Node.js が要る。無ければ、そう言って失敗にする。
見ること: 交差点の場所とつながりが同じ／間引いた線が元の道から 0.5m より離れない／道のりの長さが同じ。
"""
import heapq
import json
import math
import os
import shutil
import subprocess
import sys
import tempfile

HERE = os.path.dirname(os.path.abspath(__file__))
UE = os.path.dirname(HERE)
ROOT = os.path.dirname(UE)


def near(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    t = max(0, min(1, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / (dx * dx + dz * dz or 1e-9)))
    return math.hypot(a[0] + dx * t - p[0], a[1] + dz * t - p[1]), (a[0] + dx * t, a[1] + dz * t)


def net(cxx, roads, tmp):
    """→ (交差点の数, 点, 区間)"""
    exe = os.path.join(tmp, 'roads_' + cxx.strip('+'))
    b = subprocess.run([cxx, '-std=c++20', '-O2', '-Wall', '-Wextra', '-Wshadow', '-Werror', '-I', os.path.join(UE, 'Source', 'Basou'), os.path.join(HERE, 'roads_check.cpp'), '-o', exe], capture_output=True, text=True)
    if b.returncode:
        raise SystemExit('%s: 組み立てに失敗\n%s' % (cxx, b.stderr[-3000:]))
    text = '%d\n' % len(roads) + ''.join('%d\n' % len(r) + ''.join('%r %r %r\n' % tuple(p) for p in r) for r in roads)
    q = subprocess.run([exe], input=text, capture_output=True, text=True)
    if q.returncode:
        raise SystemExit('%s: 動かせませんでした' % cxx)
    v = q.stdout.split('\n')
    j, n, m = map(int, v[0].split())
    return j, [tuple(map(float, s.split())) for s in v[1:1 + n]], [tuple(map(int, s.split())) for s in v[1 + n:1 + n + m]]


def path(nodes, segs, a, b):
    """BasouData.cpp の FBasouRoadGraph::Path と同じ手順 → 点の列（両端の、道から外れた所は除く）"""
    def nearest(p):
        return min((near(p, nodes[s[0]], nodes[s[1]]) + (i,) for i, s in enumerate(segs)), key=lambda q: q[0])
    (_, pa, ea), (_, pb, eb) = nearest(a), nearest(b)
    if ea == eb:
        return [pa, pb]
    link = {}
    for x, y, _ in segs:
        l = math.dist(nodes[x], nodes[y])
        link.setdefault(x, []).append((y, l))
        link.setdefault(y, []).append((x, l))
    dist, prev, q = {}, {}, [(math.dist(pa, nodes[k]), k, -1) for k in segs[ea][:2]]
    heapq.heapify(q)
    while q:
        d, k, p = heapq.heappop(q)
        if k in dist:
            continue
        dist[k], prev[k] = d, p
        for o, l in link[k]:
            if o not in dist:
                heapq.heappush(q, (d + l, o, k))
    k = min(segs[eb][:2], key=lambda e: dist.get(e, 1e9) + math.dist(pb, nodes[e]))
    if k not in dist:
        return None
    out = [pb]
    while k >= 0:
        out.append(nodes[k])
        k = prev[k]
    return (out + [pa])[::-1]


def main():
    node, cxx = shutil.which('node'), [c for c in ('clang++', 'g++') if shutil.which(c)]
    if not node or not cxx:
        print('道の突き合わせ: できません（%s がありません）' % ('Node.js' if not node else 'clang++ / g++'))
        return 1
    r = subprocess.run([node, os.path.join(HERE, 'roads_ref.mjs'), ROOT], capture_output=True, text=True, encoding='utf-8')
    if r.returncode:
        print('道の突き合わせ: Web版の計算を動かせませんでした\n' + r.stderr[-2000:])
        return 1
    J, bad = json.loads(r.stdout), 0

    def ok(good, text):
        nonlocal bad
        bad += not good
        print('  %s %s' % ('○' if good else '×', text))
    with tempfile.TemporaryDirectory() as tmp:
        for c in cxx:
            n, nodes, segs = net(c, J['roads'], tmp)
            print('%s: 交差点と端 %d・点 %d・区間 %d' % (c, n, len(nodes), len(segs)))
            ok(n == len(J['nodes']) and all(math.dist(p, q) < 1e-5 for p, q in zip(nodes, J['nodes'])), '交差点の場所が Web版と同じ')
            link, got = {}, []      # 途中の点をたどり、交差点どうしのつながりに直す
            for i, s in enumerate(segs):
                for k in s[:2]:
                    link.setdefault(k, []).append(i)
            for i, s in enumerate(segs):
                for k, o in (s[:2], s[1::-1]):
                    if k < n:
                        e = i
                        while o >= n:
                            e = next(q for q in link[o] if q != e)
                            o = segs[e][0] if segs[e][1] == o else segs[e][1]
                        if (k, i) <= (o, e):
                            got.append((min(k, o), max(k, o), s[2]))
            ok(sorted(got) == sorted(tuple(e) for e in J['edges'] if e[0] != e[1]), 'つながり %d 本が Web版と同じ' % len(got))
            far = max(min(near((p[0], p[2]), nodes[s[0]], nodes[s[1]])[0] for s in segs if s[2] == i) for i, q in enumerate(J['roads']) for p in q)
            ok(far < .5, '間引いた線と元の道のずれ 最大 %.2fm' % far)
            worst, lost = 0, 0
            for a, b, l in J['trips']:
                p = path(nodes, segs, a, b)
                if p is None:
                    lost += 1
                    continue
                worst = max(worst, abs(sum(math.dist(x, y) for x, y in zip(p, p[1:])) - l) - .02 * l)
            ok(not lost and worst < 12, '道のり %d 通り: 行けない所 %d・長さの差（2%%を除く） 最大 %.1fm' % (len(J['trips']), lost, worst))
    print('道の突き合わせ: ' + ('不合格' if bad else '合格'))
    return 1 if bad else 0


if __name__ == '__main__':
    sys.exit(main())
