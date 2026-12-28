# -*- coding: utf-8 -*-
"""地面・水の絵を、UE が読める形（JPG・PNG）に作り直す。

  python3 ue5/tools/prep_tex.py          作る
  python3 ue5/tools/prep_tex.py --check  元の絵が変わっていないかだけ見る（変わっていたら終了コード1）

UE の村づくりは Python の標準機能だけで動かしたいので、画像の変換はここで先に済ませて ue5/Import/tex へ置いておく。
（この台本だけは Pillow と numpy が要る。遊ぶ人のパソコンで動かす必要は無い）

作る物
  gnd_col_00〜15.jpg  地面16種の色      ← assets/tex/ground_col.webp（4×4に並んだ1枚絵。番号 i は 列 i%4・行 i//4）
  gnd_nrm_00〜15.jpg  同じ並びの凹凸    ← assets/tex/ground_nrm.webp（赤緑=傾き 青=高さ）
  noise.png           色むら用の4種のゆらぎ     … src/world/noise3d.js の noise2D と同じ作り方
  wave.png foam.png   さざ波の傾きと高さ・泡    … src/world/aqua.js の waterTextures と同じ作り方
  signs.jpg           商店街の看板の絵          ← assets/tex/signs.webp
  sources.json        元の絵の指紋
"""
import hashlib
import io
import json
import math
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
REPO = os.path.dirname(os.path.dirname(HERE))
OUT = os.path.join(os.path.dirname(HERE), 'Import', 'tex')
SRC = {k: os.path.join(REPO, 'assets', 'tex', 'ground_%s.webp' % k) for k in ('col', 'nrm')}
SIGNS = os.path.join(REPO, 'assets', 'tex', 'signs.webp')
LAYERS = 16


def digest(p):
    with open(p, 'rb') as f:
        return hashlib.sha1(f.read()).hexdigest()


def stale():
    """元の絵と、作ってある絵がずれていれば理由を返す"""
    try:
        with open(os.path.join(OUT, 'sources.json'), encoding='utf-8') as f:
            old = json.load(f)
    except (OSError, ValueError):
        return 'まだ作っていません'
    for k, p in list(SRC.items()) + [('signs', SIGNS)]:
        if os.path.exists(p) and old.get(k) != digest(p):
            return 'assets/tex/%s が新しくなっています' % os.path.basename(p)
    for f in old.get('files', []):
        if not os.path.exists(os.path.join(OUT, f)):
            return '%s がありません' % f
    return ''


def main():
    import numpy as np
    from PIL import Image
    os.makedirs(OUT, exist_ok=True)
    files = []

    def save(name, im, **k):
        b = io.BytesIO()
        im.save(b, **k)
        with open(os.path.join(OUT, name), 'wb') as f:
            f.write(b.getvalue())
        files.append(name)
        return len(b.getvalue())
    size = 0
    for k, p in SRC.items():
        im = Image.open(p).convert('RGB')
        q = im.width // 4
        for i in range(LAYERS):
            t = im.crop(((i % 4) * q, (i // 4) * q, (i % 4 + 1) * q, (i // 4 + 1) * q))
            # 傾きの絵は色の間引き(4:2:0)をすると鈍るので、間引かない
            size += save('gnd_%s_%02d.jpg' % (k, i), t, format='JPEG', quality=84 if k == 'col' else 88, subsampling=2 if k == 'col' else 0, optimize=True)

    size += save('signs.jpg', Image.open(SIGNS).convert('RGB'), format='JPEG', quality=90, subsampling=0, optimize=True)

    def value(r, N, nx, ny, octaves, fall):
        o, amp, tot = np.zeros((N, N)), 1.0, 0.0
        for q in range(octaves):
            cx, cy = nx << q, ny << q
            g = r.random((cy, cx))
            u, v = np.arange(N) / N * cx, np.arange(N) / N * cy
            i, j = u.astype(int), v.astype(int)
            s, t = u - i, (v - j)[:, None]
            s, t = s * s * (3 - 2 * s), t * t * (3 - 2 * t)
            i1, j1 = (i + 1) % cx, (j + 1) % cy
            o += amp * ((g[j][:, i] * (1 - s) + g[j][:, i1] * s) * (1 - t) + (g[j1][:, i] * (1 - s) + g[j1][:, i1] * s) * t)
            tot, amp = tot + amp, amp * fall
        return o / tot
    r = np.random.default_rng(20)
    a = []
    for cells, octv in ((4, 5), (8, 5), (24, 3), (64, 2)):
        v = value(r, 256, cells, cells, octv, .55)
        a.append((v - v.min()) / (v.max() - v.min()) * 255)
    a[3] = np.maximum(a[3], 1)          # 4つ目(透明度の場所)が0だと、読み込むときに色を塗り替えられることがある
    size += save('noise.png', Image.fromarray(np.stack(a, -1).astype(np.uint8), 'RGBA'), format='PNG', optimize=True)

    N = 512
    r = np.random.default_rng(31)
    h, y, x = np.zeros((N, N)), *[g * 2 * math.pi / N for g in np.mgrid[0:N, 0:N]]
    for _ in range(90):
        f, an = 2 + int(r.random() ** 1.9 * 60), r.random() * 6.2832
        fx, fy = round(math.cos(an) * f), round(math.sin(an) * f)
        h += np.sin(fx * x + fy * y + r.random() * 6.2832) / (math.hypot(fx, fy) + 2.5) ** 1.12
    q = h / math.sqrt((h * h).mean())
    H = q + .16 * q * q
    dx, dy = np.roll(H, -1, 1) - np.roll(H, 1, 1), np.roll(H, -1, 0) - np.roll(H, 1, 0)
    k = .24 / math.sqrt((dx * dx).mean())
    c8 = lambda v: np.clip(v, 0, 255).astype(np.uint8)
    size += save('wave.png', Image.fromarray(np.stack([c8(127.5 + dx * k * 127), c8(127.5 + dy * k * 127), c8(127.5 + H * 42)], -1), 'RGB'), format='PNG', optimize=True)

    def cell(c):
        P = r.random((c, c, 2))
        g = np.arange(N) / N * c
        i = g.astype(int)
        d = []
        for n in (-1, 0, 1):
            for m in (-1, 0, 1):
                w = P[(i + n) % c][:, (i + m) % c]
                d.append((i + m + w[..., 0] - g) ** 2 + ((i + n)[:, None] + w[..., 1] - g[:, None]) ** 2)
        d = np.sort(np.stack(d), 0)
        return np.sqrt(d[1]) - np.sqrt(d[0])

    def sm(a_, b, v):
        t = np.clip((v - a_) / (b - a_), 0, 1)
        return t * t * (3 - 2 * t)
    r0, r1, g0 = 1 - sm(.02, .34, cell(9)), 1 - sm(.02, .36, cell(23)), 1 - sm(.05, .6, cell(58)) * .8
    con = lambda v: np.clip((v - .5) * 1.9 + .5, 0, 1)
    F = [np.minimum(1, r0 * .75 + r1 * .55 * (.4 + .6 * r0) + r1 * .2), g0, con(value(r, N, 5, 5, 4, .6)), np.maximum(con(value(r, N, 22, 3, 4, .6)), 1 / 255)]
    size += save('foam.png', Image.fromarray(c8(np.stack(F, -1) * 255.0), 'RGBA'), format='PNG', optimize=True)
    with open(os.path.join(OUT, 'sources.json'), 'w', encoding='utf-8') as f:
        json.dump(dict({k: digest(p) for k, p in SRC.items()}, signs=digest(SIGNS), files=files), f, indent=1)
    print('%d 枚・合計 %.1f MB を %s に作りました' % (len(files), size / 1e6, OUT))


if __name__ == '__main__':
    if '--check' in sys.argv:
        s = stale()
        print(s or '元の絵と合っています')
        sys.exit(1 if s else 0)
    main()
