# -*- coding: utf-8 -*-
"""村づくりの台本のうち、UEの外で動く部分の検査。  python3 ue5/tests/test_python.py
座標の変換・GLBの分割・地形・道・PNG・WAV・偽の unreal を使った通し実行（2回目に作り直さないことも）を見る。"""
import copy
import json
import math
import os
import random
import shutil
import subprocess
import sys
import tempfile
import unittest
import wave
import zlib
from array import array

HERE = os.path.dirname(os.path.abspath(__file__))
UE = os.path.dirname(HERE)
REPO = os.path.dirname(UE)
sys.dont_write_bytecode = True
sys.path[:0] = [HERE, os.path.join(UE, 'Content', 'Python')]
import basou_geo as geo  # noqa: E402
import basou_glb as glb  # noqa: E402
import basou_hlsl as hlsl  # noqa: E402
import basou_struct as works  # noqa: E402
import basou_water as water  # noqa: E402
import basou_wav as wav  # noqa: E402


def near(a, b, e=1e-3):
    return all(abs(x - y) <= e for x, y in zip(a, b))


def ue_rot(yaw, v):
    """UEの Yaw 回転（+X → +Y へ回る）"""
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    return (v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2])


def read(name):
    with open(os.path.join(REPO, 'data', name), 'rb') as f:
        return f.read()


def world():
    return json.loads(read('world.json').decode('utf-8'))


VILLAGE = []


def village():
    if not VILLAGE:
        VILLAGE.append(geo.Village(world(), read('heightmap.bin'), read('surface.bin'), read('outer.bin')))
    return VILLAGE[0]


def tri_normal(p, i):
    return geo._cross(p, *p.idx[i:i + 3])


class Axis(unittest.TestCase):
    def test_mesh_yaw(self):
        """web で「ry回して置く」→ UE に直した点と、「UEに直してから Yaw 回す」点が同じになる"""
        r = random.Random(1)
        for _ in range(200):
            ry, p = r.uniform(-7, 7), [r.uniform(-5, 5) for _ in range(3)]
            c, s = math.cos(ry), math.sin(ry)
            web = (p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c)
            self.assertTrue(near(geo.ue_pos(*web), ue_rot(geo.ue_yaw_mesh(ry), geo.ue_pos(*p)), .01))

    def test_facing(self):
        for h in (0, .5, 1.57, 3, -2):
            self.assertTrue(near(geo.ue_pos(math.sin(h), 0, math.cos(h)), ue_rot(geo.ue_yaw_facing(h), (100, 0, 0)), .01))
            # 前が +Z のモデルを -90度 回して持つアクター（人・車）とも一致する
            self.assertTrue(near(ue_rot(geo.ue_yaw_facing(h) - 90, geo.ue_pos(0, 0, 1)), geo.ue_pos(math.sin(h), 0, math.cos(h)), .01))

    def test_yaw_of(self):
        for h in (0, .4, -2.2):
            q = (0, math.sin(h / 2), 0, math.cos(h / 2))
            self.assertAlmostEqual(glb.yaw_of(glb.mat_node({'rotation': q})), h, 5)


class Glb(unittest.TestCase):
    def roundtrip(self, s):
        f = os.path.join(tempfile.mkdtemp(), 'a.glb')
        glb.write_glb(f, s, 'SM_a')
        g = glb.Glb(f)
        return g, glb.split_model(g, 0)

    def test_box(self):
        s = glb.Shape()
        s.box('M_a', 1, 2, 3, .5, 1, 2, 0, (.25, .5, 1, 1))
        g, r = self.roundtrip(s)
        lo, hi = r['body'].bounds()
        self.assertTrue(near(lo + hi, [.5, 1, 1, 1.5, 3, 5], 1e-5))
        p = r['body'].prims['M_a']
        self.assertEqual(len(p.idx), 36)
        for i in range(0, 36, 3):      # 表が外を向く
            n = geo._cross(p, *p.idx[i:i + 3])
            a = p.idx[i] * 3
            c = [p.pos[a + k] - (1, 2, 3)[k] for k in range(3)]
            self.assertGreater(sum(x * y for x, y in zip(n, c)), 0)
        self.assertTrue(near(p.col[:3], (.25 * 65535, .5 * 65535, 65535), 1))

    def test_mirror(self):
        """左右反転（負の倍率）でも表が裏返らない"""
        s = glb.Shape()
        s.box('M_a', 0, 0, 0, 1, 1, 1)
        g, _ = self.roundtrip(s)
        o = glb.Shape()
        glb.add_mesh(o, g, 0, glb.mat_node({'scale': (-1, 1, 1), 'translation': (5, 0, 0)}))
        p = o.prims['M_a']
        for i in range(0, 36, 3):
            n, a = geo._cross(p, *p.idx[i:i + 3]), p.idx[i] * 3
            c = [p.pos[a + k] - (5, 0, 0)[k] for k in range(3)]
            self.assertGreater(sum(x * y for x, y in zip(n, c)), 0)
            self.assertGreater(sum(x * y for x, y in zip(n, p.nrm[a:a + 3])), 0)

    def test_split_real(self):
        """実物の建物ファイル: 数・箱・部品が models.json と合う"""
        f = os.path.join(REPO, 'assets', 'world', 'ue', 'buildings.glb')
        if not os.path.exists(f):
            self.skipTest('建物ファイルがまだ無い')
        info = json.load(open(os.path.join(REPO, 'data', 'models.json'), encoding='utf-8'))
        info = info.get('models', info)
        g = glb.Glb(f)
        n = 0
        for r in g.roots():
            mid = g.nodes[r]['name']
            s = glb.split_model(g, r)
            self.assertGreater(s['body'].tris(), 0, mid)
            m = info.get(mid)
            if not isinstance(m, dict) or 'boxes' not in m:
                continue
            self.assertEqual(len(s['boxes']), len(m['boxes']), mid)
            for a, b in zip(sorted(s['boxes']), sorted(m['boxes'])):
                self.assertTrue(near(a[:6], b[:6], .02), '%s %s %s' % (mid, a, b))
            n += 1
        self.assertGreater(n, 5)


class Land(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.v = village()

    def test_height(self):
        v = self.v
        for i, j in ((200, 100), (0, 0), (v.n - 2, 3), (517, 811)):
            x, z = -512 + i * v.cell, -512 + j * v.cell
            a, b, c, d = (v.h[(j + q) * v.n + i + p] for p, q in ((0, 0), (1, 0), (0, 1), (1, 1)))
            self.assertAlmostEqual(v.at(x, z), a, 4)
            # 升目の中は、見えている2枚の三角（u+v=1 で割る）の上にぴったり乗る
            self.assertAlmostEqual(v.at(x + .25 * v.cell, z + .25 * v.cell), a + (b - a) * .25 + (c - a) * .25, 4)
            self.assertAlmostEqual(v.at(x + .75 * v.cell, z + .75 * v.cell), d + (c - d) * .25 + (b - d) * .25, 4)
        lo, hi = v.w['heightmap']['min'], v.w['heightmap']['max']
        self.assertTrue(lo - .01 <= min(v.h) and max(v.h) <= hi + .01)

    def test_tiles_join(self):
        """となり合う地面の板のふちが、ぴったり同じ高さ"""
        a, ax, az = self.v.terrain_tile(2, 3)
        b, bx, bz = self.v.terrain_tile(3, 3)
        c = self.v.CELLS
        self.assertEqual((bx - ax, bz - az), (128, 0))
        self.assertEqual((self.v.n - 1) % c, 0)
        A, B = a.prims['M_Terrain'], b.prims['M_Terrain']
        for j in range(c + 1):
            p, q = j * (c + 1) + c, j * (c + 1)
            self.assertEqual(A.pos[p * 3 + 1], B.pos[q * 3 + 1])
            self.assertEqual(list(A.nrm[p * 3:p * 3 + 3]), list(B.nrm[q * 3:q * 3 + 3]))      # 陰影にも継ぎ目が出ない
        self.assertEqual(sum(len(p.idx) for p in a.prims.values()), c * c * 6)                # 抜き穴用の升に分けても、升は1つも減らない
        for p in a.prims.values():
            for i in range(0, len(p.idx), 3):
                self.assertGreater(tri_normal(p, i)[1], 0)

    def test_roads(self):
        rs = self.v.roads()
        self.assertEqual(len(rs), len(self.v.w['roads']))
        for rid, s in rs:
            for p in s.prims.values():
                for i in range(0, len(p.idx), 3):
                    self.assertGreaterEqual(geo._cross(p, *p.idx[i:i + 3])[1], 0)
                for i in range(0, len(p.pos), 3):    # 地面に埋まっていない（橋は別）
                    self.assertGreater(p.pos[i + 1], self.v.at(p.pos[i], p.pos[i + 2]) - .06)
                if 'Line' in [k for k, v in s.prims.items() if v is p][0]:
                    continue
                w = next(r['width'] for r in self.v.w['roads'] if r['id'] == rid)
                for i in range(0, len(p.uv), 2):    # 素材が、詰めた数字から道の幅と横の位置を取り出せる
                    kw = math.floor((p.uv[i] + 8) / 16)
                    self.assertLess(abs(kw * .25 - w / 2), .126)
                    self.assertLess(abs(p.uv[i] - kw * 16), w / 2 + .4)

    def test_maps(self):
        n, maps = self.v.splat()
        self.assertEqual(len(maps), 3)
        for k in range(0, n * n, 97):
            t = sum(m[k * 4 + c] for m in maps for c in range(4) if not (c == 3 and m[k * 4 + 3] == 1))
            self.assertLessEqual(t, 262)
        self.assertTrue(set(self.v.surf) - {geo.SURF['grass']} <= set(self.v.CH), '重みの図に無い地面の種類がある')
        n, a = self.v.land_map()
        self.assertGreater(min(a[2::3]), 80)
        self.assertGreater(max(a[1::3]), 200)
        self.assertLess(min(a[0::3]), 30)

    def test_outer_joins(self):
        """外の山は、村のふちで村の地面とぴったりつながる"""
        for t in range(-512, 513, 7):
            for x, z in ((t, 512.01), (t, -512.01), (512.01, t), (-512.01, t)):
                self.assertLess(abs(self.v.outer_at(x, z) - self.v.at(x, z)), .05)

    def test_objects_on_ground(self):
        """world.json の置き物の高さと、地形の高さが大きくずれていない（軸の取り違えの検出）"""
        bad = tot = 0
        for k, arr in self.v.w['instances'].items():
            if k in ('sugi', 'matsu', 'broadleaf_a', 'take', 'denchu', 'fence', 'jizo'):
                for a in arr:
                    tot += 1
                    bad += abs(self.v.at(a[0], a[2]) - a[1]) > 1.0
        self.assertLess(bad / tot, .02)

    def test_crops_inside(self):
        c = self.v.crop_instances()
        self.assertGreater(len(c['rice_patch']), 1000)
        for k, arr in c.items():
            for a in arr[::97]:
                self.assertLess(abs(self.v.at(a[0], a[2]) - a[1]), 1.2, k)

    def test_paddy(self):
        """畦のすそが宙に浮かない・石垣を隠さない。水面が土の中に埋もれていない。水の無い所に稲が無い"""
        s = self.v.fields()
        p, n, held = s.prims['M_Ms_sod'], len(self.v.BANK), 0
        for i in range(0, len(p.idx), 3):
            q = [k for k in p.idx[i:i + 3] if k % n == n - 1]
            if len(q) == 2:           # すその辺。両端と途中
                for f in (0, .25, .5, .75, 1):
                    x, y, z = [p.pos[q[0] * 3 + c] * (1 - f) + p.pos[q[1] * 3 + c] * f for c in range(3)]
                    top = self.v.walled(x, z)
                    if top is not None:      # 石垣のある所。すそは石垣の上端のすぐ下で止まる
                        self.assertLess(y, max(top, self.v.at(x, z)) + .3, '畦のすそと石垣のあいだがあいています (%.1f, %.1f)' % (x, z))
                        held += y > self.v.at(x, z)
                        continue
                    self.assertLess(y, self.v.at(x, z) - .02, '畦のすそが浮いています (%.1f, %.1f)' % (x, z))
        self.assertGreater(held, 800)      # 石垣の前へ土を垂らしていない
        p, big = s.prims['M_Paddy'], 0
        for k in range(0, p.count(), 4):
            q = [p.pos[(k + c) * 3:(k + c) * 3 + 3] for c in range(4)]
            nu, nv = [max(1, round(math.dist(q[0], q[c]))) for c in (1, 3)]
            deep = min(self.v.at(*[q[0][c] + (q[1][c] - q[0][c]) * a / nu + (q[3][c] - q[0][c]) * b / nv for c in (0, 2)]) - q[0][1] for a in range(nu + 1) for b in range(nv + 1))
            self.assertLessEqual(deep, self.v.BURIED + 1e-6, '水面が埋もれています (%.1f, %.1f)' % (q[0][0], q[0][2]))
            big = max(big, max(self.v.at(x, z) - y for x, y, z in q))
        self.assertGreater(len(s.prims['M_Paddy'].idx) // 6, 700)        # 水を張らない所を抜いても、田そのものは無くならない
        for a in self.v.crop_instances()['rice_patch']:
            self.assertLess(self.v.at(a[0], a[2]) - a[1], .15)

    def test_shapes_finite(self):
        W = water.Water(self.v, read('water.bin'))
        shapes = [('fields', self.v.fields()), ('outer', self.v.outer())] + [q[:2] for q in works.Works(self.v).all()] + W.river_shapes() + W.fall_shapes() + W.sea_shapes()
        names = [n for n, _ in shapes]
        self.assertEqual(len(names), len(set(names)))
        self.assertGreaterEqual(sum(n.startswith('Bridge') for n in names), len(self.v.w['bridges']))
        self.assertGreaterEqual(sum(n.startswith('Wall_') for n in names), len(self.v.w['retain']))
        for n, s in shapes:
            self.assertGreater(s.tris(), 0, n)
            for p in s.prims.values():
                self.assertTrue(all(map(math.isfinite, p.pos)), n)
                self.assertEqual(len(p.pos), len(p.nrm))
                self.assertEqual(len(p.uv) // 2, p.count())
                self.assertEqual(len(p.col) // 4, p.count())
                self.assertLess(max(p.idx), p.count())

    def test_street(self):
        """看板は店の数だけ・絵の枠の中。上屋と植えますがある。手入れされた庭に草が無い"""
        S = {q[0]: q for q in works.Works(self.v).all()}
        s, shops = S['ShopSigns'][1], [p for p in self.v.w['plots'] if p['model'] in ('shop_a', 'shop_b')]
        p = s.prims['M_Signs']
        self.assertGreater(p.count(), len(shops) * 30)
        self.assertTrue(all(0 < q < 1 for q in p.uv))
        self.assertEqual(sum(n.startswith('Shelter_') for n in S), len(self.v.w['shelters']))
        self.assertGreater(S['StreetKerbs'][1].tris(), 10000)
        # 横看板の正面: 店の正面を向き、左下から読める（絵が裏返しになっていない）
        q = sorted(shops, key=lambda k: k['x'] + k['z'] * .37)[0]
        c, n = [p.pos[k * 3:k * 3 + 3] for k in range(4)], p.nrm[:3]
        self.assertGreater(n[0] * math.sin(q['heading']) + n[2] * math.cos(q['heading']), .99)
        lo = [k for k in range(4) if c[k][1] < q['y'] + 3]
        right = lambda k: (c[k][0] - q['x']) * math.cos(q['heading']) - (c[k][2] - q['z']) * math.sin(q['heading'])
        lo.sort(key=right)
        self.assertLess(p.uv[lo[0] * 2], p.uv[lo[1] * 2])
        self.assertGreater(p.uv[lo[0] * 2 + 1], min(p.uv[1:8:2]))
        for a in self.v.grass_instances().values():
            for x, _, z, *_ in a:
                self.assertFalse(any(e[0] <= x <= e[2] and e[1] <= z <= e[3] for e in self.v.w['street']['tidy']))

    def test_site_and_stairs(self):
        """建設現場などの箱と丸棒が全部あり、見た目だけの物に当たりを付けない。石段は歩ける高さで、両端が地面とそろう"""
        S = {q[0]: q for q in works.Works(self.v).all()}
        Q = self.v.w['works']
        tris = lambda n: S[n][1].tris()
        self.assertEqual(tris('SiteSolid') // 12, sum(b[8] == 1 for b in Q['boxes']))
        self.assertEqual(tris('HiddenSite') // 12, sum(b[8] == 2 for b in Q['boxes']))
        self.assertGreater(tris('SiteLook'), sum(b[8] == 0 for b in Q['boxes']) * 12 + len(Q['beams']) * 6)
        self.assertEqual([S[n][2] for n in ('SiteLook', 'SiteSolid', 'HiddenSite')], [False, True, True])
        st = self.v.w['stairs']
        L = math.dist(st['a'], st['b'])
        self.assertLess((st['yb'] - st['ya']) / round(L / .42), .30)
        self.assertLess(abs(self.v.at(*st['a']) - st['ya']), .6)
        self.assertLess(abs(self.v.at(*st['b']) - st['yb']), .6)

    def test_crossing_deck(self):
        """踏切の敷板: 道の幅いっぱいにあり、道の面より沈まない・つまずくほど高くない"""
        s = glb.Shape()
        for c in self.v.w['crossings']:
            works.Works(self.v).deck(s, self.v.w['railway'], c)
        p = s.prims['M_Ms_con']
        self.assertGreater(s.tris(), 1000)
        top = [(p.pos[i * 3], p.pos[i * 3 + 1], p.pos[i * 3 + 2]) for i in range(p.count()) if p.nrm[i * 3 + 1] > .9]
        self.assertTrue(all(.03 < y - self.v.at(x, z) < .45 for x, y, z in top))
        c = self.v.w['crossings'][0]
        self.assertGreater(max(math.dist((x, z), (c['x'], c['z'])) for x, _, z in top), c['width'] / 2)

    def test_ramps(self):
        """跳び台8つ: 見える板には当たりが無く、描かない坂は1枚続きで、足もとが地面から浮きも埋もれもしない"""
        J = json.loads(read('activities.json').decode('utf-8'))['stunts']
        S = {q[0]: q for q in works.Works(self.v, J).all()}
        self.assertEqual(len(J), 8)
        self.assertFalse([k for k in (q[0] for q in works.Works(self.v).all()) if 'Ramp' in k])
        for j in J:
            look, hide = S['Ramp_' + j['id']], S['HiddenRamp_' + j['id']]
            self.assertEqual((look[2], hide[2], hide[3]), (False, True, False))
            sn, cs, p = math.sin(j['h']), math.cos(j['h']), hide[1].prims['M_Ms_wood']
            tri = [[p.pos[i * 3:i * 3 + 3] for i in p.idx[t:t + 3]] for t in range(0, len(p.idx), 3)]

            def top(d, side=0.0):
                """台の先から d m 手前で、車が乗る面の高さ（地面からの差）"""
                x, z, out = j['x'] - sn * d + cs * side, j['z'] - cs * d - sn * side, []
                for a, b, c in tri:
                    D = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2])
                    if abs(D) > 1e-6:
                        u, w = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / D, ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / D
                        if min(u, w, 1 - u - w) > -1e-6:
                            out.append(u * a[1] + w * b[1] + (1 - u - w) * c[1])
                return max(out) - self.v.at(x, z)
            for side in (-.6, 0, .6):
                self.assertLess(top(5.98, side), .12, j['id'])      # 渡し板の端は、車輪が段につまずかない高さ
                self.assertAlmostEqual(top(.01, side), 1.35, delta=.35)
                q = [top(d / 10, side) + self.v.at(j['x'] - sn * d / 10 + cs * side, j['z'] - cs * d / 10 - sn * side) for d in range(1, 60)]
                self.assertTrue(all(0 < a - b < .06 for a, b in zip(q, q[1:])), j['id'])      # 段なしに登る

    def test_cave_mouth(self):
        """洞: 口の岩は、地面に置く4つだけに当たりがあり、通り道（幅2.4m）をふさがない"""
        R, C = self.v.cave_rocks(), self.v.w['hidden']['cave']
        self.assertEqual((len(R), sum(q[2] for q in R)), (10, 4))
        for k, i, hit in R:
            if hit:
                side = (i[0] - C['x']) * math.cos(C['heading']) - (i[2] - C['z']) * math.sin(C['heading'])
                self.assertGreater(abs(side), 4.5, k)

    def test_horse_parts(self):
        """馬: 腿・膝下・首・頭・尾が別々の部品になり、位置はどれも根元から数える"""
        g = glb.Glb(os.path.join(REPO, 'assets', 'world', 'ue', 'vehicles.glb'))
        q = {p['name']: p for p in glb.split_model(g, next(r for r in g.roots() if g.nodes[r]['name'] == 'horse'))['parts']}
        self.assertEqual(sorted(q), sorted(['NECK', 'HEAD', 'TAIL'] + [a + b for a in ('LEG_', 'SHIN_') for b in ('FL', 'FR', 'RL', 'RR')]))
        for b in ('FL', 'FR', 'RL', 'RR'):
            leg, shin = q['LEG_' + b], q['SHIN_' + b]
            self.assertLess(shin['pos'][1], leg['pos'][1] - .3)
            lo, hi = shin['shape'].bounds()
            self.assertAlmostEqual(shin['pos'][1] + lo[1], 0, delta=.03)      # 蹄の底が地面
            self.assertGreater(shin['pos'][1] + hi[1], leg['pos'][1] + leg['shape'].bounds()[0][1] - .02)      # 膝が離れていない
        self.assertGreater(q['HEAD']['pos'][1], q['NECK']['pos'][1] + .3)

    def test_night_marks(self):
        """必ず点く部屋の印（わざと傾けた法線）が読めて、面の向きは形どおりに直り、夜だけの板は残らない"""
        g = glb.Glb(os.path.join(REPO, 'assets', 'world', 'ue', 'buildings.glb'))
        info, seen = glb.materials_of(g), {}
        for r in g.roots():
            m = glb.split_model(g, r)
            for s in [m['body']] + [q['shape'] for q in m['parts']]:
                p = s.prims.get('M_window')
                if p is None:
                    continue
                glb.bake_windows(s, info, True)
                face = {}
                for t in range(0, len(p.idx), 3):
                    tri = p.idx[t:t + 3]
                    a = {p.col[i * 4 + 3] for i in tri}
                    if not a & {0, 65535}:
                        self.assertTrue(6000 < min(a) and max(a) < 59500)
                        continue
                    self.assertEqual(len(a), 1)
                    seen.setdefault(g.nodes[r]['name'], set()).update(a)
                    A, B, C = [p.pos[i * 3:i * 3 + 3] for i in tri]
                    u, w = [B[e] - A[e] for e in range(3)], [C[e] - A[e] for e in range(3)]
                    n = (u[1] * w[2] - u[2] * w[1], u[2] * w[0] - u[0] * w[2], u[0] * w[1] - u[1] * w[0])
                    for i in tri:
                        face.setdefault(i, []).append(n)
                for i, N in face.items():      # 平らな面は形の向きそのもの、丸い灯りはまわりの面の平均。どの面の裏も向かない
                    q, m1 = p.nrm[i * 3:i * 3 + 3], [sum(n[e] for n in N) for e in range(3)]
                    dot = lambda n: sum(q[e] * n[e] for e in range(3)) / (math.hypot(*n) or 1)
                    self.assertGreater(dot(m1), .9999)
                    self.assertGreater(min(map(dot, N)), .5)
        self.assertEqual((seen['koban'], seen['clinic']), ({0}, {0}))
        k = glb.split_model(g, next(r for r in g.roots() if g.nodes[r]['name'] == 'koban'))['body']
        at = glb.split_red(k, 'M_paint', 'M_lampred', (1.9, 2.4, 2.6), (2.7, 3.0, 3.4))
        self.assertTrue(at and near(at, (2.3, 2.66, 2.98), .15), at)

    def test_windows(self):
        """窓の灯りの分け方: 同じ壁・同じ階は同じ数、階や向きが違えば違う数。隣の壁へ混ざらない"""
        s = glb.Shape()
        s.box('M_window', 0, 1, 0, 1, .5, 1)
        s.box('M_window', 0, 5, 0, 1, .5, 1)
        glb.bake_windows(s)
        a = s.prims['M_window'].col[3::4]
        self.assertTrue(all(len(set(a[k:k + 4])) == 1 for k in range(0, len(a), 4)))
        walls = {a[k] for b in (0, 24) for k in range(b, b + 16, 4)}
        self.assertEqual(len(walls), 8)

    def test_png(self):
        f = os.path.join(tempfile.mkdtemp(), 'a.png')
        geo.write_png(f, 2, 2, bytes(range(12)))
        d = open(f, 'rb').read()
        i = d.index(b'IDAT')
        self.assertEqual(zlib.decompress(d[i + 4:i + 4 + int.from_bytes(d[i - 4:i], 'big')]), b'\0' + bytes(range(6)) + b'\0' + bytes(range(6, 12)))


class Water(unittest.TestCase):
    """川・滝・海の形。水が岸の外へあふれて見えないか、下るか、継ぎ目が合うか"""
    @classmethod
    def setUpClass(cls):
        cls.v = village()
        cls.W = water.Water(cls.v, read('water.bin'))

    def test_rapid_foam(self):
        """急流の泡: 0〜1に収まり、急な所では前より減って底が透け、静かな所は元のまま"""
        less = 0
        for r in self.W.rivers:
            f = self.W.rapid_foam(r)
            self.assertEqual(len(f), r['nn'] * r['ns'])
            self.assertTrue(0 <= min(f) and max(f) <= 1)
            for k, v in enumerate(f):
                if r['bQ'][k] < 140 or r['bF'][k] < 100:
                    self.assertAlmostEqual(v, r['bF'][k] / 255, delta=.01)
            less += sum(r['bF']) / 255 > sum(f) * 1.2
        self.assertGreaterEqual(less, 3)

    def test_strands(self):
        """高い滝だけに水の筋がある。筋は落ち口の上流から滝つぼまで続き、岩の幕より前にある"""
        S = dict(self.W.fall_shapes())
        for r in self.W.rivers:
            for i, f in enumerate(r['falls']):
                p = S['Falls_%s_%d' % (r['id'], i)].prims['M_Falls']
                g = [k for k in range(p.count()) if p.col[k * 4 + 1] > 6554]
                if f['top'] - f['bottom'] <= self.W.BIG:
                    self.assertFalse(g)
                    continue
                y = [p.pos[k * 3 + 1] for k in g]
                self.assertGreater(len(g), 1000)
                self.assertLess(min(y), f['bottom'] + .6)
                self.assertGreater(max(y), f['top'] - .4)
                P = self.W.info()['pool']
                self.assertLess(math.dist(P[:2], (f['x'], f['z'])), 2)

    def test_river_inside_banks(self):
        """川の面のふち（岸）が、地面より上に浮いていない。支流が本流の上に乗る所と海の中は別"""
        main = [(x, z) for r in self.W.rivers if r['mouth'] for x, z in zip(r['x'][::7], r['z'][::7])]
        for r in self.W.rivers:
            nn = r['nn']
            for i in range(r['ns']):
                for k in (i * nn, i * nn + nn - 1):
                    x, z = r['x'][k], r['z'][k]
                    if r['bK'][k] > 25 or r['y'][k] - self.v.at(x, z) <= .1:
                        continue
                    self.assertTrue(not r['mouth'] and any(math.hypot(x - a, z - b) < 6 for a, b in main), '%s %d行 (%.0f, %.0f) で水が %.2fm 浮いています' % (r['id'], i, x, z, r['y'][k] - self.v.at(x, z)))

    def test_river_goes_down(self):
        for r in self.W.rivers:
            y = [r['y'][i * r['nn'] + r['nn'] // 2] for i in range(r['ns'])]
            self.assertLess(y[-1], y[0] - 1, r['id'])
            low = y[0]
            for i, v in enumerate(y):      # 淵や瀬の小さな盛り上がりを除いて、さかのぼらない
                self.assertLess(v, low + .75, '%s %d行' % (r['id'], i))
                low = min(low, v)

    def test_faces_and_uv(self):
        aw, ah = self.W.atlas
        for n, s in self.W.river_shapes():
            p = s.prims['M_River']
            for i in range(0, len(p.idx), 3):
                self.assertGreater(tri_normal(p, i)[1], 0, n)
            self.assertTrue(0 <= min(p.uv[0::2]) and max(p.uv[0::2]) <= aw - 1 and 0 <= min(p.uv[1::2]) and max(p.uv[1::2]) <= ah - 1)
        for n, s in self.W.sea_shapes():
            p = s.prims['M_Sea']
            for i in range(0, len(p.idx), 3):
                self.assertGreater(tri_normal(p, i)[1], 0, n)
            self.assertTrue(min(p.uv[0::2]) >= 1 and -30 <= min(p.uv[1::2]) and max(p.uv[1::2]) <= 30)
        fd = {'Falls_%s_%d' % (r['id'], i): f for r in self.W.rivers for i, f in enumerate(r['falls'])}
        for n, s in self.W.fall_shapes():
            p, f = s.prims['M_Falls'], fd[n]
            for i in range(0, len(p.uv), 2):       # 詰めた数字が、素材の式どおりに戻せる
                lw = math.floor(p.uv[i] / 64)
                self.assertIn(lw % 2, (0, 1))
                self.assertLess(abs(lw // 2 / 4 - f['width']), .13)
                self.assertLess(abs(p.uv[i] - lw * 64 - 32), f['width'] / 2 + .01)
                self.assertLess(abs(math.floor(p.uv[i + 1] / 8) / 8 - (f['top'] - f['bottom'])), .07)

    def test_sea_has_no_gaps(self):
        """細かい升と粗い升の継ぎ目に、片側だけの頂点（波ですき間になる所）が無い"""
        edge, dots = {}, set()
        for _, s in self.W.sea_shapes():
            p = s.prims['M_Sea']
            for i in range(0, len(p.idx), 3):
                t = [(p.pos[a * 3], p.pos[a * 3 + 2]) for a in p.idx[i:i + 3]]
                dots.update(t)
                for a, b in ((t[0], t[1]), (t[1], t[2]), (t[2], t[0])):
                    self.assertNotIn((a, b), edge)
                    edge[a, b] = 1
        for a, b in edge:
            if (b, a) not in edge and (a[0] == b[0] or a[1] == b[1]):
                L = int(max(abs(a[0] - b[0]), abs(a[1] - b[1])))
                for k in range(1, L):
                    self.assertNotIn((a[0] + (b[0] - a[0]) * k / L, a[1] + (b[1] - a[1]) * k / L), dots)

    def test_mouth_joins_sea(self):
        """川口: 海へ混ざりきった所で、川の面と海の面の高さの差が 3cm 以内。面を張る範囲は、そこまで届いている"""
        lv = self.W.sea['level']
        for r in self.W.rivers:
            if not r['mouth']:
                continue
            end = [k for k in range(len(r['bK'])) if r['bK'][k] >= 245]
            self.assertTrue(end, r['id'])
            for k in end:
                self.assertLess(abs((r['y'][k] - lv) * (1 - r['bK'][k] / 255)), .03)
                self.assertGreater(r['z'][k], self.W.sea['z0'])

    def test_ends_hidden(self):
        """川の面のふちや端が、宙に浮いて切り口を見せていない。落ち込み・滝へつながる所と、海へ混ざりきった所は別"""
        edge = {}
        for n, s in self.W.river_shapes():
            p = s.prims['M_River']
            q = [tuple(round(c, 3) for c in p.pos[i * 3:i * 3 + 3]) for i in range(p.count())]
            for i in range(0, len(p.idx), 3):
                a = p.idx[i:i + 3]
                for u, v in ((0, 1), (1, 2), (2, 0)):
                    k = (n.split('_')[1],) + tuple(sorted((q[a[u]], q[a[v]])))
                    edge[k] = edge.get(k, 0) + 1
        lip = {r['id']: [(r['x'][k], r['z'][k]) for f in r['falls'] for g in (f['row'], f['row'] + 1) for k in range(g * r['nn'], (g + 1) * r['nn'])] for r in self.W.rivers}
        every = water.Net(self.W, self.W.rivers)
        for (rid, a, b), c in edge.items():
            x, y, z = [(a[k] + b[k]) / 2 for k in range(3)]
            if c > 1 or y - self.W.land(x, z) < .06:
                continue
            m = every.at(x, z)           # 合流した別の川の水面の下にもぐっているのはよい
            if m and (y < m[0] - .02 or m[2] >= water.SEA_IN_RIVER) or any(math.hypot(x - g, z - h) < 1.2 for g, h in lip[rid]):
                continue
            self.fail('%s の水面の端が (%.1f, %.1f) で %.2fm 浮いています' % (rid, x, z, y - self.W.land(x, z)))

    def test_confluence(self):
        """合流: 支流の水面が急に跳ねず、本流の水面の上へ出ない"""
        for r in self.W.rivers:
            if r['mouth']:
                continue
            self.assertIn('meet', r, r['id'] + ' の先に本流の水面が見つからない')
            nn, c, seen = r['nn'], r['nn'] // 2, 0
            for i in range(r['ns'] - 1):
                if r['s'][-1] - r['s'][i] < 10:
                    self.assertLess(abs(r['y'][(i + 1) * nn + c] - r['y'][i * nn + c]), .12, '%s %d行' % (r['id'], i))
                if r['s'][-1] - r['s'][i] < 2:
                    for k in range(i * nn, i * nn + nn):
                        m = self.W.met(r, r['x'][k], r['z'][k])
                        if m is not None:
                            seen += 1
                            self.assertLess(r['y'][k], m)
                if r['s'][-1] - r['s'][i] < 8:       # なじませる所で、川幅の中に穴があかない
                    for k in range(i * nn + nn // 4, i * nn + nn - nn // 4):
                        if self.v.at(r['x'][k], r['z'][k]) < r['meet'] - .4:
                            self.assertGreater(r['y'][k], r['meet'] - .7, '%s %d行 %d列' % (r['id'], i, k % nn))
            self.assertLess(abs(r['y'][(r['ns'] - 1) * nn + c] - r['meet']), .1, r['id'])
            self.assertTrue(seen or r['id'] != 'taki')

    def test_sea_under_river(self):
        """川口: 波の山でも谷でも、海の面が川の水面の上へ出ない"""
        lv, n = self.W.sea['level'], 0
        for _, s in self.W.sea_shapes():
            p = s.prims['M_Sea']
            for i in range(p.count()):
                x, y, z = p.pos[i * 3:i * 3 + 3]
                m = self.W.main.at(x, z) if max(abs(x), abs(z)) < HALF_SEA else None
                if not m or m[1] < 0:
                    continue
                n += 1
                k = geo.smooth(14, 5, p.uv[i * 2])
                for w in (-.3, 0, .3):       # 素材が動かしたあとの高さ
                    self.assertLess(y + w * k, m[0] + (lv + w - m[0]) * m[2] / 255 + 1e-3, '(%.0f, %.0f)' % (x, z))
        self.assertGreater(n, 50)

    def test_tables(self):
        """絵の色に詰めた数値を、素材と同じ式で戻すと元に戻る"""
        T = self.W.tables()
        w, h, a = T['T_raw_sea1']
        for i in range(0, w * h, 131):
            self.assertLess(abs((a[i * 3] * 256 + a[i * 3 + 1]) / 65535 * 60 - 30 - self.W.dep[i]), .001)
        _, _, a = T['T_raw_sea2']
        for i in range(0, w * h, 131):
            self.assertLess(abs((a[i * 3] * 16 + a[i * 3 + 1] // 16) / 4095 - self.W.T[i] / 65535), .0002)
            self.assertLess(abs((a[i * 3 + 1] % 16 * 256 + a[i * 3 + 2]) / 4095 - self.W.TS[i] / 65535), .0002)
        w, h, a = T['T_raw_riv0']
        w3, _, t = T['T_raw_riv3']
        for ri, r in enumerate(self.W.rivers):
            for i in range(0, r['ns'], 17):
                k = i * r['nn'] + r['nn'] // 2
                o, q = (i * w + r['x0'] + r['nn'] // 2) * 3, (i * w3 + ri * 3) * 3
                self.assertLess(abs((t[q] * 256 + t[q + 1]) / 65535 * 2048 - r['s'][i]), .04)
                self.assertEqual((t[q + 2], t[q + 5]), (r['nn'], r['x0']))
                tx, tz = t[q + 6] / 127.5 - 1, t[q + 7] / 127.5 - 1
                cr, dn = (a[o] - 128) / 127 * 6, (a[o + 1] - 128) / 127 * 6
                u, v = (r['bU'][k] - 128) / 127 * 6, (r['bV'][k] - 128) / 127 * 6
                self.assertLess(math.hypot(tx * dn - tz * cr - u, tz * dn + tx * cr - v), .12)


class Hlsl(unittest.TestCase):
    def test_wave_matches_cpp(self):
        """海の材質の波の式を、文字のまま C++ として組み立てて、体や船が浮く高さ(BasouWaves.h)と比べる"""
        cxx = shutil.which('clang++') or shutil.which('g++')
        self.assertTrue(cxx, 'C++ の組み立て道具（clang++ か g++）が要ります')
        W = water.Water(village(), read('water.bin'))
        hm, d = W.v.w['heightmap'], tempfile.mkdtemp()
        with open(os.path.join(d, 'sea_struct.inl'), 'w', encoding='utf-8') as f:
            f.write(hlsl.sea_struct(W.sea).replace('{\nfloat4', '{\npublic:\nfloat4'))
        with open(os.path.join(HERE, 'sea_check.cpp'), encoding='utf-8') as f, open(os.path.join(d, 'a.cpp'), 'w', encoding='utf-8') as g:
            g.write(f.read().replace('@LEVEL@', repr(float(W.sea['level']))))
        T = W.tables()
        with open(os.path.join(d, 'sea.raw'), 'wb') as f:
            for i in range(3):
                f.write(T['T_raw_sea%d' % i][2])
        exe = os.path.join(d, 'a.out')
        r = subprocess.run([cxx, '-std=c++20', '-O2', '-I', os.path.join(UE, 'Source', 'Basou'), '-I', d, os.path.join(d, 'a.cpp'), '-o', exe], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr[-3000:])
        D = os.path.join(REPO, 'data')
        r = subprocess.run([exe, os.path.join(D, 'heightmap.bin'), str(hm['size']), str(hm['cell']), repr(hm['min']), repr(hm['max']), os.path.join(D, 'water.bin'), os.path.join(d, 'sea.raw'), str(W.sea['nx']), str(W.sea['nz'])], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stderr)
        q = json.loads(r.stdout)
        if os.environ.get('BASOU_SHOW'):
            print('波の式: ', q)
        self.assertGreater(q['n'], 50000)
        self.assertLess(q['max'], .04, q)
        self.assertLess(q['mean'], .004, q)
        shutil.rmtree(d)

    def test_sea_colour_matches_web(self):
        """海の水の色（吸収と散乱）が、Web版の海と同じ数値"""
        import re
        with open(os.path.join(REPO, 'src', 'world', 'aqua.js'), encoding='utf-8') as f:
            js = f.read()
        q = re.search(r'vec3 sig = (mix\( vec3\([^;]*?\btur \)), sca = (mix\( mix\([^;]*?);', js)
        self.assertTrue(q, 'aqua.js の海の色の書き方が変わりました。basou_hlsl.py の SEA_PIX と見比べて、この検査を直してください')
        num = lambda s: [float(v) for v in re.findall(r'(?<![\w.])\d*\.\d+', s)]
        a = re.search(r'float3 sig = (lerp\([^;]*?\btur\)), sca = (lerp\(lerp\([^;]*?);', hlsl.SEA_PIX)
        self.assertEqual([num(v) for v in a.groups()], [num(v) for v in q.groups()])
        self.assertIn('lerp(sig, float3(%s), r2.r' % re.search(r'float3\(([^)]*)\)', a.group(1)).group(1), hlsl.RIVER_PIX)

    def test_text(self):
        """UE が特別に書き換える名前や、置き換え忘れが無い。かっこの数が合う"""
        sea = water.Water(village(), read('water.bin')).sea
        S = {'地面': hlsl.GROUND, '外': hlsl.OUTER, '滝': hlsl.FALL_PIX, '海': hlsl.sea_struct(sea) + hlsl.SEA_PIX, '川': hlsl.fill(hlsl.RIVER_PIX, RW=9, RH=9, POOL='float4(1., 2., 3., 4.)')}
        S.update({k: hlsl.wall(k, -3) for k in hlsl.WALL_KIND})
        S.update({'道' + k: hlsl.road(k)[0] for k in hlsl.ROADS})
        for n, t in S.items():
            self.assertNotIn('@', t, n)
            self.assertNotRegex(t, r'\b(View|Material|Parameters|Primitive|ResolvedView|Scene)\s*\.', n)
            self.assertNotRegex(t, r'\bdd[xy]\b', n)
            for a, b in ('()', '{}', '[]'):
                self.assertEqual(t.count(a), t.count(b), n)
            for m in set(__import__('re').findall(r'#define (\w+)', t)):
                self.assertTrue(m.startswith('Bs') and '#undef %s\n' % m in t, n + ' ' + m)


HALF_SEA = 600


class Sound(unittest.TestCase):
    def test_all(self):
        d = tempfile.mkdtemp()
        for k, p in wav.write_all(d):
            w = wave.open(p)
            self.assertEqual((w.getnchannels(), w.getsampwidth()), (1, 2))
            self.assertGreater(w.getnframes(), 1000, k)
            if k in wav.LOOPS:                 # 輪につないだときに「ぷつっ」と鳴らない
                q = array('h', w.readframes(w.getnframes()))
                step = sorted(abs(a - b) for a, b in zip(q, q[1:]))
                self.assertLessEqual(abs(q[0] - q[-1]), step[-1], k)
            w.close()
        shutil.rmtree(d)


class Build(unittest.TestCase):
    """実在する名前しか受け付けない偽の unreal で、本物のデータを使って最後まで通す"""
    @classmethod
    def setUpClass(cls):
        import fake_unreal
        cls.tmp = tempfile.mkdtemp()
        cls.proj = os.path.join(cls.tmp, 'ue5')
        os.makedirs(cls.proj)
        shutil.copytree(os.path.join(UE, 'Import'), os.path.join(cls.proj, 'Import'))
        shutil.copytree(os.path.join(REPO, 'data'), os.path.join(cls.tmp, 'data'))     # 途中で書き換えられても結果がぶれないように写しを使う
        cls.world = json.load(open(os.path.join(cls.tmp, 'data', 'world.json'), encoding='utf-8'))
        for d in ('world', 'chars'):       # モデルも同じ理由で写す（村づくりが読むのは ue の付くフォルダーだけ）
            q = os.path.join(REPO, 'assets', d, 'ue')
            if os.path.isdir(q):
                shutil.copytree(q, os.path.join(cls.tmp, 'assets', d, 'ue'))
        cls.F = fake_unreal
        cls.F.make(cls.proj)
        import basou_build
        cls.B = basou_build
        real, keep, memo = basou_build.stage_land, os.path.join(cls.tmp, 'land'), []

        def land(P, V, W, stunts=()):
            """地形や水の形の計算は、材料が同じなら毎回同じ。何度も通すので、1回目に書き出した物を使い回す"""
            if not memo:
                old = set(os.listdir(P.stage))
                memo.append(real(P, V, W, stunts))
                os.makedirs(keep)
                for f in set(os.listdir(P.stage)) - old:
                    shutil.copyfile(P.st(f), os.path.join(keep, f))
            else:
                for f in os.listdir(keep):
                    shutil.copyfile(os.path.join(keep, f), P.st(f))
            return copy.deepcopy(memo[0])
        basou_build.stage_land = land
        cls.done = basou_build.main()
        cls.rep = open(os.path.join(cls.proj, 'Saved', 'BasouBuild', 'report.txt'), encoding='utf-8-sig').read()

    @classmethod
    def tearDownClass(cls):
        if os.environ.get('BASOU_SHOW'):
            print(cls.rep)
        shutil.rmtree(cls.tmp)

    def test_1_success(self):
        self.assertTrue(self.done, self.rep)
        self.assertIn('RESULT=OK', self.rep)
        self.assertEqual(sorted(set(self.F.BAD)), [], '実在しない設定名')
        self.assertNotIn('できていません', self.rep)

    def test_2_everything_placed(self):
        w = self.world
        for i in range(1, 9):      # 跳び台は、見える板と、車が乗る見えない坂の両方がそろう
            for n in ('Ramp_j', 'HiddenRamp_j'):
                self.assertTrue('/Game/Basou/Models/SM_W_%s%d' % (n, i) in self.F.ASSETS, n)
        got = {}
        for a in self.F.ACTORS:
            if hasattr(a, 'xf') and 'collide' in a.__dict__:
                got[str(a.mid)] = max(got.get(str(a.mid), 0), len(a.xf))
        tree, want = 0, 0
        for k, v in w['instances'].items():
            if k in geo.TREES:       # 木は近い仲間を混ぜて置くので、種類ごとではなく合計で数える
                want += len(v)
            else:
                self.assertGreaterEqual(got.get(k, 0), len(v), k)
        for a in self.F.ACTORS:
            if str(getattr(a, 'mid', '')) in geo.TREES and getattr(a, 'collide', False):
                tree += len(a.xf)
        self.assertEqual(tree, want)

    def test_2b_site(self):
        """地形・道・橋・石垣・水がすべて置かれ、水だけは当たり判定が無い。地面の代替の形は1枚も減らさない"""
        A = {k.split('/')[-1]: a for k, a in self.F.ASSETS.items() if '/Models/SM_' in k}
        ter = [a for k, a in A.items() if k.startswith('SM_Terrain_')]
        self.assertEqual(sum(a.tri for a in ter), 2 * 1024 * 1024)
        for a in ter:
            self.assertEqual(a.col, 'mesh')
            self.assertEqual((a.nan.p['fallback_percent_triangles'], a.nan.p['position_precision']), (1.0, 3))
        wet = [k for k in A if k.startswith(('SM_Sea_', 'SM_River_', 'SM_Falls_'))]
        self.assertGreater(len(wet), 20)
        for k in wet:
            self.assertEqual(A[k].col, ('none', ()), k)
        for k in ('SM_W_Bridge', 'SM_W_Wall_', 'SM_W_Portals', 'SM_W_Harbor', 'SM_W_PlasterWalls'):
            self.assertTrue([a for n, a in A.items() if n.startswith(k) and a.col == 'mesh'], k)

    def test_2c_glb_materials(self):
        """建物や小物のどの部品にも、仮ではない素材が付いている（名前を知らない素材も GLB の絵から作る）"""
        for k, a in self.F.ASSETS.items():
            if '/Models/SM_' in k and hasattr(a, 'mats') and not k.endswith('SM_Probe'):
                self.assertEqual(len(a.mats), len(a.p['static_materials']), k)
                self.assertNotIn(None, list(a.mats.values()), k)
        # 人物の _orm の青は「くぼみ」。金属として読むと、髪や顔が鉄のように光る
        P = self.B.Paths()
        for k, d in self.B.stage_chars(P).items():
            self.assertEqual((d['human'], d['metal'], d['lack']), (True, 0.0, []), k)

    def test_3_house_place(self):
        """梅の家が、web版と同じ所・同じ向きに置かれる。扉も家の中の正しい所にある"""
        w = self.world
        i = w['instances']['house_ume'][0]
        t = next(a for a in self.F.ACTORS if a.__dict__.get('mid') == 'house_ume').xf[0]
        self.assertTrue(near(t.p['location'].p.values(), geo.ue_pos(*i[:3]), .01))
        self.assertAlmostEqual(t.p['rotation'].p['yaw'], -math.degrees(i[3]), 4)
        d = [a for a in self.F.ACTORS if type(a).__name__ == 'BasouDoor']
        self.assertTrue(d)
        for a in d:
            self.assertLess(math.hypot(a.loc.p['x'], a.loc.p['y']), 60000)

    def test_4_names_match_cpp(self):
        """C++ が読む名前のアセットが全部できている"""
        import glob
        import re
        src = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(UE, 'Source', 'Basou', '*.cpp')))
        for m in set(re.findall(r'TEXT\("(M_\w+)"\)', src)):
            self.assertTrue('/Game/Basou/Materials/' + m in self.F.ASSETS, m)
        for n in ('UI/T_minimap', 'UI/T_logo', 'Audio/S_engine', 'Maps/L_Basou'):
            self.assertTrue('/Game/Basou/' + n in self.F.ASSETS, n)
        v = json.load(open(os.path.join(REPO, 'data', 'vehicles.json'), encoding='utf-8'))
        v = v.get('vehicles', v)
        for q in (v if isinstance(v, list) else v.values()):
            if isinstance(q, dict) and q.get('model'):
                self.assertTrue('/Game/Basou/Models/SM_' + q['model'] in self.F.ASSETS, q['model'])

    def test_4b_people(self):
        """C++ が名前で呼ぶ人物・服・動きがそろっている"""
        import glob
        import re
        info = json.load(open(os.path.join(self.proj, 'Content', 'Data', 'ue_chars.json'), encoding='utf-8'))
        src = ''.join(open(f, encoding='utf-8').read() for f in glob.glob(os.path.join(UE, 'Source', 'Basou', '*.cpp')))
        clips = set(re.findall(r'(?:PlayClip|PlayAction)\(TEXT\("(\w+)"', src)) | set(re.findall(r'AddLoop\(Out, TEXT\("(\w+)"', src)) | set(re.findall(r'Gaits\.Add\(TEXT\("(\w+)"', src)) | set(re.findall(r'FName (?:Ride|Fidget)\(TEXT\("(\w+)"', src))
        clips |= {c for l in re.findall(r'\{ TEXT\("\w+"\), \{ (.*?) \}', src) for c in re.findall(r'"(\w+)"', l)}
        self.assertLessEqual({'ride_horse', 'walk_old2', 'trot_old', 'sprint', 'idle_back', 'idle_hip', 'idle_hips', 'idle_fold', 'idle_front'}, clips)
        # 立ち姿の割り当て・腕の開き・腰の曲がりは Web版と同じ
        js = open(os.path.join(REPO, 'src', 'chars', 'character.js'), encoding='utf-8').read()
        cpp = open(os.path.join(UE, 'Source', 'Basou', 'BasouAnimInstance.cpp'), encoding='utf-8').read()
        table = lambda name, val: dict(re.findall(r'(\w+): (%s)' % val, re.search(name + r' = \{(.*?)\}', js).group(1)))
        want = {k: (re.findall(r"'(\w+)'", v), float(table('ARM', r'[\d.]+').get(k, 0))) for k, v in table('const STAND', r'\[[^\]]*\]').items()}
        got = {w: (re.findall(r'TEXT\("(\w+)"\)', l), float(a)) for w, l, a in re.findall(r'\{ TEXT\("(\w+)"\), \{ (.*?) \}, ([\d.]+)f \}', cpp)}
        self.assertEqual(len(want), 13)
        self.assertEqual(got, want)
        self.assertLessEqual({c for q, _ in got.values() for c in q}, clips)
        for k, v in table('const STOOP', r'[\d.]+').items():
            self.assertAlmostEqual(info['anim']['clips'][k]['stoop'], float(v), msg=k)
        clips |= {q['clip'] for q in self.walk(json.load(open(os.path.join(self.tmp, 'data', 'weapons.json'), encoding='utf-8'))) if isinstance(q.get('clip'), str)}
        self.assertGreater(len(clips), 15)
        for c in clips:
            self.assertIn('/Game/Basou/Anims/A_' + c, self.F.ASSETS)
        npc = json.load(open(os.path.join(self.tmp, 'data', 'npcs.json'), encoding='utf-8'))
        for q in self.walk(npc):
            if isinstance(q.get('archetype'), str):
                self.assertIn(q['archetype'], info['chars'])
        for k, c in info['chars'].items():
            self.assertIn('/Game/Basou/Chars/SK_' + k, self.F.ASSETS)
            for i in range(c['variants']):
                self.assertIn('/Game/Basou/Materials/M_Char_%s_v%d' % (k, i), self.F.ASSETS)
        for k in ('boar', 'monkey', 'cat', 'dog', 'crow', 'egret', 'chicken', 'horse'):
            self.assertIn('/Game/Basou/Models/SM_' + k, self.F.ASSETS)

    def walk(self, o):
        if isinstance(o, dict):
            yield o
            o = list(o.values())
        if isinstance(o, list):
            for v in o:
                yield from self.walk(v)

    def test_5_second_run(self):
        """2回目は取り込み直さず、置いた物も増えない。自分で足した物は残る"""
        n = len(self.F.ACTORS)
        mine = self.F.cls('StaticMeshActor')()
        mine.p['tags'] = []
        self.F.ACTORS.append(mine)
        self.assertTrue(self.B.main())
        self.assertEqual(len(self.F.ACTORS), n + 1)
        self.assertIn(mine, self.F.ACTORS)
        rep = open(os.path.join(self.proj, 'Saved', 'BasouBuild', 'report.txt'), encoding='utf-8-sig').read()
        self.assertIn('今回新しく取り込んだのは 0 個', rep)

    def report(self):
        with open(os.path.join(self.proj, 'Saved', 'BasouBuild', 'report.txt'), encoding='utf-8-sig') as f:
            return f.read()

    def complete(self):
        """どの形にも素材と当たり判定が付き、どの素材も絵もある"""
        n = 0
        for k, a in self.F.ASSETS.items():
            if '/Models/SM_' in k and hasattr(a, 'mats') and not k.endswith('SM_Probe'):
                n += 1
                self.assertEqual(len(a.mats), len(a.p['static_materials']), k)
                for m in a.mats.values():
                    self.assertIs(self.F.ASSETS.get(m.path), m, k)
                self.assertIsNotNone(a.col, k)
                if '/SM_Terrain_' in k:
                    self.assertEqual((a.col, a.nan.p.get('fallback_percent_triangles')), ('mesh', 1.0), k)
            if k.startswith('/Game/Basou/Textures/'):
                self.assertFalse(a.guessed, k + ' を UE が勝手に凹凸や全天の絵として直す')
        self.assertGreater(n, 500)

    def broken(self, fresh=True, **fault):
        """失敗を起こして村づくりを通し、報告を返す"""
        if fresh:
            self.F.ASSETS.clear()
            os.remove(os.path.join(self.proj, 'Saved', 'BasouBuild', 'state.json'))
        self.F.FAULT.update(fault)
        try:
            self.assertFalse(self.B.main())
        finally:
            self.F.FAULT.clear()
        r = self.report()
        self.assertIn('RESULT=PARTIAL', r)
        self.assertNotIn('遊べます', r)
        self.assertNotIn('差し支えない', r)
        return r

    def repaired(self):
        self.assertTrue(self.B.main(), self.report()[:3000])
        self.assertIn('RESULT=OK', self.report())
        self.complete()
        return self.report()

    def test_7a_no_renderer(self):
        """描画の係がいない起動: 素材を「できた」と数えず、エディターでのやり直しを頼む。やり直しで全部そろう"""
        r = self.broken(no_renderer=True)
        self.assertIn('RETRY=EDITOR', r)
        self.assertIn('できている素材 0 種類', r)
        r = self.repaired()
        self.assertNotIn('RETRY=EDITOR', r)
        self.assertIn('前回のままは 0）', r)
        self.assertIn('今回新しく取り込んだのは 0 個', r)        # 形は1回目の物をそのまま使う

    def test_7b_picture_and_nanite(self):
        """絵が1枚断られても、その絵を使う素材だけが失敗し、残りはできる。Nanite の設定の失敗も覚えておく"""
        r = self.broken(picture=('T_gnd_c0',), nanite=True)
        self.assertNotIn('RETRY=EDITOR', r)
        self.assertNotIn('/Game/Basou/Textures/T_gnd_c0', self.F.ASSETS)
        bad = set(__import__('re').findall(r'(?m)^ *×素材 (M_\w+)', r))
        self.assertIn('M_Terrain', bad)
        for k in ('M_Sea', 'M_River', 'M_Falls', 'M_Paddy', 'M_FxFire', 'M_Rice'):
            self.assertNotIn(k, bad)
            self.assertIn('/Game/Basou/Materials/' + k, self.F.ASSETS)
        self.assertIn('形 SM_Terrain_0_0 が仕上がっていません', r)
        r = self.repaired()
        self.assertNotIn('前回のままは 0）', r)

    def test_7c_collision(self):
        """当たり判定が付かなかった形は、直ったあとの2回目で必ず付く（例外でも、False が返るだけでも）"""
        for how in ('false', 'raise'):
            r = self.broken(collision=how)
            self.assertIn('形 SM_Terrain_0_0 が仕上がっていません', r)
            self.repaired()

    def test_7d_damaged_later(self):
        """できた物があとから欠けても（素材が消えた・当たりが外れた）、次の回に見つけて直す"""
        self.repaired()
        A = self.F.ASSETS
        del A['/Game/Basou/Materials/M_Terrain']
        del A['/Game/Basou/Textures/T_wave']
        t = A['/Game/Basou/Models/SM_Terrain_1_1']
        t.col = None
        A['/Game/Basou/Models/SM_Terrain_2_2'].mats.clear()
        r = self.repaired()
        self.assertEqual(t.col, 'mesh')
        self.assertIn('今回新しく取り込んだのは 0 個', r)
        r = self.repaired()                # そろっていれば、次は何も作り直さない
        self.assertIn('今回作ったのは 0、', r)
        self.assertIn('付け直したのは 0 個', r)

    def test_8_exact_pin_names(self):
        """入力の名前は、空白と大文字小文字の違いだけを許す。似た名前へ間違ってつながない"""
        import basou_ue as U
        m = U.Mat('M_PinTest')
        e, c = m.n('SingleLayerWaterMaterialOutput'), m.c1(1)
        m.link(c, e, 'ScatteringCoefficients')
        self.assertEqual((list(e.p['_in']), m.errors), (['Scattering Coefficients'], []))
        m.link(c, e, 'Scale')
        self.assertEqual(len(m.errors), 1)
        self.assertEqual(list(e.p['_in']), ['Scattering Coefficients'])
        with open(os.path.join(UE, 'Content', 'Python', 'basou_mats.py'), encoding='utf-8') as f:
            self.assertNotIn("('VC', m.n('VertexColor'))", f.read())       # 頂点の色は、光の計算用に戻してから渡す

    def test_6_clip_names(self):
        c = self.B.clip_name
        self.assertEqual(len(self.B.CLIPS), 62)
        for k in self.B.CLIPS:      # idle と idle_hip と idle_hips も取り違えない
            self.assertIn('/Game/Basou/Anims/A_' + k, self.F.ASSETS)
            self.assertEqual(c('SK_ume_Anim_' + k, 'SK_ume'), k)
            self.assertEqual(c('anims_' + k), k)


if __name__ == '__main__':
    unittest.main()
