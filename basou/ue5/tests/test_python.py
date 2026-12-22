# -*- coding: utf-8 -*-
"""村づくりの台本のうち、UEの外で動く部分の検査。  python3 ue5/tests/test_python.py
座標の変換・GLBの分割・地形・道・PNG・WAV・偽の unreal を使った通し実行（2回目に作り直さないことも）を見る。"""
import json
import math
import os
import random
import shutil
import sys
import tempfile
import unittest
import wave
import zlib

HERE = os.path.dirname(os.path.abspath(__file__))
UE = os.path.dirname(HERE)
REPO = os.path.dirname(UE)
sys.dont_write_bytecode = True
sys.path[:0] = [HERE, os.path.join(UE, 'Content', 'Python')]
import basou_geo as geo  # noqa: E402
import basou_glb as glb  # noqa: E402
import basou_wav as wav  # noqa: E402


def near(a, b, e=1e-3):
    return all(abs(x - y) <= e for x, y in zip(a, b))


def ue_rot(yaw, v):
    """UEの Yaw 回転（+X → +Y へ回る）"""
    c, s = math.cos(math.radians(yaw)), math.sin(math.radians(yaw))
    return (v[0] * c - v[1] * s, v[0] * s + v[1] * c, v[2])


def world():
    return json.load(open(os.path.join(REPO, 'data', 'world.json'), encoding='utf-8'))


def village():
    d = os.path.join(REPO, 'data')
    return geo.Village(world(), open(os.path.join(d, 'heightmap.bin'), 'rb').read(), open(os.path.join(d, 'surface.bin'), 'rb').read())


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
        k = 100 * v.n + 200
        self.assertAlmostEqual(v.at(-512 + 400, -512 + 200), v.h[k], 4)
        lo, hi = v.w['heightmap']['min'], v.w['heightmap']['max']
        self.assertTrue(lo - .01 <= min(v.h) and max(v.h) <= hi + .01)

    def test_tiles_join(self):
        """となり合う地面の板のふちが、ぴったり同じ高さ"""
        a, ax, az = self.v.terrain_tile(2, 3)
        b, bx, bz = self.v.terrain_tile(3, 3)
        self.assertEqual((bx - ax, bz - az), (128, 0))
        A, B = a.prims['M_Terrain'], b.prims['M_Terrain']
        for j in range(65):
            self.assertEqual(A.pos[(j * 65 + 64) * 3 + 1], B.pos[(j * 65) * 3 + 1])
        for i in range(0, len(A.idx), 999):
            self.assertGreater(geo._cross(A, *A.idx[i - i % 3:i - i % 3 + 3])[1], 0)

    def test_roads(self):
        rs = self.v.roads()
        self.assertEqual(len(rs), len(self.v.w['roads']))
        for rid, s in rs:
            for p in s.prims.values():
                for i in range(0, len(p.idx), 3):
                    self.assertGreaterEqual(geo._cross(p, *p.idx[i:i + 3])[1], 0)
                for i in range(0, len(p.pos), 3):    # 地面に埋まっていない（橋は別）
                    self.assertGreater(p.pos[i + 1], self.v.at(p.pos[i], p.pos[i + 2]) - .06)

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

    def test_shapes_finite(self):
        for n in ('river', 'fields', 'structures', 'decor', 'outer'):
            s = getattr(self.v, n)()
            self.assertGreater(s.tris(), 0, n)
            for p in s.prims.values():
                self.assertTrue(all(map(math.isfinite, p.pos)), n)
                self.assertEqual(len(p.pos), len(p.nrm))
                self.assertEqual(len(p.uv) // 2, p.count())
                self.assertEqual(len(p.col) // 4, p.count())
                self.assertLess(max(p.idx), p.count())

    def test_png(self):
        f = os.path.join(tempfile.mkdtemp(), 'a.png')
        geo.write_png(f, 2, 2, bytes(range(12)))
        d = open(f, 'rb').read()
        i = d.index(b'IDAT')
        self.assertEqual(zlib.decompress(d[i + 4:i + 4 + int.from_bytes(d[i - 4:i], 'big')]), b'\0' + bytes(range(6)) + b'\0' + bytes(range(6, 12)))


class Sound(unittest.TestCase):
    def test_all(self):
        d = tempfile.mkdtemp()
        for k, p in wav.write_all(d):
            w = wave.open(p)
            self.assertEqual((w.getnchannels(), w.getsampwidth()), (1, 2))
            self.assertGreater(w.getnframes(), 1000, k)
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
        try:
            os.symlink(os.path.join(REPO, 'assets'), os.path.join(cls.tmp, 'assets'))
        except OSError:      # Windows では近道を作れないことがある
            shutil.copytree(os.path.join(REPO, 'assets'), os.path.join(cls.tmp, 'assets'))
        cls.F = fake_unreal
        cls.F.make(cls.proj)
        import basou_build
        cls.B = basou_build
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
        self.assertNotIn('気になる点', self.rep)

    def test_2_everything_placed(self):
        w = self.world
        got = {}
        for a in self.F.ACTORS:
            if hasattr(a, 'xf') and 'collide' in a.__dict__:
                got[str(a.mid)] = max(got.get(str(a.mid), 0), len(a.xf))
        for k, v in w['instances'].items():
            self.assertGreaterEqual(got.get(k, 0), len(v), k)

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
        clips = set(re.findall(r'(?:PlayClip|PlayAction)\(TEXT\("(\w+)"', src)) | set(re.findall(r'AddLoop\(Out, TEXT\("(\w+)"', src)) | set(re.findall(r'Gaits\.Add\(TEXT\("(\w+)"', src))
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

    def test_6_clip_names(self):
        c = self.B.clip_name
        self.assertEqual(len(self.B.CLIPS), 53)
        for k in self.B.CLIPS:
            self.assertIn('/Game/Basou/Anims/A_' + k, self.F.ASSETS)
            self.assertEqual(c('SK_ume_Anim_' + k, 'SK_ume'), k)
            self.assertEqual(c('anims_' + k), k)


if __name__ == '__main__':
    unittest.main()
