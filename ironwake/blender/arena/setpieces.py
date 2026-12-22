"""blender/arena/setpieces.py - wave B: the large PLAYABLE landmarks of the pier deck.

Everything here is authored in GAME coordinates (x, y-up, z) as one-off world geometry and brings its own
box colliders, so routes and sightlines are part of the piece:

  hero_furnace   Furnace No.7 on the launch axis (22, 101): tower + cast deck + two spouts. The falling metal
                 itself is runtime FX (FX_pour markers -> src/world/slagworks.js)
  melt_channel   low steel-lipped runner flush with the deck (no collider: a rig strides over it), bridged by
                 crossing plates. Emits FX_melt markers = the line lights of the analytic melt glow
  gantry_deck    east: a raised loading deck (top 14 m) over the yard track, ramp, 12.8 m clear underneath
  breached_hall  west: a shell-torn casthouse a rig walks (or boosts, through the roof) into
  fallen_bridge  north: the ore stocking bridge, one leg gone, girder down = a 16 deg ramp to 40 m
  step_stack     container stack stepped in 2.6 m rises
"""
import math
import random

import akit as A
from akit import G, P, Geo
from farkit import _truss2
from pieces import V, beam, bx, cheap_ladder, flood, quad, rail_line, tube

PI = math.pi


def gb(sx, sy, sz, x, y, z, mat, bev=0.0):
    """Axis-aligned box, game coords: full size (x, up, z), centre."""
    return bx(sx, sz, sy, tuple(G(x, y, z)), mat=mat, bev=bev)


def gs(sx, sy, sz, x, y0, z, mat, bev=0.0):
    """Same, standing on y0."""
    return gb(sx, sy, sz, x, y0 + sy / 2, z, mat, bev)


def gm(a, b, w, h, mat):
    """Member between two game points."""
    return beam(tuple(G(*a)), tuple(G(*b)), w, h, mat)


def gquad(a, b, c, d, mat):
    return quad(G(*a), G(*b), G(*c), G(*d), mat)


_GL = [0]


def emerg(g, x, y, z, s=0.7):
    """Red emergency beacon (runtime: dark while the sector has power, a rotating sweep without)."""
    g.merge(gb(s * 1.3, 0.25, s * 1.3, x, y - 0.12, z, 'steel:dark'))
    g.merge(gb(s, s, s, x, y + s / 2, z, 'glow:emerg'))
    _GL[0] += 1
    A.marker(f'FX_glare_{_GL[0]}', (x, y + s / 2, z), 0.0)['r'] = 1.0


EMERG = (1.0, 0.012, 0.03)


# ------------------------------------------------------------------------------------ molten metal
def melt_channel(BA, pts, width=5.0, lip=0.35, plates=(), power=1.0, name='melt'):
    """Runner along game points: steel lips, refractory shoulders, melt surface (flow UVs along the path)."""
    g = Geo()
    y = pts[0][1]
    for i in range(len(pts) - 1):
        (ax, _, az), (bx_, _, bz) = pts[i], pts[i + 1]
        L = math.hypot(bx_ - ax, bz - az)
        dx, dz = (bx_ - ax) / L, (bz - az) / L
        sx, sz = -dz, dx
        for s in (-1, 1):
            o = width / 2 + 0.45
            g.merge(gm((ax + sx * s * o, y + lip / 2, az + sz * s * o), (bx_ + sx * s * o, y + lip / 2, bz + sz * s * o), 0.9, lip, 'concrete:soot'))
            o = width / 2 + 0.98
            g.merge(gm((ax + sx * s * o, y + lip * 0.6, az + sz * s * o), (bx_ + sx * s * o, y + lip * 0.6, bz + sz * s * o), 0.22, lip * 1.35, 'steel:rust'))
        w = width / 2 + 0.05
        # first edge = flow direction (u); winding faces up
        p = [(ax + sx * w, y + 0.1, az + sz * w), (bx_ + sx * w, y + 0.1, bz + sz * w), (bx_ - sx * w, y + 0.1, bz - sz * w), (ax - sx * w, y + 0.1, az - sz * w)]
        q = Geo.from_pydata([tuple(G(*v)) for v in p], [(0, 1, 2, 3)], 'slag')
        q.bm.normal_update()
        if next(iter(q.bm.faces)).normal.z < 0:
            p = [p[3], p[2], p[1], p[0]]
            q = Geo.from_pydata([tuple(G(*v)) for v in p], [(0, 1, 2, 3)], 'slag')
        g.merge(q)
        BA.fx_melt((ax, y + 0.4, az), (bx_, y + 0.4, bz), width, power)
    for (x, z, along_x) in plates:      # crossing plates: 8 m of ribbed deck over the runner
        W, L = 8.0, width + 5.0
        sx, sz = (W, L) if along_x else (L, W)
        g.merge(gs(sx, 0.22, sz, x, y + lip + 0.02, z, 'trim:grating'))
        for s in (-1, 1):
            if along_x:
                g.merge(gs(0.4, 0.4, sz, x + s * W / 2, y + lip - 0.05, z, 'steel:yellow'))
            else:
                g.merge(gs(sx, 0.4, 0.4, x, y + lip - 0.05, z + s * W / 2, 'steel:yellow'))
    A.unique(name, g, weighted=False)


def melt_pool(BA, x, z, rx, rz, y=0.0, lip=0.5, power=1.4, name='meltpool'):
    g = Geo()
    g.merge(Geo.from_pydata([tuple(G(x - rx, y + 0.12, z + rz)), tuple(G(x + rx, y + 0.12, z + rz)), tuple(G(x + rx, y + 0.12, z - rz)), tuple(G(x - rx, y + 0.12, z - rz))],
                            [(0, 1, 2, 3)], 'slag'))
    for s in (-1, 1):
        g.merge(gs(2 * rx + 3.0, lip, 1.5, x, y, z + s * (rz + 0.75), 'concrete:soot', 0.08))
        g.merge(gs(1.5, lip, 2 * rz, x + s * (rx + 0.75), y, z, 'concrete:soot', 0.08))
        g.merge(gs(2 * rx + 3.4, lip * 1.25, 0.25, x, y, z + s * (rz + 1.6), 'steel:rust'))
    A.unique(name, g, weighted=False)
    BA.fx_melt((x - rx * 0.6, y + 0.5, z), (x + rx * 0.6, y + 0.5, z), rz * 1.6, power)


# ------------------------------------------------------------------------------------ Furnace No.7
def hero_furnace(BA, x=22.0, z=101.0, sc=0.9):
    M = A.xform((x, 0.0, z), yaw=0.0, scale=sc)
    for part in ('bf_core', 'bf_topB'):
        A.inst(part, M=M, collide=False)
    hw = 16.5 * sc
    A.collider((x, 33.0 * sc, z), (2 * hw, 66.0 * sc, 2 * hw))
    A.collider((x, 72.0 * sc, z), (16.0 * sc, 14.0 * sc, 14.0 * sc))
    BA.foot('bld', x, z, 2 * hw + 4, 2 * hw + 4)
    BA.fx_smoke(x - 1.5, 90.0 * sc, z, 2.6, 110.0, 2)
    g = Geo()
    # cast deck: a cantilevered floor on the south face at the 32 m level, on raking struts
    yd, zf = 32.0, z - hw                                    # deck top, south face of the tower
    z1 = zf - 10.0
    g.merge(gb(34.0, 1.4, 10.6, x, yd - 0.7, zf - 4.9, 'concrete:dark', 0.08))
    g.merge(gb(34.4, 1.8, 0.35, x, yd - 0.7, z1 - 0.35, 'trim:hazard'))
    for k in range(4):
        xx = x - 15.0 + k * 10.0
        g.merge(gm((xx, yd - 1.6, z1 + 0.6), (xx, yd - 13.0, zf + 0.6), 1.1, 1.3, 'steel:crane'))
        g.merge(gm((xx, yd - 1.7, z1 + 0.6), (xx, yd - 1.7, zf + 0.5), 0.8, 0.9, 'steel:crane'))
    g.merge(gb(33.0, 1.6, 1.4, x, yd - 13.2, zf + 0.5, 'steel:crane'))       # ledger the struts bear on
    for s in (-1, 1):                                        # deck side walls + heat shields between the spouts
        g.merge(gs(0.6, 3.4, 9.6, x + s * 16.6, yd, zf - 4.8, 'steel:oxide'))
        g.merge(gs(5.5, 4.2, 0.4, x + s * 13.8, yd, z1 + 0.1, 'corr:rust'))
    g.merge(gs(4.0, 5.4, 0.5, x, yd, z1 + 0.1, 'corr:rust'))
    # fume hood over the taphole, two uptake ducts
    g.merge(gb(26.0, 2.2, 7.0, x, yd + 13.0, zf - 3.0, 'steel:oxide'))
    g.merge(gb(26.4, 0.5, 7.4, x, yd + 14.3, zf - 3.0, 'steel:dark'))
    for s in (-1, 1):
        g.merge(gs(0.7, 12.0, 0.7, x + s * 12.0, yd, z1 + 4.0, 'steel:crane'))
        g.merge(tube(tuple(G(x + s * 8.0, yd + 14.0, zf - 3.0)), tuple(G(x + s * 8.0, yd + 34.0, zf + 1.0)), 1.3, 'steel:rust', 14))
        g.merge(flood(*tuple(G(x + s * 9.0, yd + 11.2, z1 + 3.0)), 0.0))
    # two spouts: refractory-lined troughs that overhang the deck edge, hot metal running in them
    pours = []
    for (dx, r) in ((-6.0, 1.75), (6.5, 1.3)):
        xs = x + dx
        g.merge(gb(4.0, 1.0, 14.0, xs, yd + 0.4, zf - 7.0, 'steel:dark'))
        for s in (-1, 1):
            g.merge(gb(0.8, 1.7, 14.0, xs + s * 1.7, yd + 1.1, zf - 7.0, 'concrete:soot'))
        w = 1.35
        ye, ze = yd + 1.35, zf - 14.1
        g.merge(Geo.from_pydata([tuple(G(*v)) for v in ((xs + w, ye + 0.5, zf), (xs + w, ye, ze), (xs - w, ye, ze), (xs - w, ye + 0.5, zf))],
                                [(3, 2, 1, 0)], 'slag'))
        pours.append((xs, ye, ze + 0.3, r))
    g.merge(rail_line([tuple(G(x + 2.6 - 6 + 0.5, yd, z1 + 0.4)), tuple(G(x + 6.5 - 2.8, yd, z1 + 0.4))], h=1.2, post=2.0, r=0.07))
    for dy in (9.0, 20.5):                                   # service ring lights / beacons on the south columns
        for s in (-1, 1):
            emerg(g, x + s * 15.2 * sc, dy, zf - 1.3, 0.8)
    g.merge(cheap_ladder(yd, 0, 0, 0, facing=0.0).transform(A.xform((x + 17.3, 0.0, zf - 2.0))) or Geo())
    A.unique('no7_castdeck', g)
    A.collider((x, yd - 0.7, zf - 4.9), (34.0, 1.6, 10.6))
    A.collider((x, yd + 13.2, zf - 3.0), (26.0, 3.0, 7.0))
    for s in (-1, 1):
        A.collider((x + s * 16.6, yd + 1.7, zf - 4.8), (0.8, 3.4, 9.6))
    # receiving basin under the spouts; it drains into the yard runner
    zb = z1 - 3.8
    melt_pool(BA, x, zb, 12.0, 5.2, lip=0.9, power=2.2, name='no7_basin')
    for (xs, y1, zs, r) in pours:
        BA.fx_pour(xs, y1, zs, 0.2, r)
    BA.fx_melt((x - 6.0, 3.0, zb), (x - 6.0, yd, zb), 9.0, 3.0)      # the falling metal as a line light
    BA.foot('slag', x, zb, 30, 14)
    return zb - 5.2                                          # south rim of the basin


# ------------------------------------------------------------------------------------ gantry deck
def gantry_deck(BA, x0=46.0, x1=114.0, z=-121.0, w=24.0, top=14.0):
    g = Geo()
    cx, L = (x0 + x1) / 2, x1 - x0
    zs = (z - w / 2 + 1.6, z + w / 2 - 1.6)
    ye = 'steel:yellow'
    # deck: slab panels on two plate girders + cross beams, kerb hazard bands
    g.merge(gb(L, 0.5, w, cx, top - 0.25, z, 'concrete:grey', 0.05))
    for zz in zs:
        g.merge(gb(L, 1.6, 0.9, cx, top - 1.3, zz, ye))
        g.merge(gb(L, 0.2, 1.5, cx, top - 2.05, zz, ye))
    for k in range(12):
        g.merge(gb(0.5, 0.9, w - 1.0, x0 + 1.5 + k * (L - 3) / 11, top - 0.95, z, 'steel:dark'))
    for s in (-1, 1):
        g.merge(gb(L + 0.1, 0.9, 0.12, cx, top - 0.55, z + s * (w / 2 + 0.04), 'trim:hazard'))
    xs = [x0 + 2 + k * (L - 4) / 3 for k in range(4)]
    for i, x in enumerate(xs):
        for zz in zs:
            g.merge(gs(1.8, top - 2.1, 1.8, x, 0, zz, ye))
            g.merge(gs(3.4, 1.3, 3.4, x, 0, zz, 'concrete:grey', 0.1))
            g.merge(gb(1.9, 3.0, 1.9, x, 3.0, zz, 'trim:hazard'))
            for s in (-1, 1):                                # knee braces
                if x0 + 4 < x + s * 5 < x1 - 4:
                    g.merge(gm((x + s * 0.8, top - 6.5, zz), (x + s * 5.0, top - 2.0, zz), 0.7, 0.7, ye))
            A.collider((x, (top - 1.4) / 2, zz), (2.4, top - 1.4, 2.4))
        if i in (0, 3):                                      # portal bracing on the gable frames only (lanes stay open)
            g.merge(gb(0.8, 1.2, w - 3, x, top - 2.4, z, ye))
    A.collider((cx, top - 0.75, z), (L, 1.5, w))
    # ramp down to the south apron
    rx, rw, run = x0 + 9.0, 15.0, 36.0
    z0 = z - w / 2
    a, b = (rx, top - 0.3, z0 + 0.2), (rx, -0.35, z0 - run)
    g.merge(gm(a, b, rw, 0.6, 'concrete:grey'))
    for s in (-1, 1):
        o = s * (rw / 2 - 0.3)
        g.merge(gm((rx + o, top - 0.9, z0), (rx + o, 0.1, z0 - run + 1.5), 0.7, 1.7, ye))
    n = 9
    for k in range(n):                                       # anti-slip cleats
        t = (k + 0.7) / n
        yy, zz = top * (1 - t) + 0.02, z0 - run * t
        g.merge(gb(rw - 1.6, 0.16, 0.5, rx, yy, zz, 'steel:dark'))
    for t in (0.3, 0.62):
        for s in (-1, 1):
            yy = top * (1 - t)
            g.merge(gs(1.2, yy - 0.6, 1.2, rx + s * 6.0, 0, z0 - run * t, ye))
    ang = math.atan2(top, run)
    ln = math.hypot(top, run)
    nz, ny = -math.sin(ang), math.cos(ang)                   # slab normal (game z, y); collider sits below the surface
    A.collider((rx, top / 2 - ny * 1.0, z0 - run / 2 - nz * 1.0), (rw, 2.0, ln), pitch=ang)
    # railing with a torn gap, cover on deck: control cabin, crates, a jib crane
    y = top
    g.merge(rail_line([tuple(G(x0 + 18, y, z - w / 2 + 0.3)), tuple(G(x1 - 14, y, z - w / 2 + 0.3))], h=1.5, post=4.0, r=0.1, mat=ye, post_mat=ye))
    g.merge(rail_line([tuple(G(x0 + 0.4, y, z - w / 2 + 0.5)), tuple(G(x0 + 0.4, y, z + w / 2 - 0.4)), tuple(G(cx - 12, y, z + w / 2 - 0.4))], h=1.5, post=4.0, r=0.1, mat=ye, post_mat=ye))
    g.merge(gm((cx - 12, y + 1.5, z + w / 2 - 0.4), (cx - 7, y - 1.2, z + w / 2 + 1.2), 0.18, 0.18, ye))
    g.merge(rail_line([tuple(G(cx + 8, y, z + w / 2 - 0.4)), tuple(G(x1 - 0.4, y, z + w / 2 - 0.4))], h=1.5, post=4.0, r=0.1, mat=ye, post_mat=ye))
    hx, hz = x1 - 6.0, z - 5.0
    g.merge(gs(9.0, 7.5, 10.0, hx, y, hz, 'corr:cream'))
    g.merge(gs(9.8, 0.5, 10.8, hx, y + 7.5, hz, 'steel:dark'))
    g.merge(gb(0.12, 2.2, 7.6, hx - 4.55, y + 4.9, hz, 'trim:window_lit'))
    g.merge(gb(7.0, 2.2, 0.12, hx, y + 4.9, hz + 5.05, 'trim:window'))
    g.merge(gb(0.14, 1.2, 10.0, hx - 4.56, y + 0.9, hz, 'trim:hazard2'))
    A.collider((hx, y + 4.0, hz), (9.0, 8.0, 10.0))
    emerg(g, hx - 3.6, y + 8.0, hz + 4.2)
    jx, jz = cx + 2.0, z + 6.0
    g.merge(gs(2.6, 15.0, 2.6, jx, y, jz, 'steel:crane'))
    g.merge(gb(3.4, 1.0, 3.4, jx, y + 15.3, jz, 'steel:dark'))
    _truss2(g, G(jx - 2, y + 17.0, jz - 1.0), G(jx - 21, y + 21.0, jz + 9.0), 1.8, 1.8, 7, 0.4, 0.26, mat='steel:crane')
    g.merge(gs(4.0, 2.4, 3.0, jx + 3.0, y + 15.8, jz + 1.4, 'steel:dark'))
    g.merge(gm((jx - 20.5, y + 20.0, jz + 8.7), (jx - 20.5, 3.0, jz + 8.7), 0.22, 0.22, 'steel:dark'))
    g.merge(gb(2.0, 2.4, 2.0, jx - 20.5, 3.2, jz + 8.7, 'steel:yellow'))
    A.collider((jx, y + 8.0, jz), (2.8, 16.0, 2.8))
    for (bxx, bz, sx, sy, sz, m) in ((x0 + 27, z + 6.5, 6.0, 3.4, 3.0, 'steel:green'), (x0 + 30.5, z - 6.0, 3.0, 4.2, 5.0, 'steel:grey'), (cx + 14, z + 2.0, 7.0, 2.6, 3.0, 'corr:c_orange')):
        g.merge(gs(sx, sy, sz, bxx, y, bz, m, 0.05))
        g.merge(gs(sx + 0.2, 0.25, sz + 0.2, bxx, y + sy, bz, 'steel:dark'))
        A.collider((bxx, y + sy / 2, bz), (sx, sy, sz))
    for (ex, ez) in ((x0 + 1.0, zs[1]), (x1 - 1.0, zs[1])):
        emerg(g, ex, top - 3.2, ez + 1.4)
    for x in xs[1:3]:                                         # work lights under the deck
        g.merge(gb(2.4, 0.2, 0.7, x, top - 2.3, z, 'glow:sodium'))
        BA.fx_light(x, 0.0, z, 13.0, BA.SODIUM, 0.2)
    A.unique('gantrydeck', g)
    d = Geo()
    d.merge(BA.decal_quad('num07', 'yellow', cx - 10, z, 13, 8, 0.0, top + 0.02))
    d.merge(BA.decal_quad('scorch', 'soot', cx + 5, z + 8, 12, 10, 0.4, top + 0.03))
    for k in range(3):
        d.merge(BA.decal_quad('stain', 'rust', x0 + 14 + k * 21, z + (-1) ** k * 5, 9, 7, k * 1.1, top + 0.015))
    A.unique('gantrydeck_decals', d, weighted=False, noshadow=True)
    BA.foot('trestle', cx, z, L, w)
    BA.foot('cover', rx, z0 - run / 2, rw, run)


# ------------------------------------------------------------------------------------ breached casthouse
def breached_hall(BA, x0=-84.0, x1=-40.0, z0=-81.0, z1=-55.0, H=23.0):
    """Portal-frame casthouse 44 x 26 m. South wall blown out over two bays, east gable torn open, north door
    onto the melt pool, the middle roof bay gone: walk in from three sides, boost out through the roof."""
    rs = random.Random(2207)
    g = Geo()
    fr, cl, rf = 'steel:slate', 'corr:blue', 'corr:oxide'
    nb = 4
    bay = (x1 - x0) / nb
    zc, D = (z0 + z1) / 2, z1 - z0
    ridge = H + 3.2
    for i in range(nb + 1):
        x = x0 + i * bay
        for zz in (z0, z1):
            g.merge(gs(1.3, H, 1.5, x, 0, zz, fr))
            g.merge(gs(2.4, 0.9, 2.6, x, 0, zz, 'concrete:grey', 0.08))
            A.collider((x, H / 2, zz), (1.6, H, 1.8))
        g.merge(gm((x, H, z0), (x, ridge, zc), 0.8, 1.1, fr))
        g.merge(gm((x, ridge, zc), (x, H, z1), 0.8, 1.1, fr))
        g.merge(gm((x, H - 0.4, z0), (x, H - 0.4, z1), 0.6, 0.6, fr))
        for k in range(5):
            zz = z0 + D * (k + 0.5) / 5
            zz2 = z0 + D * (k + 1) / 5
            yy = H + (ridge - H) * (1 - abs(zz2 - zc) / (D / 2))
            if k < 4:
                g.merge(gm((x, H - 0.4, zz), (x, yy, zz2), 0.35, 0.35, fr))
    for zz in (z0, z1):                                       # eaves + crane runway beams
        g.merge(gb(x1 - x0, 0.9, 0.8, (x0 + x1) / 2, H - 0.3, zz, fr))
        s = 1 if zz < zc else -1
        g.merge(gb(x1 - x0, 1.3, 0.8, (x0 + x1) / 2, H - 5.5, zz + s * 1.5, 'steel:crane'))

    def wall(xa, xb, z, y0, y1, var, solid=True, ragged=0.0):
        """Sheeted panel run on an X wall; ragged = torn sheet ends hanging at the breach side."""
        g.merge(gs(xb - xa, y1 - y0, 0.18, (xa + xb) / 2, y0, z, var))
        for yy in (y0 + 0.2, y1 - 0.3):
            g.merge(gb(xb - xa, 0.3, 0.45, (xa + xb) / 2, yy, z, fr))
        face = -1 if z < zc else 1
        n = max(2, round((xb - xa) / 1.85))
        if var.startswith('corr'):                            # standing seams + exposed girts: reads as cladding at 200 m
            for k in range(1, n):
                g.merge(gb(0.26, y1 - y0 - 0.5, 0.2, xa + (xb - xa) * k / n, (y0 + y1) / 2, z + face * 0.14, var))
            m = max(1, round((y1 - y0) / 5.0))
            for k in range(1, m):
                g.merge(gb(xb - xa, 0.35, 0.3, (xa + xb) / 2, y0 + (y1 - y0) * k / m, z - face * 0.22, fr))
            if y1 - y0 > 12:                                  # translucent roof-light band + painted base course
                g.merge(gb(xb - xa - 1.6, 1.5, 0.1, (xa + xb) / 2, y1 - 2.0, z + face * 0.27, 'trim:window'))
                g.merge(gb(xb - xa, 3.0, 0.34, (xa + xb) / 2, y0 + 1.5, z + face * 0.06, 'concrete:grey' if y0 < 1 else 'corr:cream'))
        if solid:
            A.collider(((xa + xb) / 2, (y0 + y1) / 2, z), (xb - xa, y1 - y0, 0.8))
        if ragged:
            n = 4
            for k in range(n):
                hh = (y1 - y0) / n
                ln = rs.uniform(0.6, 3.4) * abs(ragged)
                xe = xb if ragged > 0 else xa
                sg = 1 if ragged > 0 else -1
                bend = rs.uniform(0.3, 1.5) * rs.choice((-1, 1))
                ya, yb = y0 + k * hh + 0.1, y0 + (k + 1) * hh - 0.1
                g.merge(gquad((xe, ya, z), (xe + sg * ln, ya + 0.3, z + bend), (xe + sg * ln * 0.7, yb, z + bend * 0.6), (xe, yb, z), var))
                g.merge(gquad((xe, yb, z), (xe + sg * ln * 0.7, yb, z + bend * 0.6), (xe + sg * ln, ya + 0.3, z + bend), (xe, ya, z), var))
    o = 0.95
    # south wall: bay 0 whole, bays 1-2 blown out (header sheet left over bay 1), bay 3 upper half
    wall(x0, x0 + bay, z0 - o, 0.0, H, cl, ragged=0.8)
    wall(x0 + bay, x0 + 2 * bay, z0 - o, 17.0, H, cl, ragged=0.9)
    wall(x1 - bay, x1, z0 - o, 0.0, 7.5, 'concrete:grey')
    wall(x1 - bay, x1, z0 - o, 15.5, H, cl, ragged=-0.8)
    g.merge(gb(8.4, 2.6, 0.1, x0 + bay / 2, 19.0, z0 - o - 0.14, 'trim:window_lit'))
    g.merge(gb(9.0, 2.6, 0.12, x0 + bay / 2, 2.0, z0 - o - 0.14, 'trim:hazard'))
    g.merge(gb(6.0, 1.6, 0.1, x0 + bay / 2, 14.0, z0 - o - 0.14, 'trim:stencil@pier07'))
    # north wall: door in bay 1-2 toward the melt pool
    wall(x0, x0 + bay, z1 + o, 0.0, H, cl)
    wall(x0 + bay, x1 - bay, z1 + o, 16.5, H, cl)
    wall(x1 - bay, x1, z1 + o, 0.0, H, cl, ragged=0.0)
    g.merge(gb(9.0, 2.4, 0.1, x1 - bay / 2, 19.0, z1 + o + 0.14, 'trim:window_lit'))
    # west gable: sheeted, 12 m door; east gable: torn open
    for (za, zb, ya, yb) in ((z0, zc - 6.0, 0.0, H), (zc + 6.0, z1, 0.0, H), (zc - 6.0, zc + 6.0, 15.0, H)):
        g.merge(gs(0.18, yb - ya, zb - za, x0 - o, ya, (za + zb) / 2, cl))
        for k in range(1, 4):
            g.merge(gb(0.2, yb - ya - 0.4, 0.26, x0 - o - 0.14, (ya + yb) / 2, za + (zb - za) * k / 4, cl))
        A.collider((x0 - o, (ya + yb) / 2, (za + zb) / 2), (0.8, yb - ya, zb - za))
    for s in (-1, 1):
        g.merge(gb(0.12, 14.0, 1.2, x0 - o - 0.15, 7.0, zc + s * 6.7, 'trim:hazard2'))
    g.merge(gs(0.18, 8.0, 7.0, x1 + o, H - 8.0, z1 - 3.5, cl))
    g.merge(gquad((x1 + o, H - 8.0, z1 - 7.0), (x1 + o, H - 8.0, z1), (x1 + o + 1.6, H - 13.0, z1 - 0.6), (x1 + o + 0.8, H - 11.5, z1 - 6.0), cl))
    g.merge(gquad((x1 + o + 0.8, H - 11.5, z1 - 6.0), (x1 + o + 1.6, H - 13.0, z1 - 0.6), (x1 + o, H - 8.0, z1), (x1 + o, H - 8.0, z1 - 7.0), cl))
    # roof: bays 0 and 3 sheeted, bay 1 half, bay 2 gone; colliders for the sheeted ones
    sl = math.atan2(ridge - H, D / 2)
    for (xa, xb, sides) in ((x0 - 1, x0 + bay, (-1, 1)), (x0 + bay, x0 + 2 * bay - 2.5, (1,)), (x1 - bay, x1 + 1, (-1, 1))):
        for s in sides:
            g.merge(gm(((xa + xb) / 2, H + 0.75, zc + s * (D / 2 + 1.2)), ((xa + xb) / 2, ridge + 0.95, zc), xb - xa, 0.18, rf))
            A.collider(((xa + xb) / 2, (H + ridge) / 2 + 0.4, zc + s * (D / 4 + 0.3)), (xb - xa, 0.9, D / 2 / math.cos(sl) + 1.0), pitch=-s * sl)
    for k in range(3):                                       # purlins bridging the hole
        zz = zc + (-0.7 + 0.7 * k) * D / 2
        yy = H + (ridge - H) * (1 - abs(zz - zc) / (D / 2)) + 0.7
        g.merge(gb(2 * bay, 0.35, 0.35, x0 + 2 * bay, yy, zz, fr))
    # overhead travelling crane, jumped off its runway: one end up, one end on the slab
    pa, pb = (x0 + 2.45 * bay, H - 4.6, z1 - 1.5), (x0 + 2.8 * bay, 2.0, z0 + 3.0)
    for dx in (-1.6, 1.6):
        g.merge(gm((pa[0] + dx, pa[1], pa[2]), (pb[0] + dx, pb[1], pb[2]), 1.1, 2.0, 'steel:yellow'))
    for t in (0.12, 0.5, 0.86):
        p = [pa[i] + (pb[i] - pa[i]) * t for i in range(3)]
        g.merge(gb(4.4, 0.9, 1.0, p[0], p[1], p[2], 'steel:dark'))
    d = [pb[i] - pa[i] for i in range(3)]
    Lh = math.hypot(d[0], d[2])
    A.collider(tuple((pa[i] + pb[i]) / 2 for i in range(3)), (4.4, 2.2, math.hypot(Lh, d[1])), yaw=math.atan2(d[0], d[2]), pitch=math.atan2(d[1], Lh))
    # inside: ingot moulds on the floor, ladle stand
    for k in range(3):
        g.merge(gs(3.0, 2.6, 2.2, x0 + 2.8 + k * 3.4, 0, z1 - 4.0, 'steel:rust', 0.06))
        g.merge(gb(2.2, 0.06, 1.4, x0 + 2.8 + k * 3.4, 2.63, z1 - 4.0, 'glow:furnace' if k in (1, 2) else 'heap:slag'))
    A.collider((x0 + 6.2, 1.3, z1 - 4.0), (9.8, 2.6, 2.2))
    for (x, z) in ((x0 + 1.4, z0 - 2.0), (x1 + 0.2, z1 + 2.0)):
        emerg(g, x, 9.0, z)
        g.merge(gb(0.4, 0.4, 1.6, x, 8.7, z + (0.7 if z < zc else -0.7), 'steel:dark'))
    # rubble fans at the breach
    for k in range(9):
        s = rs.uniform(0.7, 2.0)
        c = bx(s * 1.6, s * 1.1, s * 0.7, (0, 0, 0), mat='concrete:' + rs.choice(('grey', 'dark')))
        c.transform(A.xform((x0 + bay + rs.uniform(1, 20), s * 0.25, z0 - rs.uniform(-1.5, 4.5)), yaw=rs.uniform(0, 6.2), pitch=rs.uniform(-0.4, 0.4), roll=rs.uniform(-0.3, 0.3)))
        g.merge(c)
    A.unique('breachedhall', g)
    BA.fx_light(x0 + bay * 1.5, 0.0, z1 - 5.0, 12.0, BA.FIRE, 0.4)
    BA.foot('bld', (x0 + x1) / 2, zc, x1 - x0 + 4, D + 4)
    dd = Geo()
    dd.merge(BA.decal_quad('scorch', 'soot', x0 + 1.6 * bay, z0 - 3.0, 18, 13, 0.3, 0.11))
    A.unique('breachedhall_d', dd, weighted=False, noshadow=True)


# ------------------------------------------------------------------------------------ fallen ore bridge
def fallen_bridge(BA, xa=-74.0, xb=60.0, z=150.0, ytop=40.0):
    """The ore stocking bridge after its pendulum leg went: the girder hinges on the rigid A-frame leg and lies
    with its nose in the slab. Its walkway deck is a 16 deg road from the quay containers up to 47 m."""
    g = Geo()
    col = 'steel:crane'
    y1 = -6.6                                                 # the nose is ploughed in: the road starts at deck level
    a, b = (xa - 12.0, ytop + 12.0 * (ytop - y1) / (xb - xa), z), (xb, y1, z)
    dx, dy = b[0] - a[0], b[1] - a[1]
    L = math.hypot(dx, dy)
    nx, ny = -dy / L, dx / L                                  # girder normal in the x-y plane (points up)

    def at(t, up=0.0, zz=0.0):
        return (a[0] + dx * t + nx * up, a[1] + dy * t + ny * up, z + zz)
    W, Hh = 10.0, 7.0
    for zz in (-W / 2, W / 2):
        _truss2(g, G(*at(0, Hh / 2, zz)), G(*at(1, Hh / 2, zz)), Hh, 1.5, 24, 0.75, 0.42, mat=col)
    for k in range(13):
        g.merge(gm(at(k / 12, 0.0, -W / 2), at(k / 12, 0.0, W / 2), 0.8, 0.8, col))
        g.merge(gm(at(k / 12, Hh, -W / 2), at(k / 12, Hh, W / 2), 0.8, 0.8, col))
    # road deck on the top chord: plates with two missing (the lattice shows, the collider goes on)
    n = 16
    for k in range(n):
        if k in (5, 11):
            continue
        g.merge(gm(at((k + 0.03) / n, Hh + 0.55), at((k + 0.97) / n, Hh + 0.55), W - 1.0, 0.25, 'trim:grating' if k % 3 else 'steel:rust'))
    g.merge(gm(at(1.0, Hh + 0.5), at(1.045, Hh + 0.5), W + 0.6, 0.35, 'steel:rust'))
    for s in (-1, 1):
        g.merge(rail_line([tuple(G(*at(0.02, Hh + 0.6, s * (W / 2 - 0.3)))), tuple(G(*at(0.42, Hh + 0.6, s * (W / 2 - 0.3))))], h=1.3, post=5.0, r=0.09, mat='steel:yellow', post_mat='steel:yellow'))
    A.collider(at(0.53, Hh / 2 + 0.1), (W + 1.0, Hh + 1.0, L * 1.06), yaw=PI / 2, pitch=math.atan2(dy, dx))
    # standing A-frame leg
    for zz in (-4.5, 4.5):
        for s in (-9.0, 9.0):
            g.merge(gm((xa, 1.6, z + s), (xa, ytop, z + zz), 1.6, 1.6, col))
    g.merge(gs(2.6, 3.2, 22.0, xa, 0.0, z, 'steel:dark'))
    g.merge(gb(2.7, 1.8, 22.2, xa, 1.9, z, 'trim:hazard'))
    g.merge(gm((xa, 6.0, z - 8.0), (xa, ytop - 5, z + 4.6), 0.7, 0.7, col))
    g.merge(gm((xa, 6.0, z + 8.0), (xa, ytop - 5, z - 4.6), 0.7, 0.7, col))
    g.merge(gb(1.4, 1.4, 14.0, xa, 21.0, z, col))
    A.collider((xa, ytop / 2, z), (3.0, ytop, 18.0))
    # the pendulum leg: buckled, lying across the slab south of the nose
    leg = [(46.0, 1.0, 141.0), (28.0, 1.2, 134.0), (12.0, 4.6, 133.0)]
    for i in range(2):
        g.merge(gm(leg[i], leg[i + 1], 1.7, 1.7, col))
        p, q = leg[i], leg[i + 1]
        g.merge(gm((p[0], p[1] + 0.2, p[2] - 5.0), (q[0], q[1] + 0.2, q[2] - 5.0), 1.5, 1.5, col))
        g.merge(gm((p[0], p[1], p[2] - 5.0), (p[0], p[1], p[2]), 0.9, 0.9, col))
    A.collider((37.0, 1.1, 135.0), (20.0, 2.2, 7.5), yaw=0.37)
    # winch house near the hinge, grab trolley that ran down and jammed
    hx, hy, _ = at(0.17, Hh + 0.7)
    h = Geo()
    h.merge(bx(11.0, 8.0, 5.5, (0, 0, 2.75), mat='corr:cream'))
    h.merge(bx(11.6, 8.6, 0.4, (0, 0, 5.7), mat='steel:dark'))
    h.merge(bx(8.0, 0.1, 1.4, (0, -4.05, 3.6), mat='trim:window_lit'))
    h.merge(bx(8.0, 0.1, 1.4, (0, 4.05, 3.6), mat='trim:window'))
    ang = math.atan2(dy, dx)
    h.transform(A.xform((hx, hy, z)) @ A.Matrix.Rotation(-ang, 4, 'Y'))
    g.merge(h)
    c = at(0.17, Hh + 3.5)
    A.collider(c, (8.0, 6.0, 11.0), yaw=PI / 2, pitch=ang)
    tr = at(0.8, Hh + 1.6)
    t = Geo()
    t.merge(bx(6.0, 9.0, 2.4, (0, 0, 0), mat='steel:dark'))
    t.merge(bx(6.1, 9.1, 0.7, (0, 0, 0.4), mat='trim:hazard2'))
    t.merge(P.lathe([(0.0, 0.0), (2.2, 1.2), (2.4, 3.2), (1.0, 4.4), (0.0, 5.0)], 14, 'steel:rust').move(0.5, -7.0, -7.5))
    t.transform(A.xform(tr) @ A.Matrix.Rotation(-ang + 0.12, 4, 'Y'))
    g.merge(t)
    A.collider(tr, (9.0, 2.6, 6.0), yaw=PI / 2, pitch=ang)
    emerg(g, xa, ytop + 1.0, z - 6.5, 0.9)
    A.unique('fallenbridge', g)
    # ploughed slab + spoil at the nose: a step up onto the girder
    for (x, zz, s) in ((57.0, 157.5, 0.8), (52.0, 143.0, 0.7)):
        A.inst('rubble2', (x, -0.2, zz), yaw=x, scale=2.0 * s, collide=False)
    BA.foot('rail', xa, z, 6, 40)
    BA.foot('cover', 40.0, 140.0, 48, 22)


def step_stack(BA, x, z, heights, yaw=0.0, cols=1, seed=1):
    """Container stack stepped along z in 2.59 m rises (`heights` = containers per row)."""
    rs = random.Random(seed)
    cc = ['c_red', 'c_blue', 'c_green', 'c_cream', 'c_orange', 'c_grey']
    c, s = math.cos(yaw), math.sin(yaw)
    for q in range(cols):
        for r, h in enumerate(heights):
            hh = max(1, h - q)
            dx, dz = q * 12.6, r * 2.7
            px, pz = x + dx * c + dz * s, z - dx * s + dz * c
            for k in range(hh):
                A.inst('cont_' + rs.choice(cc), (px, k * 2.59, pz), yaw=yaw + rs.uniform(-0.015, 0.015), collide=False)
            A.collider((px, hh * 2.59 / 2, pz), (12.19, hh * 2.59, 2.6), yaw=yaw)
    BA.foot('cont', x + (cols - 1) * 6.3, z + (len(heights) - 1) * 1.35, cols * 12.8 + 4, len(heights) * 2.7 + 4, yaw)


# ------------------------------------------------------------------------------------ painted deck
def deck_paint(BA):
    """Rig-scale markings (a rig is ~10 m tall and 6 m wide): numbered stands, lane edges, melt keep-outs."""
    d = Geo()
    Q = BA.decal_quad
    y = 0.036

    def bay(cx, cz, w, l, cell='p7', colr='white', num=True):
        for s in (-1, 1):
            n = max(1, round(l / 13.0))
            for k in range(n):
                d.merge(Q('line', colr, cx + s * w / 2, cz - l / 2 + (k + 0.5) * l / n, 1.0, l / n, 0.0, y))
            n = max(1, round(w / 13.0))
            for k in range(n):
                d.merge(Q('line', colr, cx - w / 2 + (k + 0.5) * w / n, cz + s * l / 2, 1.0, w / n, PI / 2, y))
        if num:
            d.merge(Q(cell, colr, cx, cz, min(w, l) * 0.55, min(w, l) * 0.55, 0.0, y + 0.001))
    # rig stands left and right of the launch lane
    for (cx, cz) in ((-31, -170), (-31, -198), (31, -170), (31, -198)):
        bay(cx, cz, 18, 22, 'ring' if cz < -180 else 'p7', 'yellow' if cz < -180 else 'white')
    # MT parade ground south of the melt runner
    for k in range(3):
        bay(-26 + k * 20.0, -76.0, 16, 20, ('p7', 'ring', 'noentry')[k], 'white')
    bay(84, 74, 30, 22, 'num07', 'yellow')
    bay(-112, 72, 20, 26, 'p7', 'white')
    # keep-out hatching along both sides of the melt runner (yellow, broken where the plates cross)
    for x in range(-50, 108, 9):
        if min(abs(x - c) for c in (-20, 40, 80)) < 6 or abs(x - 13) < 8:
            continue
        for s in (-1, 1):
            d.merge(Q('hatch', 'yellow', x, -36 + s * 6.0, 8.6, 3.4, 0.0, y))
    for z in range(-26, 62, 9):
        if min(abs(z - c) for c in (-10, 28)) < 6:
            continue
        for s in (-1, 1):
            d.merge(Q('hatch', 'yellow', 13 + s * 6.0, z, 3.4, 8.6, 0.0, y))
    A.unique('deckpaint', d, weighted=False, noshadow=True)
    # loose steel road plates (6 x 3 m) lapped over the worst of the slab
    g = Geo()
    rs = random.Random(31)
    for (cx, cz, yaw, nx, nz) in ((-9, -96, 0.08, 2, 3), (58, -62, -0.3, 3, 2), (-34, -26, 0.15, 3, 2), (32, -20, 0.0, 2, 2), (96, 52, 0.1, 3, 2), (-88, 96, 0.4, 2, 3), (150, 96, 0.0, 4, 2),
                                  (-8, 92, 0.2, 2, 2), (176, 20, 0.3, 2, 3)):
        c, s = math.cos(yaw), math.sin(yaw)
        for i in range(nx):
            for j in range(nz):
                if rs.random() < 0.14:
                    continue
                dx, dz = (i - (nx - 1) / 2) * 6.1, (j - (nz - 1) / 2) * 3.1
                p = bx(6.0, 3.0, 0.07, (0, 0, 0), mat='steel:' + rs.choice(('dark', 'plate', 'plate', 'rust')))
                p.transform(A.xform((cx + dx * c + dz * s, 0.05 + rs.uniform(0, 0.03), cz - dx * s + dz * c), yaw=yaw + rs.uniform(-0.05, 0.05), pitch=rs.uniform(-0.008, 0.008)))
                g.merge(p)
    A.unique('roadplates', g, weighted=False)
