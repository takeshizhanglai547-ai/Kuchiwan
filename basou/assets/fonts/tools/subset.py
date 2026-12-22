#!/usr/bin/env python
"""画面で使う字だけのフォントを作る。文言が増えたら再実行:
   python assets/fonts/tools/subset.py --src DIR(@fontsourceを入れたnode_modules) [--pylib DIR(fonttools,brotli)]
   npm i @fontsource/noto-sans-jp @fontsource/yuji-boku ; pip install fonttools brotli"""
import sys, re, json, glob, os, argparse
ap = argparse.ArgumentParser(); ap.add_argument('--src', required=True); ap.add_argument('--pylib'); a = ap.parse_args()
if a.pylib: sys.path.insert(0, a.pylib)
from fontTools.ttLib import TTFont
from fontTools import subset
R = os.path.abspath(os.path.join(os.path.dirname(__file__), '../../..'))
read = lambda p: open(p, encoding='utf8').read()
def strip(js): return re.sub(r'(?m)(^|\s)//.*$', '', re.sub(r'/\*[\s\S]*?\*/', '', js))
js = {f: strip(read(f)) for f in sorted(glob.glob(R+'/src/**/*.js', recursive=True))}
data = {f: read(f) for f in sorted(glob.glob(R+'/data/*.json')) if os.path.getsize(f) < 3e6}
KANA = ''.join(chr(c) for c in list(range(0x3041, 0x3097))+list(range(0x30a1, 0x30fd)))
ASCII = ''.join(chr(c) for c in range(0x20, 0x7f))
EXTRA = '　、。・「」『』（）！？…―ー〜～：／％￥＋−×→←↑↓○●◎△▲▼▽■□★☆♪々〆〒０１２３４５６７８９時分秒円年月日曜火水木金土点回人台枚本個匹頭歳'
text = set(KANA+ASCII+EXTRA+''.join(js.values())+''.join(data.values())+read(R+'/index.html'))
text = {c for c in text if c == ' ' or ord(c) > 0x20}
# 筆文字: display.js の定数＋任務・店・拠点・活動の題名
disp = set(KANA+'0123456789！？・ー、。「」々'+read(R+'/src/ui/display.js')) if os.path.exists(R+'/src/ui/display.js') else set(KANA)
def titles(o):
    if isinstance(o, dict):
        for k, v in o.items():
            if k in ('title', 'chapter') and isinstance(v, str): disp.update(v)
            else: titles(v)
    elif isinstance(o, list): [titles(v) for v in o]
for f, t in data.items():
    if re.search(r'(missions|activities)\.json$', f): titles(json.loads(t))
disp = {c for c in disp if ord(c) > 0x20}
JOBS = [('black', 'noto-sans-jp/files/noto-sans-jp-japanese-900-normal.woff2', 'noto-sans-jp/files/noto-sans-jp-latin-900-normal.woff2', text),
        ('bold', 'noto-sans-jp/files/noto-sans-jp-japanese-700-normal.woff2', None, text), ('brush', 'yuji-boku/files/yuji-boku-japanese-400-normal.woff2', None, disp)]
total = 0; report = {}
for name, path, _, chars in JOBS:
    o = subset.Options(); o.flavor = 'woff2'; o.layout_features = ['palt', 'kern']; o.hinting = False; o.desubroutinize = False; o.name_IDs = [0, 1, 2, 13, 14]; o.notdef_outline = True
    f = TTFont(f'{a.src}/@fontsource/{path}'); cmap = f.getBestCmap(); miss = [c for c in chars if ord(c) not in cmap]
    s = subset.Subsetter(o); s.populate(unicodes=[ord(c) for c in chars]); s.subset(f); f.flavor = 'woff2'; out = f'{R}/assets/fonts/{name}.woff2'; f.save(out)
    n = os.path.getsize(out); total += n; report[name] = {'glyphs': len(chars)-len(miss), 'bytes': n, 'missing': ''.join(sorted(miss))}; print(name, report[name])
print('total', total)
if total > 475000: print('WARNING: 予算超過 (フォント0.5MB - 題字)'); sys.exit(1)
