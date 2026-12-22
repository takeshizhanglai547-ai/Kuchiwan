#!/usr/bin/env python
"""題字「婆走」を自前の筆画データから描く（既存フォントの輪郭は使っていない）。
   python make_logo.py OUT.webp [preview.png]   要 numpy scipy pillow"""
import sys, numpy as np
from scipy.spatial import cKDTree
from scipy.ndimage import gaussian_filter, zoom
from PIL import Image
W, H = 3150, 1130
rng = np.random.default_rng(82)
# 1画 = (点列[(x,y,太さ)], 乾き0..1)
def ofs(st, dx, dy=0, k=1.0): return [([(x*k+dx, y*k+dy, w) for x, y, w in p], d) for p, d in st]
BA = [
 ([(120,95,16),(185,130,50),(235,205,44),(238,232,8)], .05),
 ([(40,275,12),(110,305,46),(168,365,40),(172,388,8)], .05),
 ([(70,600,46),(120,560,42),(190,470,20),(232,395,5)], .25),
 ([(318,175,30),(420,190,36),(600,160,34),(770,128,42),(812,150,50),(770,215,28),(706,280,5)], .2),
 ([(352,170,34),(350,290,34),(318,420,30),(236,560,6)], .3),
 ([(520,8,18),(556,60,44),(550,170,38),(548,300,36)], .1),
 ([(392,318,24),(520,318,32),(672,284,42),(676,320,40),(590,440,32),(470,528,18),(372,574,4)], .25),
 ([(420,352,14),(540,428,34),(690,505,54),(828,538,48),(880,528,6)], .3),
 ([(478,560,22),(500,592,46),(430,716,40),(362,806,36),(420,846,34),(590,905,44),(740,985,58),(778,1035,20)], .2),
 ([(690,668,40),(646,776,38),(520,902,30),(330,1000,20),(176,1040,4)], .35),
 ([(20,726,20),(90,742,48),(320,712,34),(640,672,36),(880,640,58),(990,664,34)], .3),
]
SO = [
 ([(250,240,20),(330,248,42),(520,214,34),(720,176,50),(780,190,20)], .2),
 ([(478,20,18),(520,70,54),(512,200,42),(505,330,40),(500,452,38)], .15),
 ([(70,490,20),(150,498,54),(420,456,38),(700,410,42),(900,384,64),(968,410,26)], .25),
 ([(520,450,36),(516,560,40),(512,700,38),(505,850,34)], .1),
 ([(520,640,26),(640,622,40),(770,596,52),(812,612,16)], .2),
 ([(300,560,20),(322,610,48),(286,750,40),(190,900,28),(30,1050,5)], .35),
 # 最終画: 払いがそのままタイヤ痕になる
 ([(262,790,16),(352,850,40),(520,934,56),(760,986,72),(1040,996,84),(1400,982,86),(1760,958,74),(2050,930,40)], 1.0),
]
def smooth(p, n=700):
    p = np.array(p, float); q = np.vstack([2*p[0]-p[1], p, 2*p[-1]-p[-2]]); out = []
    m = len(p)-1
    for i in range(m):
        t = np.linspace(0, 1, n//m, endpoint=False)[:, None]; a, b, c, d = q[i:i+4]
        out.append(.5*((2*b)+(c-a)*t+(2*a-5*b+4*c-d)*t**2+(3*b-a-3*c+d)*t**3))
    return np.vstack(out+[p[-1:]])
def noise2(w, h, sx, sy):
    n = gaussian_filter(rng.standard_normal((h, w)), (sy, sx), mode='wrap'); return n/n.std()
img = np.zeros((H, W), np.float32)
grain = noise2(W, H, 1.2, 1.2); blot = noise2(W//4, H//4, 5, 5); blot = zoom(blot, 4, order=1); blot = np.pad(blot, ((0, H-blot.shape[0]), (0, W-blot.shape[1])), mode='edge')
def stroke(pts, dry):
    P = smooth(pts); xy, wd = P[:, :2], np.maximum(2, P[:, 2]*1.02)
    seg = np.r_[0, np.cumsum(np.hypot(*np.diff(xy, axis=0).T))]; L = seg[-1]
    tan = np.gradient(xy, axis=0); tan /= np.linalg.norm(tan, axis=1)[:, None]+1e-9
    m = wd.max()*1.4; x0, y0 = np.floor(np.maximum(0, xy.min(0)-m)).astype(int); x1, y1 = np.ceil(np.minimum([W, H], xy.max(0)+m)).astype(int)
    gx, gy = np.meshgrid(np.arange(x0, x1), np.arange(y0, y1)); d, i = cKDTree(xy).query(np.c_[gx.ravel(), gy.ravel()], workers=1)
    dx = np.c_[gx.ravel(), gy.ravel()]-xy[i]; side = tan[i, 0]*dx[:, 1]-tan[i, 1]*dx[:, 0]
    o = np.sign(side)*d/wd[i]; s = seg[i]
    # 毛筋: 横断方向に細かく、進行方向に長い雑音
    B = noise2(260, 120, 0, 0); B = gaussian_filter(B, (.55, 14)); B /= B.std()
    ui = np.clip(((o+1.2)/2.4*119), 0, 119).astype(int); vi = np.clip(s/2600*259+8, 0, 259).astype(int)
    f = s/L; streak = B[ui, vi]
    k = dry*np.clip((f-.3)/.7, 0, 1)**1.1*3.5
    ink = 2.25-k+streak*(.25+.75*np.clip(k, 0, 1))
    if dry < .9: ink = 2.6-dry*7.5*np.clip((f-.55)/.45, 0, 1)**1.6+streak*.95*np.clip((f-.4)*2, 0, 1)
    edge = 1+.045*blot[y0:y1, x0:x1].ravel()+.008*grain[y0:y1, x0:x1].ravel()
    body = np.clip((edge-np.abs(o))*wd[i]/1.6, 0, 1); a = body*np.clip(ink*1.6, 0, 1)*((f < .992) if dry > .9 else 1)
    v = img[y0:y1, x0:x1]; np.maximum(v, a.reshape(v.shape).astype(np.float32), out=v)
for p, d in ofs(BA, 60, 30)+ofs(SO, 1040, 30): stroke(p, d)
# 飛沫
yy, xx = np.mgrid[0:H, 0:W]
for _ in range(46):
    x = rng.uniform(1500, 3080); y = 1010+rng.normal(0, 46)-(x-1500)*.03; r = abs(rng.normal(0, 3))+1.2; e = rng.uniform(1.2, 2.4)
    X0, X1, Y0, Y1 = [int(v) for v in (max(0, x-40), min(W, x+40), max(0, y-16), min(H, y+16))]
    img[Y0:Y1, X0:X1] = np.maximum(img[Y0:Y1, X0:X1], np.clip(r-np.hypot((xx[Y0:Y1, X0:X1]-x)/e, yy[Y0:Y1, X0:X1]-y), 0, 1))
im = Image.fromarray((np.clip(img, 0, 1)*255).astype('uint8')).resize((1400, round(1400*H/W)), Image.LANCZOS)
out = Image.new('RGBA', im.size, (255, 255, 255, 0)); out.putalpha(im); out.save(sys.argv[1], 'WEBP', quality=40, alpha_quality=55, method=6)
if len(sys.argv) > 2:
    bg = Image.new('RGB', im.size, '#efe4cf'); bg.paste(Image.new('RGB', im.size, '#17130f'), mask=im); bg.save(sys.argv[2])
