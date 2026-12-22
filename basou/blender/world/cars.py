"""乗り物。前=+Z、原点=接地中心。運転席は日本式の右ハンドル(=モデルの-X側)。"""
from arch import *
BUILDERS = {}
def B(id, *tags):
    def d(f): BUILDERS[id] = (f, tags); return f
    return d
BLK = (.13, .13, .14); GRY = (.42, .43, .45); RUB = (.09, .09, .095); CHR = (.86, .87, .88); SEATC = (.24, .25, .28)
def pl(m, *a, c=BLK, mat='M_plastic', **k): m.box(*a, mat=mat, c=c, **k)
def interp(keys): Z = [k[0] for k in keys]; Y = [k[1] for k in keys]; o = np.argsort(Z); Z = np.array(Z)[o]; Y = np.array(Y)[o]; return lambda z: float(np.interp(z, Z, Y))
def shell(m, z0, z1, top, belt, wid, wr, sill, mid, wheels, side=(), ws=None, rs=None, extra=(), paint=None, er=.28, ex=.10, ey=.10, inner=True, dz=.35, mat='M_paint', r5=(.90, .93, .955, .60, .992), rend=None, glasscol=(.55, .62, .62), wellx=.42):
    """車体ロフト。z0=後端 z1=前端。戻り値: ring(z)→行の点列(x>=0側)"""
    T, Bf, Wf = interp(top), interp(belt), interp(wid); rer = rend or er
    zs = {z0, z0 + .12 * rer, z0 + .4 * rer, z0 + rer, z1, z1 - .12 * er, z1 - .4 * er, z1 - er, *extra}; hard = set(zs)
    for a, b in list(side) + [q for q in (ws, rs) if q]: hard |= {a, b}
    for zw, rw, Ra in wheels: hard |= {zw + Ra * math.cos(q) for q in np.linspace(0, PI, 9)}
    hard |= {k[0] for k in top if z0 < k[0] < z1}; zs = sorted(hard); o = [zs[0]]
    for z in zs[1:]:
        if z - o[-1] < .022: continue
        n = int((z - o[-1]) / dz); o += [o[-1] + (z - o[-1]) * (i + 1) / (n + 1) for i in range(n)]; o.append(z)
    zs = o; roof = max(k[1] for k in top)
    def ring(z):
        t, b, w = T(z), Bf(z), Wf(z); gh = max(0, min(1, (t - b) / max(.01, roof - b))); a = sill
        for zw, rw, Ra in wheels:
            if abs(z - zw) < Ra: a = max(a, rw + math.sqrt(max(0, Ra * Ra - (z - zw) ** 2)))
        a = min(a, b - .12); wt = w * .86 * (1 - gh) + wr * gh
        R = [(w * .955, a), (w * .99, max(sill + .1, min(a + .035, b - .09))), (w, max(mid, min(a + .07, b - .06))), (w * .975, b), (wt, b + (t - b) * r5[0]), (wt * r5[1], b + (t - b) * r5[2]), (wt * r5[3], b + (t - b) * r5[4]), (0, t)]
        for d, e in ((z - z0, rer), (z1 - z, er)):
            if d < e: k = math.sqrt(max(0, 1 - (1 - d / e) ** 2)); yc = (sill + max(b, .5 * (b + t))) * .5; R = [(x * (1 - ex * (1 - k)), yc + (y - yc) * (1 - ey * (1 - k))) for x, y in R]
        return R
    G = [ring(z) for z in zs]; g = m.gid(); nr = 8; paint = paint or (lambda r, z: WHITE); inn = []
    isin = lambda iv, a, b: iv and a >= iv[0] - 1e-4 and b <= iv[1] + 1e-4
    for i in range(len(zs) - 1):
        a, b = zs[i], zs[i + 1]
        for r in range(nr - 1):
            gl = (r == 3 and any(isin(s, a, b) for s in side)) or (r in (5, 6) and (isin(ws, a, b) or isin(rs, a, b)))
            q = [(G[i][r][0], G[i][r][1], a), (G[i + 1][r][0], G[i + 1][r][1], b), (G[i + 1][r + 1][0], G[i + 1][r + 1][1], b), (G[i][r + 1][0], G[i][r + 1][1], a)]
            # 外向き(+X側): 前へ進むz、上へ進む行 → 反時計は逆順
            for s in (1, -1):
                Q = [(s * x, y, z) for x, y, z in q]; Q = Q[::-1] if s > 0 else Q
                if r == nr - 2 and False: continue
                if gl: m.plain(Q, 'M_carglass', WHITE, g)
                else:
                    pc = paint(r, (a + b) / 2); m.plain(Q, 'M_enamel' if len(pc) > 3 else mat, pc[:3], g)
                    if inner and r >= 2 and (max(G[i][7][1] - Bf(a), G[i + 1][7][1] - Bf(b)) > .22): m.plain([(x * .985, y - .012, z) for x, y, z in Q[::-1]], 'M_plastic', (.2, .2, .21))
    for i, s in ((0, -1), (len(zs) - 1, 1)):
        P = [(x, y, zs[i]) for x, y in G[i]]; F = P + [(-x, y, z) for x, y, z in P[-2::-1]]; k = 3
        lo = [p for p in F if True]; m.plain(F if s < 0 else F[::-1], mat, paint(8, zs[i])) if False else None
        for r in range(nr - 1):   # 前後面: 行ごとの横帯
            q = [(-G[i][r][0], G[i][r][1], zs[i]), (G[i][r][0], G[i][r][1], zs[i]), (G[i][r + 1][0], G[i][r + 1][1], zs[i]), (-G[i][r + 1][0], G[i][r + 1][1], zs[i])]
            if r == nr - 2: q = q[:3]
            pc = paint(r, zs[i]); m.plain(q if s > 0 else q[::-1], 'M_enamel' if len(pc) > 3 else mat, pc[:3], g)
    # ホイールハウス
    for zw, rw, Ra in wheels:
        w = Wf(zw) * .955; n = 8; A = [zw + (Ra + .0) * math.cos(q) for q in np.linspace(0, PI, n + 1)]; Y = [rw + Ra * math.sin(q) for q in np.linspace(0, PI, n + 1)]
        for s in (1, -1):
            for j in range(n): q = [(s * w, Y[j], A[j]), (s * w, Y[j + 1], A[j + 1]), (s * wellx * w, Y[j + 1], A[j + 1]), (s * wellx * w, Y[j], A[j])]; m.plain(q if s < 0 else q[::-1], 'M_plastic', (.05, .05, .055))
            q = [(s * wellx * w, y, z) for y, z in zip(Y, A)]; m.plain(q[::-1] if s < 0 else q, 'M_plastic', (.04, .04, .045))
    zz = sorted([z0 + .1] + sum([[zw - Ra, zw + Ra] for zw, rw, Ra in wheels], []) + [z1 - .1]); w = Wf(0) * .93
    for i in range(len(zz) - 1): ww = (w if 0 < i < len(zz) - 2 else w * .84) if i % 2 == 0 else w * wellx; m.box(0, sill + .03, (zz[i] + zz[i + 1]) / 2, ww * 2, .1, zz[i + 1] - zz[i], mat='M_plastic', c=(.06, .06, .065))
    m.ring_ = ring; m.body_tree = tree(m); return ring
def tree(m):
    vs = []; fs = []
    for f in m.cur.faces: k = len(vs); vs += [Vector(q) for q in f[0]]; fs.append(tuple(range(k, k + len(f[0]))))
    return BVHTree.FromPolygons(vs, fs)
def seam(m, pts, w=.009, off=.003, c=(.04, .04, .045), mat='M_plastic', both=True):
    """面に沿う細線。pts=(x,y,z)列(+X側)"""
    for s in ((1, -1) if both else (1,)):
        P = [V(s * p[0], p[1], p[2]) for p in pts]; 
        for i in range(len(P) - 1):
            d = P[i + 1] - P[i]; h = m.body_tree.find_nearest(Vector((P[i] + P[i + 1]) / 2)); n = V(*h[1]) if h[1] else V(s, 0, 0)
            if n[0] * s < 0 and abs(n[0]) > .2: n = -n
            if abs(n[0]) <= .2 and n[1] < 0: n = -n
            t = unit(np.cross(d, n)) * w / 2; a, b = P[i] + n * off, P[i + 1] + n * off; m.plain([a + t, a - t, b - t, b + t] if np.dot(np.cross(-2 * t, d), n) > 0 else [a - t, a + t, b + t, b - t], mat, c)
def rowline(m, z, r0, r1, n=1): R = m.ring_(z); return [(R[r][0], R[r][1], z) for r in range(r0, r1 + 1)]
def lampf(m, cell, cx, cy, w, h, ax='+z', nx=4, ny=2, flip=False, c=(.07, .07, .075), g=.022):
    """灯火: 黒い縁取り+レンズ+下まぶたの影"""
    proj(m, None, cx, cy - .004, w + g * 2, h + g * 2, ax, nx, ny, off=.004, col=c); proj(m, cell, cx, cy, w, h, ax, nx, ny, off=.011, flip=flip, mat='M_lamp')
def beltline(m, za, zb, row, n=8): return [(*m.ring_(z)[row], z) for z in np.linspace(za, zb, n)]
def proj(m, cell, cx, cy, w, h, ax='+z', nx=3, ny=2, off=.006, mat='M_detail', c=None, flip=False, ell=False, col=None):
    """車体へデカールを投影。ax=投影方向の外向き法線。cx=面を正面に見た右方向の座標ではなく世界座標(x or z)"""
    sg = 1 if ax[0] == '+' else -1; a = ax[1]; T = m.body_tree
    def P(u, v):
        s = cx + (u - .5) * w * (sg if a == 'z' else -sg); y = cy + (v - .5) * h; o = Vector((s, y, sg * 12)) if a == 'z' else Vector((sg * 6, y, s)); d = Vector((0, 0, -sg)) if a == 'z' else Vector((-sg, 0, 0)); h_ = T.ray_cast(o, d); 
        if h_[0] is None: q = T.find_nearest(Vector((s, y, sg * 2.0)) if a == 'z' else Vector((sg * .9, y, s)))[0]; return V(*q) - V(*d) * off
        return V(*h_[0]) - V(*d) * off
    if ell:
        n = 16; ct = P(.5, .5); rg = [(.5 + .5 * math.cos(q), .5 + .5 * math.sin(q)) for q in np.arange(n) * 2 * PI / n]; pp = [P(*q) for q in rg]
        for i in range(n): m.cellpoly([ct, pp[i], pp[(i + 1) % n]], cell, [(.5, .5), rg[i], rg[(i + 1) % n]], mat=mat, c=c)
        return
    g = [[P(i / nx, j / ny) for i in range(nx + 1)] for j in range(ny + 1)]
    for j in range(ny):
        for i in range(nx):
            q = (g[j][i], g[j][i + 1], g[j + 1][i + 1], g[j + 1][i]); u0, u1 = i / nx, (i + 1) / nx
            if flip: m.cellpoly(q, cell, [(1 - u0, j / ny), (1 - u1, j / ny), (1 - u1, (j + 1) / ny), (1 - u0, (j + 1) / ny)], mat=mat, c=c)
            elif cell: m.cellq(*q, cell, sub=(u0, j / ny, u1, (j + 1) / ny), mat=mat, c=c)
            else: m.plain(q, mat, col or BLK)
def wheel(m, name, x, y, z, r, w, cell='hub', rim=.62, lugs=0, n=18, rimc=None, dbl=False):
    with m.part(name, (x, y, z), dict(wheel=1, radius=round(r, 3)), ao=False):
        s = 1 if x > 0 else -1 if x < 0 else 0
        with m.at(x, y, z):
            h = w / 2; prof = [(r * rim, -h * .9), (r * .9, -h), (r * .975, -h * .82), (r, -h * .5), (r, h * .5), (r * .975, h * .82), (r * .9, h), (r * rim, h * .9)]; g = m.gid(); prev = None
            for rr, xx in prof:
                rg = [(xx, rr * math.cos(q), rr * math.sin(q)) for q in np.arange(n) * 2 * PI / n]
                if prev: m.ring(prev, rg, mat='M_tire', c=RUB, smooth=g)
                prev = rg
            for sd in ((1, -1)):
                rg = [(sd * h * .88, r * rim * math.cos(q), r * rim * math.sin(q)) for q in np.arange(n) * 2 * PI / n]; ri = [(sd * h * .62, r * rim * .93 * math.cos(q), r * rim * .93 * math.sin(q)) for q in np.arange(n) * 2 * PI / n]
                if sd > 0: m.ring(rg, ri, mat='M_metal', c=rimc or CHR)
                else: m.ring(ri, rg, mat='M_metal', c=rimc or CHR)
                uv = [(.5 + .5 * math.cos(q) * sd * -1, .5 + .5 * math.sin(q)) for q in np.arange(n) * 2 * PI / n]; ri2 = [(p[0], p[1], p[2]) for p in ri]; Q = [(p[2], p[1]) for p in ri2]; mx = r * rim * .93; uv = [(.5 + .49 * a / mx * -sd, .5 + .49 * b / mx) for a, b in Q]; F = ri2 if sd > 0 else ri2[::-1]; m.cellpoly(F, cell, uv if sd > 0 else uv[::-1], c=rimc)
            if lugs:
                for i in range(lugs):
                    q = 2 * PI * i / lugs
                    for sd in (1, -1):
                        with m.at(0, 0, 0, rx=q + (PI / lugs if sd > 0 else 0)): m.box(sd * h * .48, r * 1.0, 0, h * 1.0, r * .085, r * .1, mat='M_tire', c=RUB, ry=sd * .6, skip='-y')
def swheel(m, x, y, z, tilt, r=.19, c=BLK):
    with m.part('STEER', (x, y, z), dict(steer=1, tilt=round(tilt, 3)), ao=False):
        with m.at(x, y, z, 0, tilt): m.tube([(r * math.cos(q), 0, r * math.sin(q)) for q in np.arange(14) * 2 * PI / 14], .014, 5, mat='M_plastic', c=c, closed=True); m.box(0, -.01, 0, .1, .03, .08, mat='M_plastic', c=c); [m.box(a * r * .5, -.005, .0, r, .015, .03, mat='M_plastic', c=c, ry=b) for a, b in ((1, 0), (-1, 0))]; m.box(0, -.005, -r * .5, .03, .015, r, mat='M_plastic', c=c); m.tube([(0, 0, 0), (0, -.35, 0)], .02, 6, mat='M_plastic', c=c)
def seat(m, x, y, z, w=.5, c=SEATC, back=.62, head=True, d=.48):
    pl(m, x, y + .06, z, w, .13, d, c=c, bev=.04); pl(m, x, y + .1 + back / 2, z - d * .5 - .02, w, back, .13, c=c, rx=-.16, bev=.04)
    if head: pl(m, x, y + back + .2, z - d * .5 - .13, w * .5, .16, .09, c=c, bev=.03)
def SEAT(m, i, x, y, z, **k): m.EMP(f'SEAT_{i}', x, y, z, seat=i, **k)
def LAMPS(m, hx, hy, hz, tx, ty, tz):
    for s, n in ((1, 'L'), (-1, 'R')): m.EMP('LIGHT_HEAD_' + n, s * hx, hy, hz); m.EMP('LIGHT_TAIL_' + n, s * tx, ty, tz, PI)
def plate(m, y, zf, zr, n=0, off=.01):
    m.box(0, y[0], zf + off, .33, .165, .012, mat='M_plastic', c=(.8, .8, .8)); m.cellq((-.165, y[0] - .082, zf + off + .008), (.165, y[0] - .082, zf + off + .008), (.165, y[0] + .082, zf + off + .008), (-.165, y[0] + .082, zf + off + .008), f'plate{n}'); m.box(0, y[1], zr - off, .33, .165, .012, mat='M_plastic', c=(.8, .8, .8)); m.cellq((.165, y[1] - .082, zr - off - .008), (-.165, y[1] - .082, zr - off - .008), (-.165, y[1] + .082, zr - off - .008), (.165, y[1] + .082, zr - off - .008), f'plate{n}')
def mirrors(m, x, y, z, c=BLK, mat='M_plastic', sz=(.16, .13)):
    for s in (1, -1): m.box(s * (x + .09), y, z, sz[0], sz[1], .08, mat=mat, c=c, bev=.025); m.box(s * (x + .0), y - .05, z + .01, .08, .035, .04, mat='M_plastic', c=BLK); m.plain([(s * (x + .09) - .065, y - .05, z - .042), (s * (x + .09) - .065, y + .05, z - .042), (s * (x + .09) + .065, y + .05, z - .042), (s * (x + .09) + .065, y - .05, z - .042)], 'M_metal', (.8, .85, .9))
def lodcar(m, z0, z1, w, sill, belt, roof, cab, c=WHITE, wheels=(), glass=(.12, .15, .17), low=None):
    """低精細: 箱車体+暗色窓帯+車輪"""
    with m.lod1():
        m.bx(-w, w, sill, belt, z0, z1, mat='M_paint', c=low or c, bev=.05); a, b, ta, tb = cab; W, Wt = w * .96, w * .8; A = [(-W, belt, b), (W, belt, b), (W, belt, a), (-W, belt, a)]; B_ = [(-Wt, roof, tb), (Wt, roof, tb), (Wt, roof, ta), (-Wt, roof, ta)]
        for i in range(4): j = (i + 1) % 4; m.plain([A[i], A[j], B_[j], B_[i]], 'M_plastic', glass)
        m.plain(B_, 'M_paint', c); m.plain([(x, y + .03, z) for x, y, z in B_], 'M_paint', c)
        for x, y, z, r, ww in wheels: m.tube([(x - ww / 2, y, z), (x + ww / 2, y, z)], r, 10, mat='M_tire', c=RUB, capc='hub' if False else None)
def cab_interior(m, x, y, z, dash_z, dash_y, w, steer=True, seats=((-.36,), (.36,)), belt=1.0):
    for i, (sx,) in enumerate(seats): seat(m, sx, y, z, .48)
    pl(m, 0, dash_y - .11, dash_z + .08, w * 1.84, .24, .34, c=(.17, .17, .18), bev=.05); m.cellq((seats[0][0] - .16, dash_y - .1, dash_z - .1), (seats[0][0] + .16, dash_y - .1, dash_z - .1), (seats[0][0] + .16, dash_y + .015, dash_z - .06), (seats[0][0] - .16, dash_y + .015, dash_z - .06), 'gauge') if False else None; pl(m, 0, y - .06, z + .2, w * 1.8, .08, 1.3, c=(.1, .1, .1))
    if steer: swheel(m, seats[0][0], dash_y + .02, dash_z - .24, .95 - PI / 2 + PI * .0 + .55 if False else -.95, .185)
def sedan_core(m, L=4.45, w=.85, paint=None, roof=1.43, lamp='lamp_rect', tail='lamp_tail_h', plate_n=1, hub='hub', wb=(1.32, -1.28)):
    z1, z0 = L / 2, -L / 2; r = .315; ring = shell(m, z0, z1, [(z0, .92), (z0 + .12, .97), (-1.42, 1.0), (-.92, 1.36), (-.55, roof), (.0, roof), (.28, roof - .025), (.98, 1.0), (1.55, .92), (z1 - .1, .77), (z1, .72)], [(z0, .86), (-1.3, .93), (.95, .90), (1.6, .84), (z1, .67)], [(z0, w * .90), (z0 + .5, w * .985), (0, w), (1.4, w * .985), (z1 - .25, w * .91), (z1, w * .84)], .60, .19, .56, [(wb[0], r, r + .055), (wb[1], r, r + .055)], side=[(-1.16, -.30), (-.22, .80)], ws=(.28, .98), rs=(-1.42, -.92), extra=(-1.16, .8), paint=paint)
    cab_interior(m, 0, .42, -.02, .72, .88, w * .86); pl(m, 0, .47, -.86, 1.25, .15, .5, c=SEATC, bev=.05); pl(m, 0, .78, -1.14, 1.25, .6, .13, c=SEATC, rx=-.2, bev=.05)
    for z in (-.26,): seam(m, rowline(m, z, 0, 3), .01)
    seam(m, rowline(m, .83, 1, 3), .009); seam(m, rowline(m, -1.0, 2, 3), .009); seam(m, beltline(m, -1.0, .83, 1, 6), .007)
    for a, b in ((-1.16, -.30), (-.22, .80)): seam(m, beltline(m, a, b, 3, 5), .022, .004); seam(m, beltline(m, a, b, 4, 6), .022, .004); seam(m, rowline(m, a, 3, 4), .02, .004); seam(m, rowline(m, b, 3, 4), .02, .004)
    seam(m, [(x, ring(1.0)[7][1] - .0 - (x / .75) ** 2 * .03, 1.0) for x in (0, .3, .55, .72)], .03, .006)
    for z in (-.12, -.95): [m.box(s * (ring(z)[3][0] + .006), .80, z, .025, .035, .17, mat='M_metal', c=CHR, bev=.008) for s in (1, -1)]
    for s in (1, -1): lampf(m, lamp, s * .53, .625, .40, .135, '+z', 4, 2, flip=s > 0); lampf(m, tail, s * .52, .755, .46, .14, '-z', 4, 2, flip=s < 0, g=.016)
    proj(m, 'grille', 0, .60, .62, .12, '+z', 4, 1); proj(m, 'mesh', 0, .33, .95, .11, '+z', 4, 1, c=(.7, .7, .7)); proj(m, None, 0, .27, 1.4, .05, '-z', 4, 1, col=BLK); seam(m, [(ring(z)[2][0] * 1.0, .545, z) for z in np.linspace(-.85, .85, 3)], .03, .005, BLK)
    plate(m, (.43, .58), z1, z0, plate_n); mirrors(m, w * .93, .95, .72, c=(paint(3, 0) if paint else WHITE), mat='M_paint'); m.tube([(.45, .23, z0 + .15), (.45, .23, z0 - .03)], .03, 8, mat='M_metal', c=CHR); [m.box(sx, .985 + .03, 1.06, .5, .012, .02, mat='M_plastic', c=BLK, ry=.12) for sx in (-.3, .28)]
    for i, (x, z) in enumerate(((.725, wb[0]), (-.725, wb[0]), (.725, wb[1]), (-.725, wb[1]))): wheel(m, 'WHEEL_' + ('FL', 'FR', 'RL', 'RR')[i], x, r, z, r, .19, hub)
    SEAT(m, 0, -.36, .50, -.02); SEAT(m, 1, .36, .50, -.02); SEAT(m, 2, .36, .5, -.85); SEAT(m, 3, -.36, .5, -.85); LAMPS(m, .56, .635, z1, .55, .75, z0); m.COL(-w, w, .19, .92, z0, z1); m.COL(-w * .85, w * .85, .92, roof, -1.1, .7)
    lodcar(m, z0, z1, w, .2, .9, roof, (-1.42, .98, -.75, .2), c=paint(3, 0) if paint else WHITE, low=paint(1, 0) if paint else None, wheels=[(x, r, z, r, .19) for x in (.745, -.745) for z in wb])
@B('sedan', 'car')
def sedan(m): m.tintc = '#c9ccce'; sedan_core(m)
@B('patrol', 'car', 'police')
def patrol(m):
    BK = (.045, .045, .05); pt = lambda r, z: BK if r <= 2 else (.93, .94, .95); sedan_core(m, paint=pt, plate_n=2)
    for s in ('+x', '-x'): proj(m, 'sg_police', -.12, .70, 1.25, .2, s, 5, 2, off=.007)
    proj(m, 'sg_police_w', 0, .86, .7, .12, '-z', 3, 1, off=.008); y = 1.45
    m.box(0, y + .015, -.1, 1.12, .045, .2, mat='M_plastic', c=BLK)
    with m.part('SIREN', (0, y + .08, -.1), dict(siren=1), ao=False): 
        for s in (1, -1): m.box(s * .36, y + .09, -.1, .42, .12, .24, mat='M_lamp', cells={k: 'siren' for k in ('+x', '-x', '+y', '+z', '-z')}, skip='-y')
        m.box(0, y + .085, -.1, .28, .1, .2, mat='M_plastic', c=(.8, .81, .82), bev=.02)
    m.tube([(.45, 1.42, -.75), (.45, 1.95, -.95)], .006, 4, mat='M_plastic', c=BLK); m.box(0, 1.02, .8, .3, .06, .1, mat='M_lamp', cells={'+z': 'siren'})
@B('sports', 'car')
def sports(m):
    m.tintc = '#b8101a'
    L, w = 4.45, .95; z1, z0 = L / 2, -L / 2; r = .345; R = WHITE; pt = lambda r_, z: R; m.sharp = 55
    ring = shell(m, z0, z1, [(z0, .80), (z0 + .1, .88), (-1.75, .92), (-1.2, 1.0), (-.55, 1.15), (-.25, 1.17), (.02, 1.15), (.92, .80), (1.5, .70), (z1 - .12, .52), (z1, .47)], [(z0, .74), (-1.45, .85), (-.6, .80), (.7, .73), (1.4, .72), (1.9, .56), (z1, .40)], [(z0, w * .88), (-1.35, w * 1.0), (-.3, w * .94), (.4, w * .945), (1.35, w * .99), (z1 - .3, w * .9), (z1, w * .72)], .56, .13, .47, [(1.36, .33, .385), (-1.32, r, .40)], side=[(-.62, .62)], ws=(.02, .92), rs=(-1.2, -.55), paint=pt, er=.36, ex=.12, ey=.14, rend=.22)
    cab_interior(m, 0, .22, -.25, .52, .70, w * .82, seats=((-.4,), (.4,))); seam(m, rowline(m, .68, 1, 3), .009); seam(m, rowline(m, -.62, 1, 3), .009); seam(m, beltline(m, -.62, .68, 1, 5), .008); seam(m, beltline(m, -.62, .62, 3, 6), .02, .004); seam(m, beltline(m, -.62, .62, 4, 8), .02, .004); seam(m, rowline(m, -.62, 3, 4), .02, .004); seam(m, [(x, ring(.93)[7][1] - (x / .8) ** 2 * .04, .93) for x in (0, .3, .55, .74)], .03, .006)
    for s in (1, -1): proj(m, 'lamp_led', s * .56, .545, .36, .10, '+z', 5, 2, flip=s < 0, mat='M_lamp'); proj(m, 'lamp_tail_h', s * .56, .72, .44, .085, '-z', 4, 1, flip=s < 0, mat='M_lamp'); proj(m, None, -.98, .62, .5, .2, ('+' if s > 0 else '-') + 'x', 4, 2, col=(.03, .03, .035)); m.tube([(s * .35, .25, z0 + .1), (s * .35, .25, z0 - .02)], .05, 10, mat='M_metal', c=CHR); m.box(s * .6, .98, z0 + .24, .05, .2, .12, mat='M_paint', c=R)
    proj(m, 'mesh', 0, .27, 1.1, .16, '+z', 5, 2, c=(.6, .6, .6)); proj(m, 'mesh', 0, .32, 1.3, .2, '-z', 5, 2, c=(.6, .6, .6)); m.box(0, 1.09, z0 + .22, 1.66, .035, .3, mat='M_paint', c=R, rx=-.1, bev=.01); [m.box(s * .84, 1.1, z0 + .22, .03, .16, .32, mat='M_paint', c=R) for s in (1, -1)]; pl(m, 0, .125, z1 - .16, 1.35, .03, .3); [pl(m, s * .93, .15, 0, .08, .06, 1.6) for s in (1, -1)]; plate(m, (.36, .52), z1, z0, 2, .012); mirrors(m, w * .88, .84, .52, R, 'M_paint')
    for i, (x, z, rr, ww) in enumerate(((.82, 1.36, .33, .23), (-.82, 1.36, .33, .23), (.80, -1.32, r, .29), (-.80, -1.32, r, .29))): wheel(m, 'WHEEL_' + ('FL', 'FR', 'RL', 'RR')[i], x, rr, z, rr, ww, 'alloy', .74, n=22)
    SEAT(m, 0, -.4, .3, -.25); SEAT(m, 1, .4, .3, -.25); LAMPS(m, .56, .545, z1 - .1, .56, .72, z0); m.COL(-w, w, .13, .8, z0, z1); m.COL(-w * .75, w * .75, .8, 1.17, -1.1, .5); lodcar(m, z0, z1, w * .97, .14, .76, 1.16, (-1.3, .92, -.55, .0), c=R, wheels=[(x, .33, z, .33, .25) for x in (.82, -.82) for z in (1.36, -1.32)])
@B('keivan', 'car')
def keivan(m):
    L, w = 3.4, .735; z1, z0 = L / 2, -L / 2; r = .275; H = 1.87; m.sharp = 48; W = (1, 1, 1)
    ring = shell(m, z0, z1, [(z0, H - .1), (z0 + .1, H - .02), (-.6, H), (.62, H - .01), (.92, H - .06), (1.46, 1.06), (z1 - .04, .97), (z1, .9)], [(z0, 1.03), (1.3, 1.0), (z1, .84)], [(z0, w * .95), (z0 + .3, w), (1.1, w), (z1 - .15, w * .96), (z1, w * .9)], .665, .2, .6, [(1.12, r, .33), (-1.05, r, .33)], side=[(-1.58, -.92), (-.84, .06), (.16, 1.2)], ws=(.92, 1.46), paint=lambda r_, z: (.86, .83, .77) if r_ <= 0 else W, er=.12, ex=.06, ey=.03, r5=(.93, .93, .965, .6, .995))
    cab_interior(m, 0, .62, .45, 1.13, 1.0, w * .9, seats=((-.34,), (.34,))); pl(m, 0, .5, -.7, 1.3, .1, 1.9, c=(.2, .2, .2)); seam(m, rowline(m, .11, 0, 4), .01); seam(m, rowline(m, 1.2, 2, 3), .009); seam(m, rowline(m, -.88, 1, 4), .01); seam(m, beltline(m, -.88, .8, 1, 5), .008); seam(m, [(ring(-.8)[2][0], .93, z) for z in (-1.6, -.9)], .02, .004)
    for a, b in ((-1.58, -.92), (-.84, .06), (.16, 1.2)): seam(m, beltline(m, a, b, 3, 4), .025, .004); seam(m, beltline(m, a, b, 4, 6), .025, .004); seam(m, rowline(m, a, 3, 4), .02, .004); seam(m, rowline(m, b, 3, 4), .02, .004)
    for s in (1, -1): lampf(m, 'lamp_rect', s * .5, .74, .27, .17, '+z', 3, 2, flip=s > 0); lampf(m, 'lamp_tail', s * .58, .88, .11, .32, '-z', 1, 2, g=.014); m.box(s * (w + .005), .9, .22, .025, .035, .14, mat='M_plastic', c=BLK); m.box(s * (w + .005), .9, -.76, .025, .035, .14, mat='M_plastic', c=BLK)
    proj(m, None, 0, 1.42, 1.12, .52, '-z', 3, 2, col=(.07, .085, .09), mat='M_paint'); proj(m, 'grille', 0, .74, .5, .1, '+z', 2, 1); pl(m, 0, .36, z1 + .0, 1.36, .2, .08, c=(.78, .78, .76), bev=.02); pl(m, 0, .36, z0, 1.36, .2, .08, c=(.78, .78, .76), bev=.02); proj(m, None, 0, 1.13, .3, .03, '-z', 1, 1, col=BLK); proj(m, 'sg_van', -.4, .80, .85, .21, '+x', 3, 1); proj(m, 'sg_van', -.4, .80, .85, .21, '-x', 3, 1); plate(m, (.38, .66), z1 + .045, z0 - .005, 0); mirrors(m, w * .98, 1.12, 1.18)
    for i, (x, z) in enumerate(((.63, 1.12), (-.63, 1.12), (.63, -1.05), (-.63, -1.05))): wheel(m, 'WHEEL_' + ('FL', 'FR', 'RL', 'RR')[i], x, r, z, r, .145, 'hub', .6)
    [m.box(sx, 1.09, 1.485, .45, .012, .02, mat='M_plastic', c=BLK, ry=.1) for sx in (-.3, .22)]; SEAT(m, 0, -.34, .7, .45); SEAT(m, 1, .34, .7, .45); LAMPS(m, .5, .74, z1, .58, .88, z0); m.COL(-w, w, .2, H, z0, 1.3); m.COL(-w, w, .2, 1.0, 1.3, z1); lodcar(m, z0, z1, w, .2, 1.02, H, (z0 + .02, 1.46, z0 + .05, .92), c=W, wheels=[(x, r, z, r, .15) for x in (.65, -.65) for z in (1.12, -1.05)])
@B('keitora', 'car')
def keitora(m):
    L, w = 3.4, .735; z1, z0 = L / 2, -L / 2; r = .275; H = 1.78; W = (1, 1, 1); zb = .42; m.sharp = 48
    ring = shell(m, zb, z1, [(zb, H - .05), (zb + .06, H - .01), (.8, H), (.98, H - .06), (1.48, 1.04), (z1 - .04, .95), (z1, .88)], [(zb, .99), (1.3, .98), (z1, .82)], [(zb, w), (1.1, w), (z1 - .15, w * .96), (z1, w * .9)], .66, .22, .6, [(1.14, r, .33)], side=[(.52, 1.24)], ws=(.98, 1.48), paint=lambda r_, z: (.80, .765, .69) if r_ <= 0 else (.93, .92, .885) if r_ <= 1 else W, er=.12, ex=.06, ey=.03, rend=.05, r5=(.93, .93, .965, .6, .995))
    cab_interior(m, 0, .6, .82, 1.2, .98, w * .9, seats=((-.34,), (.34,))); seam(m, rowline(m, .49, 1, 4), .01); seam(m, rowline(m, 1.26, 2, 3), .009); seam(m, beltline(m, .49, .8, 1, 3), .008); seam(m, beltline(m, .52, 1.24, 3, 4), .025, .004); seam(m, beltline(m, .52, 1.24, 4, 5), .025, .004); seam(m, rowline(m, .52, 3, 4), .02, .004); proj(m, None, 0, 1.36, 1.05, .44, '-z', 3, 1, col=(.07, .085, .09), mat='M_paint')
    for s in (1, -1): lampf(m, 'lamp_rect', s * .5, .72, .27, .17, '+z', 3, 2, flip=s > 0); m.box(s * (w + .005), .88, .58, .025, .035, .14, mat='M_plastic', c=BLK)
    proj(m, None, 0, .72, .62, .115, '+z', 3, 1, off=.004, col=(.10, .10, .105)); [proj(m, None, 0, .695 + i * .025, .58, .008, '+z', 3, 1, off=.010, col=(.33, .33, .34)) for i in range(3)]; [m.box(sx, 1.075, 1.505, .46, .013, .02, mat='M_plastic', c=BLK, ry=.1) for sx in (-.3, .22)]; proj(m, None, 0, 1.012, 1.16, .035, '+z', 5, 1, off=.004, col=(.09, .09, .095)); [m.box(s * (w + .002), .60, 1.42, .015, .04, .08, mat='M_lamp', cells={'+x': 'lamp_amber', '-x': 'lamp_amber'}) for s in (1, -1)]; m.box(-(w + .003), .70, .60, .012, .13, .13, mat='M_paint', c=(.86, .86, .85), bev=.004); seam(m, rowline(m, .49, 1, 2), .02, .005, (.35, .33, .29)); pl(m, 0, .36, z1, 1.36, .2, .08, c=(.25, .25, .26), bev=.02); plate(m, (.38, .42), z1 + .045, z0 + .02, 0)
    # 荷台: 床+鳥居+あおり
    b1 = .37; fy = .66; m.box(0, fy, (z0 + b1) / 2, 2 * w, .06, b1 - z0, mat='M_paint', c=(.6, .62, .6)); [m.box(0, fy + .034, z0 + .1 + i * .13, 2 * w - .1, .012, .05, mat='M_plastic', c=(.42, .44, .43), skip='-y') for i in range(16)]
    hb = .29
    for s in (1, -1): m.box(s * (w - .02), fy + hb / 2, (z0 + b1) / 2, .035, hb, b1 - z0, mat='M_paint', c=W); m.box(s * (w - .02), fy + hb, (z0 + b1) / 2, .055, .04, b1 - z0, mat='M_paint', c=W, bev=.01); [m.box(s * (w + .008), fy + .13, z0 + .25 + i * .55, .03, .24, .035, mat='M_paint', c=(.8, .81, .8)) for i in range(4)]; m.tube([(s * .6, .5, .3), (s * .6, .5, z0 + .1)], .035, 4, mat='M_plastic', c=(.08, .08, .08))
    m.box(0, fy + hb / 2, z0 + .02, 2 * w - .05, hb, .035, mat='M_paint', c=W); m.box(0, fy + hb, z0 + .02, 2 * w - .05, .04, .055, mat='M_paint', c=W, bev=.01); [m.box(s * .55, fy + .1, z0 - .012, .06, .14, .03, mat='M_paint', c=(.7, .7, .7)) for s in (1, -1)]
    for s in (1, -1): m.tube([(s * .66, fy, b1 - .03), (s * .66, 1.6, b1 - .03)], .025, 6, mat='M_paint', c=W)
    [m.tube([(-.66, y, b1 - .03), (.66, y, b1 - .03)], .022, 6, mat='M_paint', c=W) for y in (.95, 1.28, 1.6)]
    for s in (1, -1): m.box(s * .56, .52, z0 + .02, .26, .11, .05, mat='M_lamp', cells={'-z': 'lamp_tail_h'}); m.box(s * .65, .18, -1.38, .17, .3, .012, mat='M_plastic', c=RUB)
    pl(m, 0, .42, -.6, .5, .12, 2.0, c=(.07, .07, .07)); m.box(.5, .42, -.35, .3, .25, .4, mat='M_plastic', c=(.1, .1, .1)); mirrors(m, w * .98, 1.1, 1.22)
    for i, (x, z) in enumerate(((.63, 1.14), (-.63, 1.14), (.65, -.86), (-.65, -.86))): wheel(m, 'WHEEL_' + ('FL', 'FR', 'RL', 'RR')[i], x, r, z, r, .145, 'hub', .6)
    for s in (1, -1): m.box(s * .655, .60, -.86, .17, .02, .66, mat='M_plastic', c=(.06, .06, .06))
    SEAT(m, 0, -.34, .68, .78); SEAT(m, 1, .34, .68, .78); SEAT(m, 2, 0, fy + .04, -.6); m.EMP('CARGO', 0, fy + .04, -.65); LAMPS(m, .5, .72, z1, .56, .52, z0); m.COL(-w, w, .22, H, zb, z1 - .2); m.COL(-w, w, .3, fy + .03, z0, zb); [m.COL(s * w - .02, s * w + .02, fy, fy + hb, z0, zb) for s in (1, -1)]; m.COL(-w, w, fy, fy + hb, z0, z0 + .04)
    lodcar(m, zb, z1, w, .22, 1.0, H, (zb + .02, 1.48, zb + .04, .98), c=W, wheels=[(x, r, z, r, .15) for x in (.65, -.65) for z in (1.14, -.86)])
    with m.lod1(): m.bx(-w, w, .5, fy + .03, z0, zb, mat='M_paint', c=(.6, .62, .6)); [m.bx(s * w - .02, s * w + .02, fy, fy + hb, z0, zb, mat='M_paint', c=W) for s in (1, -1)]; m.bx(-w, w, fy, fy + hb, z0, z0 + .04, mat='M_paint', c=W)
@B('garbage', 'car', 'truck')
def garbage(m):
    L, w = 5.9, .97; z1, z0 = L / 2, -L / 2; r = .37; H = 2.25; W = (.90, .91, .9); BL = WHITE; m.tintc = '#7fb5c4'; zb = 1.35; m.sharp = 48
    ring = shell(m, zb, z1, [(zb, H - .06), (zb + .06, H), (2.35, H), (2.55, H - .07), (2.84, 1.32), (z1 - .04, 1.2), (z1, 1.12)], [(zb, 1.25), (2.6, 1.24), (z1, 1.06)], [(zb, w), (2.5, w), (z1 - .15, w * .97), (z1, w * .92)], .88, .38, .8, [(2.05, r, .45)], side=[(1.5, 2.55)], ws=(2.55, 2.84), paint=lambda r_, z: BL if r_ <= 1 else (*W, 0), er=.12, ex=.05, ey=.03, rend=.05, r5=(.94, .93, .97, .6, .995))
    cab_interior(m, 0, .95, 1.85, 2.5, 1.3, w * .9, seats=((-.5,), (.45,))); seam(m, rowline(m, 1.45, 0, 4), .012); seam(m, beltline(m, 1.5, 2.55, 3, 4), .03, .004); seam(m, beltline(m, 1.5, 2.55, 4, 5), .03, .004); seam(m, rowline(m, 1.5, 3, 4), .025, .004); seam(m, rowline(m, 2.58, 2, 3), .012)
    for s in (1, -1): proj(m, 'lamp_rect', s * .7, .78, .3, .2, '+z', 3, 2, flip=s > 0, mat='M_lamp'); m.box(s * (w + .02), 1.12, 1.62, .03, .04, .18, mat='M_plastic', c=BLK)
    proj(m, 'grille', 0, .92, .9, .16, '+z', 3, 1); pl(m, 0, .48, z1, 1.8, .26, .1, c=(.85, .85, .83), bev=.03); plate(m, (.48, .47), z1 + .05, -2.93, 3); mirrors(m, w * 1.0, 1.6, 2.6, sz=(.18, .32))
    # パッカー車体
    zf, zr = 1.15, -2.25; P = [(-w, .72), (w, .72), (w * 1.02, 1.0), (w, 2.18), (w * .86, 2.36), (-w * .86, 2.36), (-w, 2.18), (-w * 1.02, 1.0)]; m.extr(P, zr, zf, mat='M_paint', c=BL); [m.box(s * w * 1.02, 1.5, z, .04, 1.5, .07, mat='M_paint', c=tuple(v * .9 for v in BL)) for s in (1, -1) for z in np.linspace(zf - .1, zr + .1, 6)]
    for s in (1, -1):
        with m.at(s * (w * 1.03), 1.62, -.5, s * PI / 2): m.cellq((-1.05, -.2, .025), (1.05, -.2, .025), (1.05, .2, .025), (-1.05, .2, .025), 'sg_garbage')
    # 後部ホッパー
    Q = [(zr, .55), (zr - .55, .5), (zr - .95, .85), (zr - .98, 1.15), (zr - .55, 2.28), (zr, 2.36)]; m.extr([(z, y) for z, y in Q][::-1], -w * .96, w * .96, mat='M_enamel', c=W, axis='x'); m.quad if False else None; q = [(.78, .95, zr - .975), (-.78, .95, zr - .975), (-.78, 1.62, zr - .82), (.78, 1.62, zr - .82)]; m.plain([(x, y, z - .012) for x, y, z in q], 'M_plastic', (.035, .035, .035)); m.cellq((.9, .62, zr - .74), (-.9, .62, zr - .74), (-.9, .78, zr - .9), (.9, .78, zr - .9), 'hazard'); [m.tube([(s * .9, .95, zr - 1.0), (s * .9, 1.75, zr - .82)], .025, 6, mat='M_metal', c=CHR) for s in (1, -1)]; [m.box(s * .84, .56, zr - .6, .2, .12, .05, mat='M_lamp', cells={'-z': 'lamp_tail_h'}, rx=.0) for s in (1, -1)]; m.box(0, .47, zr - .55, 1.7, .1, .24, mat='M_metal', c=(.5, .5, .52)); m.tube([(-.3, 2.36, .9), (-.3, 2.46, .9)], .09, 8, mat='M_lamp', cell='lamp_amber'); m.bx(-.45, .45, .5, .72, zr, 1.4, mat='M_plastic', c=(.07, .07, .07)); [m.box(s * .8, .55, .55, .3, .35, .9, mat='M_plastic', c=(.12, .12, .12)) for s in (1, -1)]
    for i, (x, z, ww) in enumerate(((.83, 2.05, .2), (-.83, 2.05, .2), (.76, -1.35, .38), (-.76, -1.35, .38))): wheel(m, 'WHEEL_' + ('FL', 'FR', 'RL', 'RR')[i], x, r, z, r, ww, 'hub', .58)
    SEAT(m, 0, -.5, 1.04, 1.85); SEAT(m, 1, .45, 1.04, 1.85); LAMPS(m, .7, .78, z1, .84, .56, zr - .65); m.EMP('CARGO', 0, 1.2, zr - 1.0); m.COL(-w, w, .4, H, zb, z1 - .1); m.COL(-w, w, .5, 2.36, zr - .9, zf); lodcar(m, zb, z1, w, .4, 1.25, H, (zb + .02, 2.84, zb + .03, 2.55), c=W, low=BL, wheels=[(x, r, z, r, .25) for x in (.83, -.83) for z in (2.05, -1.35)])
    with m.lod1(): m.bx(-w, w, .6, 2.36, zr, zf, mat='M_paint', c=BL); m.bx(-w * .95, w * .95, .55, 2.0, zr - .8, zr, mat='M_enamel', c=W)
@B('bus', 'car', 'truck')
def bus(m):
    L, w = 8.2, 1.04; z1, z0 = L / 2, -L / 2; r = .4; H = 2.72; W = WHITE; m.tintc = '#e8e2cd'; RD = (.74, .2, .12); m.sharp = 48
    pt = lambda r_, z: (*RD, 0) if r_ == 1 or r_ == 0 else W
    ring = shell(m, z0, z1, [(z0, H - .14), (z0 + .08, H - .02), (0, H), (3.55, H), (3.75, H - .1), (z1 - .1, 1.3), (z1, 1.18)], [(z0, 1.28), (z1 - .3, 1.26), (z1, 1.12)], [(z0, w * .97), (z0 + .3, w), (3.6, w), (z1 - .15, w * .97), (z1, w * .92)], .95, .34, .82, [(2.35, r, .48), (-1.75, r, .48)], side=[(-3.9, -2.75), (-2.67, -1.5), (-1.42, -.25), (-.17, 1.0), (1.08, 2.25), (2.9, 3.72)], ws=(3.75, z1 - .1), paint=pt, er=.12, ex=.05, ey=.03, r5=(.90, .93, .96, .6, .995), wellx=.5)
    for i, (a, b) in enumerate([(-3.9, -2.75), (-2.67, -1.5), (-1.42, -.25), (-.17, 1.0), (1.08, 2.25), (2.9, 3.72)]): seam(m, beltline(m, a, b, 3, 2), .03, .004); seam(m, beltline(m, a, b, 4, 2), .03, .004); seam(m, rowline(m, a, 3, 4), .03, .004); seam(m, rowline(m, b, 3, 4), .03, .004)
    # 乗降扉(左=+X 前寄り)
    for za, zb in ((2.92, 3.31), (3.31, 3.7)): m.box(w + .004, 1.3, (za + zb) / 2, .03, 1.82, zb - za - .012, mat='M_paint', c=W); m.plain([(w + .022, .62, zb - .05), (w + .022, .62, za + .05), (w + .022, 2.1, za + .05), (w + .022, 2.1, zb - .05)], 'M_plastic', (.1, .13, .14))
    pl(m, 0, .72, 0, 1.9, .06, 7.6, c=(.24, .24, .25)); [seat(m, x, .78, z, .42, (.42, .16, .16), .6, False, .42) for z in (-3.3, -2.4, -1.5, -.6, .3, 1.2) for x in ((-.72, -.28, .72) if z > -3.2 else (-.72, -.25, .25, .72))]; cab_interior(m, 0, .82, 3.1, 3.76, 1.32, w * .9, seats=((-.58,),))
    for s in (1, -1): proj(m, 'lamp_round', s * .72, .83, .24, .24, '+z', ell=True, mat='M_lamp'); proj(m, 'lamp_tail', s * .82, 1.0, .16, .42, '-z', 1, 2, mat='M_lamp'); proj(m, 'lamp_amber', s * .72, .6, .18, .09, '+z', 1, 1, mat='M_lamp')
    for s in ('+x', '-x'): proj(m, 'sg_bus', -.3, 1.05, 2.6, .32, s, 5, 1, off=.008)
    proj(m, 'grille', 0, .83, .8, .16, '+z', 3, 1); m.box(0, H - .16, 3.77, 1.1, .24, .1, mat='M_plastic', c=BLK, rx=-.0); m.cellq((-.52, H - .26, 3.825), (.52, H - .26, 3.825), (.52, H - .06, 3.825), (-.52, H - .06, 3.825), 'sg_bus_led', mat='M_lamp'); proj(m, None, 0, 1.86, 1.5, .72, '-z', 3, 1, col=(.07, .09, .1), mat='M_paint'); pl(m, 0, .45, z1, 1.92, .22, .1, c=(.8, .79, .74), bev=.03); pl(m, 0, .45, z0, 1.92, .22, .1, c=(.8, .79, .74), bev=.03); plate(m, (.45, .72), z1 + .05, z0 - .01, 3); mirrors(m, w * 1.02, 1.75, 3.9, sz=(.17, .34)); m.box(0, H + .08, -1.4, 1.3, .16, 1.6, mat='M_enamel', c=(.86, .86, .82), bev=.04)
    for i, (x, z, ww) in enumerate(((.89, 2.35, .22), (-.89, 2.35, .22), (.82, -1.75, .38), (-.82, -1.75, .38))): wheel(m, 'WHEEL_' + ('FL', 'FR', 'RL', 'RR')[i], x, r, z, r, ww, 'hub', .6)
    SEAT(m, 0, -.58, .92, 3.1); n = 1
    for z in (1.2, .3, -.6, -1.5):
        for x in (.72, -.28, -.72): SEAT(m, n, x, .9, z); n += 1
    LAMPS(m, .72, .83, z1, .82, 1.0, z0); m.COL(-w, w, .34, H, z0, z1 - .1); lodcar(m, z0, z1, w, .34, 1.28, H, (z0 + .02, z1 - .1, z0 + .04, 3.75), c=W, low=RD, wheels=[(x, r, z, r, .25) for x in (.89, -.89) for z in (2.35, -1.75)])
@B('train', 'train')
def train(m):
    L, w = 15.6, 1.42; z1, z0 = L / 2, -L / 2; H = 3.72; CR = (.92, .87, .72); VR = (.76, .26, .12); y0 = 1.0; m.sharp = 48
    pt = lambda r_, z: VR if r_ in (0, 1) or r_ >= 6 and False else (CR if r_ < 4 else (.5, .5, .5)); sw = []; z = -6.1
    while z < 5.9: sw.append((z, z + 1.15)); z += 1.35
    sw = [s for s in sw if not (4.4 < s[1] < 6.2 or -6.4 < s[0] < -5.0)]
    ring = shell(m, z0, z1, [(z0, H - .28), (z0 + .1, H - .1), (z0 + .5, H), (z1 - .5, H), (z1 - .1, H - .1), (z1, H - .28)], [(z0, 2.02), (z1, 2.02)], [(z0, w * .96), (z0 + .4, w), (z1 - .4, w), (z1, w * .96)], 1.3, y0, 1.75, [], side=sw + [(6.6, 7.2), (-7.2, -6.6)], paint=pt, er=.2, ex=.05, ey=.02, dz=2.2, r5=(.66, .90, .84, .5, .97), inner=True, mat='M_enamel')
    for a, b in sw + [(6.6, 7.2), (-7.2, -6.6)]: seam(m, beltline(m, a, b, 3, 2), .04, .005, (.6, .6, .58), 'M_metal'); seam(m, beltline(m, a, b, 4, 2), .04, .005, (.6, .6, .58), 'M_metal'); seam(m, rowline(m, a, 3, 4), .04, .005, (.6, .6, .58), 'M_metal'); seam(m, rowline(m, b, 3, 4), .04, .005, (.6, .6, .58), 'M_metal')
    seam(m, beltline(m, z0 + .2, z1 - .2, 2, 3), .05, .006, (.9, .9, .85), 'M_enamel')
    for s in (1, -1):
        for zc in (5.3, -5.55):
            m.box(s * (w + .002), 2.08, zc, .03, 2.0, 1.1, mat='M_enamel', c=CR); m.box(s * (w + .004), 1.35, zc, .034, .5, 1.1, mat='M_enamel', c=VR); q = [(s * (w + .024), 1.95, zc + .4 * s), (s * (w + .024), 1.95, zc - .4 * s), (s * (w + .024), 2.85, zc - .4 * s), (s * (w + .024), 2.85, zc + .4 * s)]; m.plain(q, 'M_plastic', (.09, .12, .13)); pl(m, s * (w - .02), .82, zc, .3, .06, 1.0, c=(.3, .3, .3))
    for f in (1, -1):    # 前面(両運転台)
        ax = '+z' if f > 0 else '-z'
        for x in (-.86, .86): proj(m, None, x, 2.48, .78, .72, ax, 2, 1, col=(.06, .08, .09), mat='M_enamel', off=.012)
        proj(m, None, 0, 2.35, .66, 1.0, ax, 1, 1, col=(.06, .08, .09), mat='M_enamel', off=.012); proj(m, 'sg_bus_led', 0, 3.12, .9, .2, ax, 1, 1, mat='M_lamp', off=.016); proj(m, None, 0, 1.55, .8, 1.0, ax, 1, 1, col=CR, mat='M_enamel', off=.008)
        for x in (-.95, .95): proj(m, 'lamp_round', x, 1.55, .3, .3, ax, ell=True, mat='M_lamp', off=.014); proj(m, 'siren', x * .66, 1.55, .14, .14, ax, ell=True, mat='M_lamp', off=.014)
        m.box(0, .78, f * (z1 + .12), .3, .28, .4, mat='M_metal', c=(.25, .25, .26), bev=.03); m.box(0, .55, f * (z1 - .15), 2.3, .5, .06, mat='M_plastic', c=(.1, .1, .1)); [m.box(s * .9, .45, f * (z1 - .1), .12, .3, .25, mat='M_plastic', c=(.1, .1, .1)) for s in (1, -1)]
    pl(m, 0, y0 + .12, 0, 2.6, .1, L - .6, c=(.3, .28, .26)); [m.box(s * 1.08, 1.5, 0, .55, .22, 9.4, mat='M_plastic', c=(.28, .16, .42), bev=.05) or m.box(s * 1.3, 1.85, 0, .14, .6, 9.4, mat='M_plastic', c=(.28, .16, .42), bev=.05) for s in (1, -1)]
    for i in range(3): m.box(0, H + .12, -4.5 + i * 4.5, 1.5, .26, 1.9, mat='M_plastic', c=(.52, .53, .52), bev=.05)
    m.bx(-1.1, 1.1, .5, 1.0, -2.6, 2.6, mat='M_plastic', c=(.1, .1, .1)); [m.box(s * 1.2, .75, z, .35, .5, 1.2, mat='M_plastic', c=(.16, .16, .16)) for s in (1, -1) for z in (-1.6, 0, 1.6)]
    for k, zc in enumerate((5.2, -5.2)):
        with m.part(f'BOGIE_{"FR"[k]}', (0, .43, zc), dict(bogie=1)): 
            [pl(m, s * .98, .5, zc, .14, .22, 2.6, c=(.14, .13, .12)) for s in (1, -1)]; pl(m, 0, .55, zc, 1.9, .2, .5, c=(.12, .12, .12)); [m.tube([(s * .98, .3, zc + a), (s * .98, .55, zc + a)], .11, 8, mat='M_plastic', c=(.2, .19, .18)) for s in (1, -1) for a in (-.4, .4)]
            for a in (-.95, .95):
                for s in (1, -1): m.tube([(s * .52, .43, zc + a), (s * .60, .43, zc + a)], .43, 18, mat='M_metal', c=(.38, .34, .3)); m.tube([(s * .5, .43, zc + a), (s * .52, .43, zc + a)], .46, 18, mat='M_metal', c=(.6, .58, .55)); pl(m, s * 1.02, .43, zc + a, .14, .24, .24, c=(.18, .17, .16))
    SEAT(m, 0, -.8, 1.5, 7.0); [SEAT(m, 1 + i, (1 if i % 2 else -1) * 1.0, 1.62, -3.6 + (i // 2) * 1.2) for i in range(12)]; LAMPS(m, .95, 1.55, z1, .63, 1.55, z0); m.COL(-w, w, .35, H, z0, z1); lodcar(m, z0, z1, w, .5, 2.0, H - .25, (z0 + .03, z1 - .03, z0 + .08, z1 - .08), c=CR, low=VR)
@B('seniorcar', 'mobility')
def seniorcar(m, mod=False):
    C = WHITE; m.tintc = '#c0151b' if mod else '#8f1d22'; rf, rr = .13, (.16 if not mod else .21); wb = .45; m.sharp = 50; GR = (.30, .31, .33)
    # フロア・リアカウル
    pl(m, 0, .20, .14, .50, .07, .62, c=GR, bev=.02); [m.box(0, .238, .0 + i * .07, .4, .006, .03, mat='M_plastic', c=BLK) for i in range(5)]; m.extr([(-.60, .24), (-.58, .44), (-.48, .52), (-.18, .50), (-.12, .36), (-.12, .22), (-.52, .20)][::-1], -.27, .27, mat='M_paint', c=C, axis='x', smooth=1); pl(m, 0, .30, -.60, .5, .1, .06, c=GR, bev=.02); [m.box(s * .19, .36, -.6, .11, .07, .03, mat='M_lamp', cells={'-z': 'lamp_tail_h'}) for s in (1, -1)]
    # 縁取り・反射材・マット
    for s in (1, -1): m.box(s * .272, .275, -.36, .012, .035, .44, mat='M_plastic', c=GR); m.box(s * .275, .40, -.50, .008, .05, .10, mat='M_lamp', cells={'+x': 'lamp_amber', '-x': 'lamp_amber'}); m.box(s * .213, .24, .52, .012, .03, .20, mat='M_plastic', c=GR)
    m.box(0, .505, .47, .30, .012, .08, mat='M_plastic', c=GR, rx=.0); m.box(0, .215, .672, .40, .05, .02, mat='M_plastic', c=GR, bev=.006)
    # 座席
    m.tube([(0, .5, -.34), (0, .58, -.34)], .05, 8, mat='M_metal', c=GRY); pl(m, 0, .62, -.30, .50, .11, .46, c=(.16, .16, .18), bev=.045); pl(m, 0, .92, -.53, .47, .52, .11, c=(.16, .16, .18), rx=-.12, bev=.045); pl(m, 0, .92, -.60, .42, .46, .04, c=(.3, .3, .32), rx=-.12, bev=.02)
    for s in (1, -1): m.tube([(s * .28, .62, -.44), (s * .29, .80, -.46)], .018, 6, mat='M_metal', c=GRY); pl(m, s * .29, .82, -.32, .07, .045, .32, c=BLK, bev=.018)
    m.box(0, .695, -.29, .44, .05, .40, mat='M_plastic', c=(.42, .22, .34), cells={'+y': 'fab_navy' if mod else 'fab_green'}, bev=.018); m.box(0, .965, -.462, .36, .34, .028, mat='M_plastic', c=(.42, .22, .34), cells={'+z': 'fab_navy' if mod else 'fab_green'}, rx=-.12, bev=.008)     # 手縫いの座布団と背当て
    for y in (.44, .84): m.tube([(-.235, y, -.655), (-.275, y, -.655)], .022, 7, mat='M_plastic', c=BLK)
    m.tube([(-.262, .30, -.66), (-.262, 1.10, -.66), (-.262, 1.16, -.63), (-.262, 1.165, -.575), (-.262, 1.12, -.55)], .011, 6, mat='M_enamel', c=(.36, .20, .11))     # 杖
    # 前カウルとハンドル支柱
    m.extr([(.40, .18), (.62, .20), (.66, .30), (.60, .44), (.50, .56), (.42, .56), (.40, .38)][::-1], -.21, .21, mat='M_paint', c=C, axis='x', smooth=1); m.cellq((-.09, .32, .667), (.09, .32, .667), (.09, .42, .625), (-.09, .42, .625), 'lamp_round', mat='M_lamp') if False else None; m.tube([(0, .39, .60), (0, .385, .665)], .062, 12, mat='M_metal', c=CHR, capc=None); 
    with m.at(0, .385, .668): m.cellpoly([(.056 * math.cos(q), .056 * math.sin(q), 0) for q in np.arange(12) * PI / 6], 'lamp_round', [(.5 + .48 * math.cos(q), .5 + .48 * math.sin(q)) for q in np.arange(12) * PI / 6], mat='M_lamp')
    for s in (1, -1): pl(m, s * .24, .26, wb, .13, .035, .32, c=C if mod else GR, bev=.012); m.box(s * .13, .34, .645, .05, .05, .02, mat='M_lamp', cells={'+z': 'lamp_amber'}, rx=-.3)
    with m.part('STEER', (0, .55, .47), dict(steer=1, tilt=-.35)):
        m.tube([(0, .52, .47), (0, .92, .33)], .032, 8, mat='M_plastic', c=GR); pl(m, 0, .95, .325, .26, .055, .16, c=BLK, rx=.5, bev=.02)
        with m.at(0, .95, .325, 0, .5): m.cellq((.085, .0285, -.055), (-.085, .0285, -.055), (-.085, .0285, .045), (.085, .0285, .045), 'gauge', mat='M_lamp'); m.lathe([(.017, 0), (.017, .018), (0, .02)], .105, .027, .0, 8, mat='M_plastic', c=(.75, .1, .08)); m.lathe([(.013, 0), (.013, .014), (0, .016)], -.108, .027, .02, 7, mat='M_plastic', c=(.85, .8, .2))
        [m.tube([(s * .24, .93, .215), (s * .30, .925, .13)], .007, 5, mat='M_metal', c=CHR) for s in (1, -1)]; m.cellq((-.1, .955, .375 - .01), (.1, .955, .375 - .01), (.1, 1.02, .28), (-.1, 1.02, .28), 'gauge') if False else None
        m.tube([(-.31, .95, .16), (-.26, .97, .25), (-.1, .955, .33), (.1, .955, .33), (.26, .97, .25), (.31, .95, .16)], .014, 6, mat='M_metal', c=GRY); [m.tube([(s * .31, .95, .16), (s * .285, .96, .22)], .02, 7, mat='M_plastic', c=BLK) or m.tube([(s * .2, .96, .29), (s * .33, 1.12, .34)], .006, 4, mat='M_metal', c=GRY) or m.box(s * .35, 1.16, .34, .13, .09, .02, mat='M_plastic', c=BLK, bev=.008) for s in (1, -1)]
        # 前かご
        w0, w1 = .15, .19; y0, y1 = .60, .84; zf, zb = .53, .77
        for k in range(5): t = k / 4; y = y0 + (y1 - y0) * t; w = w0 + (w1 - w0) * t; d = .03 * t; m.tube([(-w, y, zf - d * .2), (w, y, zf - d * .2), (w, y, zb + d), (-w, y, zb + d)], .005 if k < 4 else .009, 4, mat='M_metal', c=(.55, .56, .57), closed=True)
        for i in range(6): x = -1 + 2 * i / 5; [m.tube([(x * w0, y0, z), (x * w1, y1, z + (.03 if z > .6 else -.006))], .004, 3, mat='M_metal', c=(.55, .56, .57), caps=False) for z in (zf, zb)]
        for i in range(1, 5): z = zf + (zb - zf) * i / 5; [m.tube([(s * w0, y0, z), (s * w1, y1, z + .01)], .004, 3, mat='M_metal', c=(.55, .56, .57), caps=False) for s in (1, -1)]; m.tube([(-w0, y0, z), (w0, y0, z)], .004, 3, mat='M_metal', c=(.55, .56, .57), caps=False)
    m.tube([(.31, .3, -.55), (.31, 1.25, -.62)], .006, 4, mat='M_metal', c=GRY); m.plain([(.31, 1.25, -.62), (.31, 1.12, -.61), (.31, 1.18, -.82)], 'M_plastic', (.9, .35, .05)); m.plain([(.31, 1.25, -.62), (.31, 1.18, -.82), (.31, 1.12, -.61)], 'M_plastic', (.9, .35, .05))
    for i, (x, z, r) in enumerate(((.24, wb, rf), (-.24, wb, rf), (.26, -.40, rr), (-.26, -.40, rr))): wheel(m, 'WHEEL_' + ('FL', 'FR', 'RL', 'RR')[i], x if not mod or i < 2 else x * 1.25, r, z, r, .085 if not mod or i < 2 else .16, 'hub' if not mod else 'alloy', .62, n=14, lugs=14 if mod and i > 1 else 0)
    if mod:
        FL = (.95, .55, .05)
        for s in (1, -1): m.lathe([(.055, 0), (.085, .05), (.085, .42), (.05, .5), (.065, .58), (.05, .58), (.03, .5)], s * .36, .48, -.36, 12, mat='M_metal', c=(.7, .7, .72), axis='z') if False else m.tube([(s * .37, .45, -.12), (s * .37, .45, -.18), (s * .37, .45, -.62), (s * .37, .45, -.68), (s * .37, .45, -.78)], [.03, .085, .085, .045, .07], 12, mat='M_metal', c=(.72, .72, .75)); m.box(s * .37, .45, -.4, .19, .19, .03, mat='M_enamel', c=FL); m.plain([(s * .37 + .06 * math.cos(q), .45 + .06 * math.sin(q), -.785) for q in np.arange(10) * PI / 5][::-1], 'M_plastic', (.9, .4, .1)); m.EMP('LIGHT_BOOST_' + ('L' if s > 0 else 'R'), s * .37, .45, -.8, PI); m.tube([(s * .3, .5, -.3), (s * .37, .47, -.3)], .02, 6, mat='M_metal', c=GRY)
        m.tube([(-.24, .16, .70), (-.24, .46, .74), (.24, .46, .74), (.24, .16, .70)], .02, 8, mat='M_metal', c=CHR); m.tube([(-.24, .30, .73), (.24, .30, .73)], .016, 6, mat='M_metal', c=CHR); [m.tube([(s * .2, 1.0, -.62), (s * .2, 1.32, -.72)], .012, 5, mat='M_metal', c=GRY) for s in (1, -1)]; m.box(0, 1.33, -.74, .86, .025, .2, mat='M_enamel', c=FL, rx=.18, bev=.008); [m.box(s * .43, 1.33, -.74, .018, .14, .22, mat='M_paint', c=C) for s in (1, -1)]
        for i in range(4): m.plain([(.272, .27 + .0, -.18 - i * .09), (.272, .27, -.22 - i * .09), (.272, .46 - i * .02, -.32 - i * .06), (.272, .43 - i * .02, -.25 - i * .06)], 'M_enamel', FL); m.plain([(-.272, .27, -.22 - i * .09), (-.272, .27, -.18 - i * .09), (-.272, .43 - i * .02, -.25 - i * .06), (-.272, .46 - i * .02, -.32 - i * .06)], 'M_enamel', FL)
    SEAT(m, 0, 0, .68, -.28); m.EMP('CARGO', 0, .62, .65); LAMPS(m, .0 + .01, .385, .68, .19, .36, -.62); m.COL(-.3, .3, .1, .6, -.62, .68); m.COL(-.25, .25, .6, 1.1, -.62, -.45)
    with m.lod1(): m.bx(-.27, .27, .15, .5, -.6, -.12, mat='M_paint', c=C); m.bx(-.25, .25, .16, .24, -.12, .45, mat='M_plastic', c=GR); m.bx(-.21, .21, .18, .55, .4, .65, mat='M_paint', c=C); m.bx(-.24, .24, .56, .68, -.52, -.08, mat='M_plastic', c=BLK); m.bx(-.23, .23, .68, 1.17, -.6, -.5, mat='M_plastic', c=BLK); m.bx(-.18, .18, .6, .84, .53, .78, mat='M_metal', c=GRY); m.bx(-.31, .31, .93, .97, .16, .33, mat='M_plastic', c=BLK); [m.tube([(x - .04, r, z), (x + .04, r, z)], r, 8, mat='M_tire', c=RUB) for x, z, r in ((.24, wb, rf), (-.24, wb, rf), (.27, -.4, rr), (-.27, -.4, rr))]
@B('seniorcar_mod', 'mobility')
def seniorcar_mod(m): seniorcar(m, True)
def spokewheel(m, name, z, r, w=.035, n=20, spokes=14, disc=None):
    with m.part(name, (0, r, z), dict(wheel=1, radius=round(r, 3)), ao=False):
        with m.at(0, r, z):
            c = lambda R_, x=0: [(x, R_ * math.cos(q), R_ * math.sin(q)) for q in np.arange(n) * 2 * PI / n]; m.tube(c(r - w / 2), w / 2, 6, mat='M_tire', c=RUB, closed=True); m.tube(c(r - w * 1.15), w * .3, 4, mat='M_metal', c=CHR, closed=True); m.tube([(-.05, 0, 0), (.05, 0, 0)], .022, 8, mat='M_metal', c=GRY)
            for i in range(spokes): q = 2 * PI * i / spokes; s = .035 if i % 2 else -.035; m.tube([(s, .02 * math.cos(q + .8), .02 * math.sin(q + .8)), (0, (r - w) * math.cos(q), (r - w) * math.sin(q))], .0022, 3, mat='M_metal', c=CHR, caps=False)
def fender(m, z, y, r, a0, a1, w=.05, c=CHR, mat='M_metal', n=9):
    P = [(y + r * math.cos(q), z + r * math.sin(q)) for q in np.linspace(a0, a1, n)]; g = m.gid()
    for i in range(n - 1):
        (ya, za), (yb, zb) = P[i], P[i + 1]; q = [(-w / 2, ya, za), (w / 2, ya, za), (w / 2, yb, zb), (-w / 2, yb, zb)]; m.plain(q[::-1], mat, c, g); m.plain(q, mat, tuple(v * .5 for v in c), g + 90000)
@B('bicycle', 'bike')
def bicycle(m):
    r = .33; zf, zr = .56, -.52; C = WHITE; m.tintc = '#6a7f95'; t = lambda p, rr=.016, c=C, mat='M_paint', n=7: m.tube(p, rr, n, mat=mat, c=c); BB = (0, .28, -.08); S = (0, .62, -.22); Hh = (0, .78, .34); Hl = (0, .60, .40)
    spokewheel(m, 'WHEEL_R', zr, r); t([BB, S], .015); t([S, (0, .84, -.30)], .013, CHR, 'M_metal'); t(bez([Hl, (0, .42, .22), (0, .30, .06), BB], 7), .02); t([(0, .52, .30), (0, .50, -.17)], .013); [t([(s * .02, .60, -.21), (s * .055, r, zr)], .009) or t([(s * .03, .28, -.10), (s * .055, r, zr)], .01) for s in (1, -1)]
    fender(m, zr, r, r + .018, -1.9, .75); m.box(0, .86, -.33, .17, .06, .25, mat='M_plastic', c=(.12, .1, .09), bev=.028); [m.tube([(s * .04, .82, -.38), (s * .04, .79, -.38), (s * .04, .79, -.3)], .012, 5, mat='M_metal', c=GRY) for s in (1, -1)]
    # 荷台・チェーンケース・スタンド
    for x in (-.07, 0, .07): t([(x, r + .37, -.30), (x, r + .37, -.75)], .006, CHR, 'M_metal', 4)
    for z in (-.34, -.54, -.74): t([(-.07, r + .37, z), (.07, r + .37, z)], .006, CHR, 'M_metal', 4)
    [t([(s * .07, r + .37, -.6), (s * .06, r, zr)], .006, CHR, 'M_metal', 4) for s in (1, -1)]; m.box(-.05, .305, -.3, .018, .1, .5, mat='M_plastic', c=(.7, .72, .72), bev=.008); m.tube([(-.06, .28, -.08), (-.045, .28, -.08)], .09, 14, mat='M_plastic', c=(.7, .72, .72)); t([(.07, .02, -.62), (.06, r - .02, zr)], .01, GRY, 'M_metal', 5); t([(-.07, .02, -.62), (-.06, r - .02, zr)], .01, GRY, 'M_metal', 5)
    with m.part('PEDAL', BB, dict(pedal=1), ao=False): t([(-.08, .28, -.08), (.08, .28, -.08)], .014, GRY, 'M_metal'); [t([(s * .08, .28, -.08), (s * .085, .28 - s * .16, -.08)], .011, CHR, 'M_metal', 5) or m.box(s * .13, .28 - s * .16, -.08, .09, .02, .07, mat='M_plastic', c=BLK) for s in (1, -1)]
    m.box(0, .60, -.89, .06, .05, .03, mat='M_lamp', cells={'-z': 'siren'})
    with m.part('STEER', (0, .70, .37), dict(steer=1, tilt=-.35)):
        t([Hl, Hh, (0, .95, .28)], .017, CHR, 'M_metal'); [t([(s * .02, .60, .40), (s * .05, .52, .43), (s * .05, r, zf)], .011) for s in (1, -1)]; t([(-.27, .97, .02), (-.27, 1.0, .12), (-.12, .97, .27), (.12, .97, .27), (.27, 1.0, .12), (.27, .97, .02)], .011, CHR, 'M_metal', 6); [t([(s * .27, .965, -.0), (s * .27, .985, .09)], .017, BLK, 'M_plastic') or t([(s * .25, .985, .12), (s * .2, .94, .06)], .005, CHR, 'M_metal', 4) for s in (1, -1)]
        fender(m, zf, r, r + .018, -1.35, .45); w0, w1 = .14, .19; y0, y1 = .68, .94; za, zb = .42, .72
        for k in range(6): u = k / 5; y = y0 + (y1 - y0) * u; w = w0 + (w1 - w0) * u; e = .05 * u; m.tube([(-w, y, za - e * .3), (w, y, za - e * .3), (w, y, zb + e), (-w, y, zb + e)], .0035 if k < 5 else .008, 3 if k < 5 else 5, mat='M_metal', c=CHR, closed=True)
        for i in range(8): x = -1 + 2 * i / 7; [m.tube([(x * w0, y0, z), (x * w1, y1, z + o)], .003, 3, mat='M_metal', c=CHR, caps=False) for z, o in ((za, -.015), (zb, .05))]
        for i in range(1, 6): z = za + (zb - za) * i / 6; [m.tube([(s * w0, y0, z), (s * w1, y1, z + .02)], .003, 3, mat='M_metal', c=CHR, caps=False) for s in (1, -1)]; m.tube([(-w0, y0, z), (w0, y0, z)], .003, 3, mat='M_metal', c=CHR, caps=False)
        with m.at(0, .5, .52): m.tube([(0, 0, -.03), (0, 0, .03)], [.025, .04], 10, mat='M_metal', c=CHR); m.cellpoly([(.037 * math.cos(q), .037 * math.sin(q), .032) for q in np.arange(10) * PI / 5], 'lamp_round', [(.5 + .48 * math.cos(q), .5 + .48 * math.sin(q)) for q in np.arange(10) * PI / 5], mat='M_lamp')
        with m.part('WHEEL_F_', (0, 0, 0)) as p: pass
        m.parts.pop()
    spokewheel(m, 'WHEEL_F', zf, r); SEAT(m, 0, 0, .90, -.33); SEAT(m, 1, 0, .73, -.55); m.EMP('CARGO', 0, .72, .58); m.EMP('LIGHT_HEAD_L', 0, .5, .56); m.EMP('LIGHT_TAIL_L', 0, .6, -.9, PI); m.COL(-.2, .2, .1, .95, -.85, .85)
    with m.lod1(): [m.tube([(-.015, r, z), (.015, r, z)], r, 10, mat='M_tire', c=RUB) for z in (zf, zr)]; m.tube([(0, .55, .4), (0, .3, 0), (0, .62, -.22), (0, .33, zr)], .02, 4, mat='M_paint', c=C); m.box(0, .86, -.33, .16, .06, .25, mat='M_plastic', c=BLK); m.box(0, .81, .57, .32, .24, .3, mat='M_metal', c=GRY); m.tube([(-.27, .97, .05), (0, .97, .27), (.27, .97, .05)], .012, 4, mat='M_metal', c=CHR); m.tube([(0, .97, .27), (0, .33, zf)], .015, 4, mat='M_metal', c=CHR)
@B('scooter', 'bike')
def scooter(m):
    r = .27; zf, zr = .60, -.60; C = WHITE; m.tintc = '#7fb2c9'; IV = (.86, .82, .70); m.sharp = 55
    def sw(P, W, T, c, mat='M_paint', n=10):   # 楕円断面スイープ
        g = m.gid(); prev = None; pts = bez(P, 12); Wd = np.interp(np.linspace(0, 1, 12), np.linspace(0, 1, len(W)), W); Td = np.interp(np.linspace(0, 1, 12), np.linspace(0, 1, len(T)), T)
        for i in range(12):
            d = unit(pts[min(i + 1, 11)] - pts[max(i - 1, 0)]); u = V(1, 0, 0); v = np.cross(d, u); rg = [pts[i] + u * Wd[i] * math.copysign(abs(math.cos(q)) ** .7, math.cos(q)) + v * Td[i] * math.copysign(abs(math.sin(q)) ** .7, math.sin(q)) for q in np.arange(n) * 2 * PI / n + PI / n]
            if prev is not None: m.ring(prev, rg, mat=mat, c=c, smooth=g)
            elif True: m.cap(rg, mat=mat, c=c, flip=True)
            prev = rg
        m.cap(prev, mat=mat, c=c)
    sw([(0, .62, .40), (0, .45, .30), (0, .36, .10), (0, .42, -.12), (0, .56, -.34), (0, .58, -.62), (0, .54, -.86)], [.05, .055, .06, .09, .12, .12, .05], [.05, .055, .06, .09, .10, .08, .05], C); 
    for s in (1, -1):    # レッグシールド
        g = m.gid(); P = [[(s * .06, .80, .36), (s * .17, .82, .30)], [(s * .07, .60, .42), (s * .24, .62, .31)], [(s * .07, .40, .38), (s * .25, .38, .24)], [(s * .08, .26, .20), (s * .23, .25, .10)]]
        for i in range(3): q = [P[i][0], P[i][1], P[i + 1][1], P[i + 1][0]]; m.plain(q if s < 0 else q[::-1], 'M_enamel', IV, g); m.plain([(x, y, z - .012) for x, y, z in (q[::-1] if s < 0 else q)], 'M_enamel', IV, g + 90000)
    m.box(0, .74, -.36, .27, .09, .62, mat='M_plastic', c=(.12, .11, .1), bev=.04); m.box(0, .72, -.8, .3, .03, .34, mat='M_metal', c=GRY); m.box(0, .90, -.80, .36, .32, .34, mat='M_plastic', c=(.62, .28, .12), bev=.02); m.cellq((.15, .8, -.973), (-.15, .8, -.973), (-.15, 1.0, -.973), (.15, 1.0, -.973), 'crate_lab')
    m.box(0, .30, -.05, .22, .2, .26, mat='M_metal', c=(.5, .5, .52), bev=.03); [m.box(0, .24 + i * .035, .08, .24, .012, .14, mat='M_metal', c=(.55, .55, .57)) for i in range(5)]; m.tube([(-.1, .24, .05), (-.13, .16, -.1), (-.14, .22, -.5), (-.14, .28, -.85)], [.02, .02, .045, .04], 8, mat='M_metal', c=CHR); [m.box(s * .2, .22, .02, .12, .025, .06, mat='M_plastic', c=BLK) for s in (1, -1)]; [m.tube([(s * .09, r, zr), (s * .10, .58, -.52)], .022, 7, mat='M_metal', c=CHR) or m.box(s * .07, r + .01, -.38, .035, .06, .46, mat='M_paint', c=C) for s in (1, -1)]; fender(m, zr, r, r + .03, -1.6, .6, .13, C, 'M_paint'); m.box(0, .56, -.93, .1, .08, .05, mat='M_lamp', cells={'-z': 'siren'}); m.box(0, .46, -.95, .2, .12, .008, mat='M_plastic', c=(.8, .8, .8), cells={'-z': 'plate1'})
    with m.part('STEER', (0, .72, .42), dict(steer=1, tilt=-.38)):
        sw([(0, 1.0, .30), (0, .88, .36), (0, .72, .43), (0, .60, .48)], [.09, .11, .07, .05], [.07, .09, .06, .05], C); m.tube([(-.32, .97, .16), (-.22, 1.0, .26), (.22, 1.0, .26), (.32, .97, .16)], .013, 6, mat='M_metal', c=CHR); [m.tube([(s * .33, .965, .15), (s * .27, .985, .22)], .019, 7, mat='M_plastic', c=BLK) or m.tube([(s * .2, 1.0, .27), (s * .26, 1.18, .27)], .006, 4, mat='M_metal', c=GRY) or m.tube([(s * .27, 1.2, .275), (s * .27, 1.2, .26)], .05, 10, mat='M_metal', c=CHR) or m.box(s * .15, .92, .42, .05, .05, .05, mat='M_lamp', cells={'+z': 'lamp_amber'}) or m.tube([(s * .075, .62, .47), (s * .075, r, zf)], .025, 7, mat='M_paint', c=C) for s in (1, -1)]
        m.tube([(0, .93, .38), (0, .93, .47)], .08, 14, mat='M_metal', c=CHR); m.cellpoly([(.073 * math.cos(q), .93 + .073 * math.sin(q), .473) for q in np.arange(14) * PI / 7], 'lamp_round', [(.5 + .48 * math.cos(q), .5 + .48 * math.sin(q)) for q in np.arange(14) * PI / 7], mat='M_lamp'); fender(m, zf, r, r + .022, -1.5, .75, .13, C, 'M_paint'); m.cellq((-.05, 1.045, .30), (.05, 1.045, .30), (.05, 1.06, .37), (-.05, 1.06, .37), 'gauge') if False else None
    spokewheel(m, 'WHEEL_F', zf, r, .06, 18, 12); spokewheel(m, 'WHEEL_R', zr, r, .065, 18, 12); SEAT(m, 0, 0, .79, -.28); SEAT(m, 1, 0, .79, -.55); m.EMP('LIGHT_HEAD_L', 0, .93, .48); m.EMP('LIGHT_TAIL_L', 0, .56, -.95, PI); m.COL(-.22, .22, .12, 1.0, -.95, .85)
    with m.lod1(): [m.tube([(-.03, r, z), (.03, r, z)], r, 9, mat='M_tire', c=RUB) for z in (zf, zr)]; m.box(0, .5, -.4, .24, .3, .8, mat='M_paint', c=C); m.box(0, .74, -.36, .26, .09, .62, mat='M_plastic', c=BLK); m.box(0, .55, .33, .46, .55, .06, mat='M_enamel', c=IV); m.box(0, .9, .4, .18, .2, .16, mat='M_paint', c=C); m.box(0, .9, -.8, .36, .32, .34, mat='M_plastic', c=(.62, .28, .12)); m.box(0, .98, .2, .64, .03, .04, mat='M_metal', c=CHR)
@B('tractor', 'farm')
def tractor(m):
    R = WHITE; m.tintc = '#c8391f'; W = (.86, .86, .82); rr, rf = .56, .31; m.sharp = 40
    H = [(.36, .62), (.36, 1.02), (.30, 1.12), (.0, 1.15)]; g = m.gid(); prev = None
    for z, k, dy in ((.25, 1, .04), (.9, .97, .0), (1.45, .9, -.06), (1.62, .8, -.10), (1.66, .7, -.13)):
        a = [(x * k, y + (dy if y > .7 else 0), z) for x, y in H]; rg = a + [(-x, y, z) for x, y, z in a[-2::-1]]
        if prev: m.ring(prev, rg, mat='M_paint', c=R, smooth=g, closed=False)
        prev = rg
    m.plain(prev, 'M_paint', R); m.body_tree = tree(m); proj(m, 'mesh', 0, .83, .42, .26, '+z', 2, 2); [proj(m, 'lamp_round', s * .15, 1.0 - .045, .12, .10, '+z', ell=True, mat='M_lamp') for s in (1, -1)]
    for s in (1, -1): [m.box(s * .355, .76 + i * .055, 1.0, .02, .02, .5, mat='M_plastic', c=BLK) for i in range(4)]; m.box(s * .355, .64, .85, .03, .05, 1.2, mat='M_enamel', c=W)
    pl(m, 0, .48, .8, .34, .3, 1.7, c=(.16, .16, .17), bev=.03); pl(m, 0, .58, -.35, .42, .36, .7, c=(.16, .16, .17), bev=.03); pl(m, 0, .33, 1.15, .95, .09, .12, c=(.2, .2, .2)); m.box(0, .5, 1.68, .3, .22, .14, mat='M_metal', c=(.35, .35, .36), bev=.02); m.tube([(.40, .95, .95), (.40, 1.72, .95), (.40, 1.80, .90)], [.032, .032, .028], 8, mat='M_metal', c=(.3, .28, .27))
    # 運転席まわり
    pl(m, 0, .56, .02, .82, .04, .55, c=(.2, .2, .21)); m.box(0, 1.08, .28, .42, .28, .16, mat='M_paint', c=R, bev=.03); m.cellq((.16, 1.12, .195), (-.16, 1.12, .195), (-.16, 1.22, .215), (.16, 1.22, .215), 'gauge'); swheel(m, 0, 1.22, .07, -.75, .19); seat(m, 0, .72, -.38, .46, (.14, .14, .15), .42, False, .42); [m.tube([(s * .3, .72, -.2), (s * .32, .98, -.12)], .01, 5, mat='M_metal', c=GRY) or m.sphere(s * .32, 1.0, -.115, .025, 6, 4, mat='M_plastic', c=(.8, .15, .1)) for s in (1, -1)]
    for s in (1, -1):    # リアフェンダー
        g = m.gid(); A = [(.60 + .66 * math.cos(q), -.48 + .66 * math.sin(q)) for q in np.linspace(-1.35, 1.25, 9)]
        for i in range(8): (ya, za), (yb, zb) = A[i], A[i + 1]; x0, x1 = s * .34, s * .66; q = [(x0, ya, za), (x1, ya, za), (x1, yb, zb), (x0, yb, zb)]; m.plain(q if s < 0 else q[::-1], 'M_paint', R, g); m.plain(q[::-1] if s < 0 else q, 'M_plastic', (.12, .12, .12), g + 90000); q = [(x0, ya, za), (x0, yb, zb), (x0, .62, -.3)]; m.plain(q if s > 0 else q[::-1], 'M_paint', R); m.plain(q[::-1] if s > 0 else q, 'M_paint', R)
        m.box(s * .52, 1.0, -1.03, .16, .1, .05, mat='M_lamp', cells={'-z': 'lamp_tail_h'}, rx=-.5); m.box(s * .5, 1.29, -.25, .08, .06, .05, mat='M_lamp', cells={'+z': 'lamp_amber'})
    m.tube([(-.40, .8, -.86), (-.40, 2.0, -.92), (-.34, 2.06, -.92), (.34, 2.06, -.92), (.40, 2.0, -.92), (.40, .8, -.86)], .03, 8, mat='M_enamel', c=(.1, .1, .1)); m.box(0, 2.1, -.45, 1.0, .045, 1.15, mat='M_enamel', c=W, bev=.015); [m.tube([(s * .36, 2.08, -.9), (s * .36, 2.08, .05)], .018, 5, mat='M_enamel', c=(.1, .1, .1)) for s in (1, -1)]
    # ロータリー
    m.extr([(-1.12, .62), (-1.08, .72), (-1.32, .78), (-1.62, .60), (-1.72, .30), (-1.68, .28), (-1.55, .5), (-1.3, .62)][::-1], -.72, .72, mat='M_paint', c=R, axis='x', smooth=1); [pl(m, s * .72, .45, -1.38, .03, .42, .55, c=R, mat='M_paint') for s in (1, -1)]; m.tube([(-.7, .30, -1.38), (.7, .30, -1.38)], .04, 8, mat='M_metal', c=(.4, .35, .3)); [m.box(-.62 + i * .1, .30, -1.38, .012, .44, .05, mat='M_metal', c=(.5, .46, .42), rx=i * 1.1) for i in range(13)]; [m.tube([(s * .2, .5, -.7), (s * .3, .55, -1.3)], .022, 6, mat='M_metal', c=GRY) for s in (1, -1)]; m.tube([(0, .85, -.7), (0, .75, -1.2)], .02, 6, mat='M_metal', c=GRY)
    for i, (x, z, r, w) in enumerate(((.47, 1.15, rf, .16), (-.47, 1.15, rf, .16), (.52, -.48, rr, .27), (-.52, -.48, rr, .27))): wheel(m, 'WHEEL_' + ('FL', 'FR', 'RL', 'RR')[i], x, r, z, r * .95, w, 'hub', .55, lugs=(14 if i < 2 else 18), n=18, rimc=(.95, .85, .45))
    SEAT(m, 0, 0, .85, -.36); LAMPS(m, .15, .95, 1.66, .52, 1.0, -1.05); m.box(0, .75, -1.04 + .0, .33, .16, .01, mat='M_plastic', c=W, cells={'-z': 'plate3'}); m.COL(-.4, .4, .3, 1.15, -.1, 1.7); m.COL(-.66, .66, .1, 1.0, -1.7, -.05)
    with m.lod1(): m.bx(-.34, .34, .6, 1.1, .2, 1.6, mat='M_paint', c=R); m.bx(-.2, .2, .35, .6, -.7, 1.5, mat='M_plastic', c=BLK); m.bx(-.64, .64, .75, 1.2, -.95, -.2, mat='M_paint', c=R); m.bx(-.72, .72, .2, .75, -1.7, -1.1, mat='M_paint', c=R); m.bx(-.5, .5, 2.08, 2.12, -1.0, .1, mat='M_enamel', c=W); [m.tube([(s * .4, .9, -.88), (s * .4, 2.08, -.92)], .03, 4, mat='M_plastic', c=BLK) for s in (1, -1)]; m.box(0, .9, -.45, .45, .4, .4, mat='M_plastic', c=BLK); [m.tube([(x - w / 2, r, z), (x + w / 2, r, z)], r, 10, mat='M_tire', c=RUB) for x, z, r, w in ((.47, 1.15, rf, .16), (-.47, 1.15, rf, .16), (.52, -.48, rr, .27), (-.52, -.48, rr, .27))]
def track(m, name, x, z0, z1, h, w, y=0):
    """履帯: 小判形"""
    r = h / 2; n = 7; P = [(z1 - r + r * math.sin(q), r + r * math.cos(q)) for q in np.linspace(0, PI, n)] + [(z0 + r - r * math.sin(q), r - r * math.cos(q)) for q in np.linspace(0, PI, n)]; m.tag = name
    with m.part(name, (x, r, (z0 + z1) / 2), dict(track=1), ao=False):
        N = len(P); L = 0
        for i in range(N):
            j = (i + 1) % N; (za, ya), (zb, yb) = P[i], P[j]; d = math.hypot(zb - za, yb - ya); k = max(1, round(d / .3))
            for q in range(k):
                a, b = q / k, (q + 1) / k; A = (za + (zb - za) * a, ya + (yb - ya) * a + y); B_ = (za + (zb - za) * b, ya + (yb - ya) * b + y); m.cellq((x + w / 2, A[1], A[0]), (x - w / 2, A[1], A[0]), (x - w / 2, B_[1], B_[0]), (x + w / 2, B_[1], B_[0]), 'tread', c=(.8, .75, .7), sub=(0, 0, 1, min(1, d / k / .3)))
        for s in (1, -1): q = [(x + s * w / 2, yy + y, zz) for zz, yy in P]; m.plain(q if s > 0 else q[::-1], 'M_tire', (.10, .09, .08))
        for s in (1, -1):
            for zz, rr in [(z0 + r, r * .78), (z1 - r, r * .78)] + [(z0 + r + (z1 - z0 - 2 * r) * t, r * .5) for t in (.25, .5, .75)]: m.tube([(x + s * w * .4, y + (r if rr > r * .6 else r * .55), zz), (x + s * (w * .5 + .02), y + (r if rr > r * .6 else r * .55), zz)], rr, 10, mat='M_metal', c=(.42, .36, .28))
@B('combine', 'farm')
def combine(m):
    G = WHITE; m.tintc = '#c0301c'; W = (.88, .88, .84); BL = (.12, .13, .14); m.sharp = 40; track(m, 'TRACK_L', .55, -1.35, 1.05, .55, .42); track(m, 'TRACK_R', -.55, -1.35, 1.05, .55, .42)
    pl(m, 0, .62, -.2, 1.5, .24, 2.7, c=BL, bev=.03); m.box(.30, 1.25, -.65, 1.0, 1.15, 1.75, mat='M_paint', c=G, bev=.05); m.box(.30, 1.55, -.65, 1.02, .18, 1.76, mat='M_enamel', c=W); m.box(-.52, 1.15, -.95, .64, .95, 1.1, mat='M_enamel', c=W, bev=.05); [m.box(.811, .95 + i * .06, -.9, .01, .025, .7, mat='M_plastic', c=BLK) for i in range(5)]; m.box(.30, 1.9, -.75, .9, .2, 1.2, mat='M_enamel', c=W, bev=.04)
    # 運転席(右前)
    pl(m, -.42, .85, .45, .74, .1, .95, c=BL, bev=.02); m.box(-.42, 1.15, .92, .66, .6, .14, mat='M_paint', c=G, bev=.03); m.cellq((-.3, 1.35, .845), (-.56, 1.35, .845), (-.56, 1.45, .855), (-.3, 1.45, .855), 'gauge'); seat(m, -.42, .98, .12, .46, (.14, .14, .15), .5, True, .42); swheel(m, -.42, 1.48, .72, -.7, .16); [m.tube([(x, .9, z), (x, 2.35, z)], .025, 6, mat='M_enamel', c=(.12, .12, .12)) for x, z in ((-.78, .9), (-.06, .9), (-.78, -.25), (-.06, -.25))]; m.box(-.42, 2.38, .32, .95, .05, 1.4, mat='M_enamel', c=W, bev=.02); [m.box(x, 2.32, 1.0, .1, .08, .06, mat='M_lamp', cells={'+z': 'lamp_round'}) for x in (-.7, -.14)]
    # 刈取部: デバイダと引起し
    for i in range(5):
        x = -.66 + i * .33; m.extr([(1.0, .16), (1.95, .06), (2.02, .10), (1.75, .62), (1.35, 1.05), (1.15, 1.02)][::-1], x - .035, x + .035, mat='M_paint', c=G if i % 2 == 0 else (.8, .8, .8), axis='x'); 
    for i in range(4): x = -.495 + i * .33; m.box(x, .62, 1.48, .2, 1.05, .07, mat='M_enamel', c=W, rx=-.72); [m.box(x + (.09 if k % 2 else -.09), .25 + k * .1, 1.88 - k * .088, .14, .02, .04, mat='M_plastic', c=(.8, .75, .3)) for k in range(8)]
    m.box(0, .24, 1.35, 1.36, .1, .5, mat='M_metal', c=(.4, .4, .42)); m.box(0, .9, 1.12, 1.3, .3, .3, mat='M_paint', c=G, bev=.03)
    # 排出オーガ
    m.tube([(-.55, 1.6, -1.25), (-.55, 2.15, -1.25), (-.55, 2.28, -1.15), (-.45, 2.3, .2), (-.42 + .2, 2.55, 1.1)], .085, 10, mat='M_paint', c=G); m.tube([(-.22, 2.55, 1.1), (-.18, 2.3, 1.28)], [.09, .12], 10, mat='M_plastic', c=BLK); m.tube([(.6, 1.9, -1.2), (.6, 2.2, -1.25)], .04, 8, mat='M_metal', c=(.3, .28, .27)); [m.box(s * .55, .95, -1.55, .2, .1, .04, mat='M_lamp', cells={'-z': 'lamp_tail_h'}) for s in (1, -1)]; m.box(.3, .8, -1.6, .9, .5, .25, mat='M_plastic', c=BLK, rx=.3)
    SEAT(m, 0, -.42, 1.11, .14); LAMPS(m, .42, 2.32, 1.03, .55, .95, -1.57); m.EMP('BLADE', 0, .2, 1.9); m.COL(-.8, .8, .1, 2.0, -1.6, 1.0); m.COL(-.72, .72, .08, .9, 1.0, 2.0)
    with m.lod1(): m.bx(-.8, .8, .5, .75, -1.5, 1.1, mat='M_plastic', c=BL); m.bx(-.2, .8, .75, 2.0, -1.5, .25, mat='M_paint', c=G); m.bx(-.84, -.2, .75, 1.6, -1.5, -.4, mat='M_enamel', c=W); m.bx(-.75, -.1, .8, 1.4, .8, 1.0, mat='M_paint', c=G); m.bx(-.9, .05, 2.35, 2.4, -.4, 1.0, mat='M_enamel', c=W); m.bx(-.7, .7, .2, .9, 1.0, 1.7, mat='M_enamel', c=W); [m.bx(s * .55 - .21, s * .55 + .21, 0, .55, -1.35, 1.05, mat='M_tire', c=RUB) for s in (1, -1)]; [m.tube([(x, .9, z), (x, 2.35, z)], .03, 4, mat='M_plastic', c=BLK) for x, z in ((-.78, .9), (-.06, .9), (-.78, -.25), (-.06, -.25))]
@B('bulldozer', 'heavy')
def bulldozer(m):
    Y = WHITE; m.tintc = '#e0a812'; BL = (.12, .12, .12); m.sharp = 40; track(m, 'TRACK_L', .92, -1.6, 1.45, .92, .5); track(m, 'TRACK_R', -.92, -1.6, 1.45, .92, .5); m.box(0, .75, -.1, 1.3, .7, 2.9, mat='M_plastic', c=BL, bev=.04)
    m.box(0, 1.42, .75, 1.04, .75, 1.5, mat='M_paint', c=Y, bev=.06); m.box(0, 1.35, 1.52, .9, .8, .06, mat='M_plastic', c=BL, cells={'+z': 'grille'}); [m.box(s * .53, 1.4 + i * .08 - .2, .75, .015, .035, .9, mat='M_plastic', c=BLK) for s in (1, -1) for i in range(5)]; m.tube([(.28, 1.8, .55), (.28, 2.45, .55), (.28, 2.52, .48)], [.05, .05, .045], 9, mat='M_metal', c=(.28, .26, .25)); m.tube([(-.28, 1.8, .8), (-.28, 2.0, .8), (-.28, 2.02, .8), (-.28, 2.16, .8)], [.05, .05, .1, .1], 10, mat='M_plastic', c=BLK)
    # キャブ
    y0, y1 = 1.15, 2.78; za, zb = -1.35, -.05; w = .68; m.box(0, 1.1, (za + zb) / 2, 1.5, .3, 1.5, mat='M_paint', c=Y, bev=.04)
    for x in (-w, w): [m.box(x, (y0 + y1) / 2, z, .08, y1 - y0, .08, mat='M_paint', c=Y) for z in (za, (za + zb) / 2, zb)]; m.plain((lambda q: q if x > 0 else q[::-1])([(x, y0 + .4, zb), (x, y0 + .4, za), (x, y1 - .05, za), (x, y1 - .05, zb)]), 'M_carglass', WHITE); m.box(x, y0 + .25, (za + zb) / 2, .06, .4, zb - za, mat='M_paint', c=Y)
    m.plain([(-w, y0 + .55, zb), (w, y0 + .55, zb), (w, y1 - .05, zb), (-w, y1 - .05, zb)], 'M_carglass', WHITE); m.plain([(w, y0 + .55, za), (-w, y0 + .55, za), (-w, y1 - .05, za), (w, y1 - .05, za)], 'M_carglass', WHITE); m.box(0, y1 + .04, (za + zb) / 2, 1.62, .12, 1.6, mat='M_paint', c=Y, bev=.03); [m.box(x, y1 + .02, zb + .13, .14, .1, .08, mat='M_lamp', cells={'+z': 'lamp_round'}) for x in (-.5, .5)]; m.tube([(-.4, y1 + .1, -1), (-.4, y1 + .24, -1)], .07, 8, mat='M_lamp', cell='lamp_amber'); seat(m, 0, 1.3, -.72, .52, (.13, .13, .14), .6); pl(m, 0, 1.55, -.18, .9, .5, .16, c=BLK, bev=.03); [m.tube([(s * .36, 1.35, -.5), (s * .36, 1.72, -.46)], .014, 5, mat='M_metal', c=GRY) or m.sphere(s * .36, 1.74, -.455, .035, 6, 4, mat='M_plastic', c=BLK) for s in (1, -1)]; pl(m, 0, 1.24, -.6, 1.2, .05, 1.2)
    with m.part('BLADE', (0, .55, .1), dict(blade=1)):
        N = 8; bw = 1.55; zc = 2.02; pr = [(zc + .30 * (((i / N) - .5) * 2) ** 2, .05 + 1.05 * i / N) for i in range(N + 1)]; g = m.gid()
        for i in range(N): (z0, a), (z1, b) = pr[i], pr[i + 1]; m.plain([(-bw, a, z0), (bw, a, z0), (bw, b, z1), (-bw, b, z1)], 'M_paint', Y if i else (.62, .66, .9), g); m.plain([(bw, a, z0 - .07), (-bw, a, z0 - .07), (-bw, b, z1 - .07), (bw, b, z1 - .07)], 'M_paint', tuple(v * .8 for v in Y), g + 90000)
        for s in (1, -1): q = [(s * bw, y, z) for z, y in pr] + [(s * bw, y, z - .07) for z, y in pr[::-1]]; [m.plain((lambda f: f if s < 0 else f[::-1])([q[i], q[i + 1], q[-i - 2], q[-i - 1]]), 'M_paint', Y) for i in range(N)]; m.tube([(s * 1.26, .5, -.1), (s * 1.26, .42, 1.98)], .085, 6, mat='M_paint', c=Y); m.tube([(s * .45, 1.15, 1.45), (s * .7, .75, 1.98)], .05, 8, mat='M_metal', c=CHR); m.box(s * .6, .55, 1.95, .1, .9, .1, mat='M_paint', c=tuple(v * .8 for v in Y))
        m.plain([(-bw, pr[-1][1], pr[-1][0]), (bw, pr[-1][1], pr[-1][0]), (bw, pr[-1][1], pr[-1][0] - .07), (-bw, pr[-1][1], pr[-1][0] - .07)], 'M_paint', Y); m.cellq((-.55, .74, zc + .055), (.55, .74, zc + .055), (.55, 1.0, zc + .2), (-.55, 1.0, zc + .2), 'hazard')
    [m.box(s * .4, .75, -1.62, .18, .12, .05, mat='M_lamp', cells={'-z': 'lamp_tail_h'}) for s in (1, -1)]; m.box(0, .7, -1.62, .3, .3, .3, mat='M_plastic', c=BLK, bev=.04); SEAT(m, 0, 0, 1.43, -.7); LAMPS(m, .5, 2.8, .15, .4, .75, -1.65); m.COL(-1.17, 1.17, .05, 1.2, -1.6, 1.5); m.COL(-.75, .75, 1.2, 2.85, -1.4, .0); m.COL(-1.55, 1.55, .05, 1.1, 1.9, 2.3)
    with m.lod1(): [m.bx(s * .92 - .25, s * .92 + .25, 0, .92, -1.6, 1.45, mat='M_tire', c=(.1, .09, .08)) for s in (1, -1)]; m.bx(-.65, .65, .4, 1.2, -1.5, 1.3, mat='M_plastic', c=BL); m.bx(-.52, .52, 1.05, 1.8, 0, 1.5, mat='M_paint', c=Y); m.bx(-.7, .7, 1.2, 1.65, -1.35, -.05, mat='M_paint', c=Y); m.bx(-.68, .68, 1.65, 2.7, -1.33, -.07, mat='M_plastic', c=(.12, .14, .15)); m.bx(-.8, .8, 2.72, 2.84, -1.5, .1, mat='M_paint', c=Y); m.bx(-1.55, 1.55, .05, 1.1, 2.0, 2.15, mat='M_paint', c=Y); [m.bx(s * 1.26 - .08, s * 1.26 + .08, .35, .5, 0, 2, mat='M_paint', c=Y) for s in (1, -1)]
@B('horse', 'animal')
def horse(m):
    C = (1, 1, 1); D = (.30, .27, .27); m.tintc = '#6b3f22'; m.sharp = 70; L = (1, .95, .9)
    def limb(P, R, c, n=10, sq=1.0, cs=None):
        """楕円断面の滑らかなチューブ。R=[(横,縦)…]"""
        P = np.array([V(p) for p in P]); k = max(8, len(P) * 3); Q = bez(P, k); RX = np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(R)), [r[0] for r in R]); RY = np.interp(np.linspace(0, 1, k), np.linspace(0, 1, len(R)), [r[1] for r in R]); g = m.gid(); prev = None; pc = None
        for i in range(k):
            d = unit(Q[min(i + 1, k - 1)] - Q[max(i - 1, 0)]); u = unit(V(1, 0, 0) - d * d[0]); v = np.cross(d, u)
            rg = [Q[i] + u * RX[i] * math.cos(q) + v * RY[i] * math.sin(q) for q in np.arange(n) * 2 * PI / n]; cc = c if cs is None else tuple(np.array([np.interp(i / (k - 1), np.linspace(0, 1, len(cs)), [z[j] for z in cs]) for j in range(3)]))
            if prev is not None: m.ring(prev, rg, mat='M_coat', c=pc, c2=cc, smooth=g)
            else: m.cap(rg, mat='M_coat', c=cc, flip=True)
            prev = rg; pc = cc
        m.cap(prev, mat='M_coat', c=pc)
    limb([(0, 1.28, -.86), (0, 1.32, -.70), (0, 1.27, -.35), (0, 1.22, .05), (0, 1.24, .40), (0, 1.28, .66), (0, 1.26, .78)], [(.12, .14), (.26, .28), (.27, .30), (.28, .30), (.255, .31), (.19, .25), (.09, .12)], C, 14)
    with m.part('NECK', (0, 1.38, .62), dict(limb='neck')):
        limb([(0, 1.30, .52), (0, 1.52, .78), (0, 1.76, .98), (0, 1.90, 1.10)], [(.17, .27), (.125, .20), (.095, .145), (.08, .11)], C, 12)
        for i in range(9): t = i / 8; p = V(0, 1.50 + .50 * t, .60 + .40 * t); m.box(*p, .035, .14, .12, mat='M_coat', c=D, rx=-.75 + (i % 2) * .1, bev=.012)
    with m.part('HEAD', (0, 1.90, 1.08), dict(limb='head', parent='NECK')):
        limb([(0, 1.94, 1.02), (0, 1.90, 1.14), (0, 1.74, 1.34), (0, 1.60, 1.50), (0, 1.56, 1.55)], [(.07, .08), (.095, .125), (.068, .10), (.055, .072), (.035, .045)], C, 12, cs=[C, C, L, (.45, .42, .4), (.35, .33, .33)]); [m.lathe([(.032, 0), (.036, .04), (.02, .11), (0, .15)], s * .055, 1.97, 1.05, 7, mat='M_coat', c=C) or m.sphere(s * .078, 1.86, 1.19, .02, 7, 5, mat='M_paint', c=(.02, .015, .01)) for s in (1, -1)]; m.box(0, 1.98, 1.13, .05, .16, .04, mat='M_coat', c=D, rx=.6, bev=.012); m.box(0, 1.79, 1.335 + .015, .045, .24, .012, mat='M_coat', c=(.85, .82, .78), rx=.88) if False else None
        [m.tube([(s * .075, 1.70, 1.42), (s * .1, 1.87, 1.16), (s * .06, 1.96, 1.06)], .008, 4, mat='M_plastic', c=(.1, .05, .03)) for s in (1, -1)]; m.tube([(.078 * math.cos(q), 1.71 + .055 * math.sin(q), 1.405 + .06 * math.sin(q)) for q in np.arange(10) * PI / 5], .009, 4, mat='M_plastic', c=(.1, .05, .03), closed=True)
    for nm, sx, z, fr in (('LEG_FL', .15, .52, 1), ('LEG_FR', -.15, .52, 1), ('LEG_RL', .155, -.62, 0), ('LEG_RR', -.155, -.62, 0)):
        kn = .60 if fr else .62
        with m.part(nm, (sx, 1.12, z), dict(limb=nm)):
            if fr: limb([(sx * .8, 1.20, z), (sx, .95, z + .01), (sx, kn + .05, z + .02)], [(.085, .13), (.075, .10), (.048, .055)], C, 10)
            else: limb([(sx * .7, 1.26, z + .02), (sx, 1.02, z + .03), (sx, .80, z - .04), (sx, kn + .05, z - .13)], [(.11, .20), (.10, .17), (.07, .10), (.045, .065)], C, 10)
        zk = z + .02 if fr else z - .13
        with m.part(nm.replace('LEG', 'SHIN'), (sx, kn, zk), dict(limb=nm.replace('LEG', 'SHIN'), parent=nm)):
            zf = z + .0 if fr else z - .10; limb([(sx, kn + .06, zk), (sx, kn - .02, zk), (sx, .36, zf), (sx, .16, zf), (sx, .10, zf + .03)], [(.045, .05), (.05, .055), (.028, .036), (.037, .042), (.036, .045)], C, 9, cs=[C, C, D, D, D]); m.lathe([(.062, 0), (.058, .05), (.046, .10), (0, .11)], sx, 0, zf + .055, 10, mat='M_plastic', c=(.07, .06, .055))
    with m.part('TAIL', (0, 1.36, -.88), dict(limb='tail')): limb([(0, 1.38, -.84), (0, 1.32, -.98), (0, 1.02, -1.05), (0, .68, -1.02), (0, .5, -1.0)], [(.03, .03), (.045, .05), (.06, .07), (.05, .06), (.01, .01)], D, 7)
    # 鞍とゼッケン
    g = m.gid(); 
    for s in (1, -1):
        A = [(-.0, 1.545), (.17, 1.525), (.28, 1.41), (.325, 1.22), (.315, 1.0)]
        for i in range(4): (xa, ya), (xb, yb) = A[i], A[i + 1]; q = [(s * xa, ya + .015, .28), (s * xb, yb + .015, .28), (s * xb, yb + .015, -.30), (s * xa, ya + .015, -.30)]; m.plain(q if s > 0 else q[::-1], 'M_plastic', (.85, .86, .88), g); 
        with m.at(s * .312, 1.17, 0, s * PI / 2): m.cellq((-.13, -.11, .005), (.13, -.11, .005), (.13, .11, .005), (-.13, .11, .005), 'sg_kakashi') if False else None
        m.tube([(s * .24, 1.42, .05), (s * .32, 1.05, .10), (s * .33, .95, .10)], .012, 4, mat='M_plastic', c=(.12, .06, .03)); m.tube([(s * .33, .95, .10), (s * .30, .86, .06), (s * .30, .86, .14)], .01, 4, mat='M_metal', c=CHR, closed=True)
    m.box(0, 1.585, -.05, .28, .06, .44, mat='M_plastic', c=(.16, .07, .035), bev=.028); m.box(0, 1.625, -.25, .24, .07, .08, mat='M_plastic', c=(.16, .07, .035), bev=.03); [m.tube([(s * .06, 1.60, 1.44 - .02), (s * .12, 1.55, 1.0), (s * .1, 1.68, .45)], .006, 3, mat='M_plastic', c=(.1, .05, .03)) for s in (1, -1)]
    SEAT(m, 0, 0, 1.60, -.02); m.COL(-.3, .3, .85, 1.6, -.95, .85); m.COL(-.12, .12, 1.4, 2.0, .8, 1.5)
    with m.lod1(): m.box(0, 1.25, -.05, .5, .58, 1.5, mat='M_coat', c=C, bev=.1); m.box(0, 1.6, .84, .2, .75, .36, mat='M_coat', c=C, rx=.6, bev=.05); m.box(0, 1.78, 1.28, .17, .22, .58, mat='M_coat', c=C, rx=.8, bev=.04); [m.box(x, .5, z, .1, 1.0, .13, mat='M_coat', c=C, skip='-y') for x in (.15, -.15) for z in (.52, -.7)]; m.box(0, 1.0, -.98, .08, .75, .1, mat='M_coat', c=D)
