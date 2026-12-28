# -*- coding: utf-8 -*-
"""婆走 -BASOU- UE5.9 村づくり

data/*.json と assets/ の GLB から、素材・モデル・音・マップを作る。何度実行しても同じ結果になる。
前回うまくできた物で、元の材料も作り方も変わっていない物だけを飛ばす。失敗した物は記録せず、次の回に作り直す。

動かし方（どちらでも同じ）
 ・SETUP_WINDOWS.bat から（UnrealEditor-Cmd.exe … -run=pythonscript -script=…）
 ・エディターを開いた状態で  下の入力欄を「Python」にして  import basou_build; basou_build.main()
結果は  Saved/BasouBuild/村づくり報告.txt  に日本語で残る。1つの作業が失敗しても残りは続ける。

※ この台本は UE5.9 の実機で動かして確かめたものではない。公開されている Python API の説明書（5.9版の頁。2026-12-27 に確認）と照らし合わせて書き、
   UEの外で動く部分（形の計算・ファイルの分割）と、偽の unreal での通し実行だけを ue5/tests/test_python.py で試してある。
"""
import json
import math
import os
import random
import re
import shutil
import sys

HERE = os.path.dirname(os.path.abspath(__file__)) if '__file__' in globals() else os.path.join(os.getcwd(), 'Content', 'Python')
if HERE not in sys.path:
    sys.path.insert(0, HERE)

import unreal  # noqa: E402
import basou_geo as geo  # noqa: E402
import basou_glb as glb  # noqa: E402
import basou_wav as wav  # noqa: E402
import basou_mats as M  # noqa: E402
import basou_struct as works  # noqa: E402
import basou_water as water  # noqa: E402
from basou_ue import ANIMS, AUDIO, CHARS, LEVEL, MAPS, MATS, MODELS, R, TAG, TEX, UI, Paths, State, batches, lib, load, put, run_tasks, sub  # noqa: E402

# 名前 → [壊れ方, 重さkg]。壊れ方は C++ の SetBreakable と同じ（glass=割れる wood=砕ける light=転がる）
BREAK = {
    'cone': ('light', 2), 'gomi_bag': ('light', 4), 'bucket': ('light', 1.5), 'crate': ('light', 6), 'planter': ('pot', 7), 'bonsai': ('pot', 5), 'melon_box': ('light', 9),
    'tire': ('light', 9), 'barricade': ('light', 14), 'drum': ('light', 22), 'goal_gate': ('light', 2), 'kakashi': ('light', 8), 'laundry': ('light', 5), 'bamboo_pole': ('light', 8),
    'signboard': ('light', 14), 'busstop': ('light', 30), 'bench': ('light', 24), 'curve_mirror': ('light', 40), 'jihanki': ('light', 90), 'post': ('light', 100), 'gomi_net': ('light', 60),
    'mujin': ('wood', 40), 'lpgas': ('light', 70), 'lantern': ('light', 100), 'haystack': ('light', 40), 'fence': ('wood', 30), 'chochin': ('light', 1), 'stall': ('wood', 90),
    'saisen': ('light', 70), 'taiko': ('light', 35), 'tea_set': ('pot', 1), 'blockwall': ('tile', 100), 'hedge': ('wood', 45), 'bush': ('wood', 20), 'susuki': ('wood', 5), 'persimmon': ('wood', 90),
    'greenhouse': ('glass', 100), 'guardrail': ('light', 100), 'flower_a': ('wood', 2), 'flower_b': ('wood', 2), 'cabbage': ('wood', 2), 'daikon_plant': ('wood', 2), 'negi': ('wood', 2),
    'reed': ('wood', 3), 'fern': ('wood', 2), 'ice_box': ('light', 6), 'buoy': ('light', 8), 'fish_rack': ('wood', 25), 'lifebuoy': ('light', 3), 'net_pile': ('light', 40), 'driftwood': ('light', 30)}
NO_COLLIDE = ('susuki', 'flower_a', 'flower_b', 'cabbage', 'daikon_plant', 'negi', 'grass_tuft', 'chochin', 'tea_set', 'bush', 'rice_patch', 'grass_patch',
              'fern', 'reed', 'wild_a', 'wild_b', 'shrub_a', 'shrub_b', 'pebbles', 'seaweed_rack')
# 同じ種類の木ばかり並ばないよう、近い仲間を混ぜる（モデルがある物だけ。割合は Web版 trees.js と同じ）
MIX = {'sugi': (('sugi', .52), ('sugi_b', .32), ('hinoki', .16)), 'broadleaf_a': (('broadleaf_a', .62), ('keyaki', .16), ('momiji', .10), ('broadleaf_b', .12)), 'broadleaf_b': (('broadleaf_b', .72), ('broadleaf_a', .20), ('momiji', .08))}
LAMP_COLOR = {'LIGHT_red': (255, 40, 22, 255), 'LIGHT_sign': (255, 248, 235, 255)}      # ほかは電球の色
ROCKS = re.compile('boulder|sea_stack|rock_flat')      # まわりの岩盤の色に寄せる（inst.js の ROCK と同じ）
CONIFER = ('sugi', 'sugi_b', 'hinoki', 'matsu', 'kuromatsu')
# 木の足もとの下草や倒木: (モデル, 割合, 大きさ)
UNDER = (('fern', .50, 1.0), ('shrub_a', .17, .9), ('shrub_b', .23, 1.0), ('stump', .035, .9), ('deadwood', .028, 1.0), ('moss_rock', .037, .55))



# ───────────────────────── 取り込み ─────────────────────────
def static_pipeline(nanite):
    """静的メッシュ用の取り込み設定。素材は自前で作るので読み込まない"""
    p = unreal.InterchangeGenericAssetsPipeline()
    put(p, use_source_name_for_asset=True, asset_type_sub_folders=False, scene_name_sub_folder=False)
    put(p.get_editor_property('mesh_pipeline'), import_static_meshes=True, import_skeletal_meshes=False, combine_static_meshes=True, build_nanite=nanite, collision=False, import_collision=False, generate_lightmap_u_vs=False)
    put(p.get_editor_property('common_meshes_properties'), vertex_color_import_option=unreal.InterchangeVertexColorImportOption.IVCIO_REPLACE, recompute_normals=False, recompute_tangents=True, use_full_precision_u_vs=True)
    m = p.get_editor_property('material_pipeline')
    put(m, import_materials=False)
    put(m.get_editor_property('texture_pipeline'), import_textures=False)
    put(p.get_editor_property('animation_pipeline'), import_animations=False)
    return p


def skeletal_pipeline(skeleton, name=None, anim_only=False):
    p = unreal.InterchangeGenericAssetsPipeline()
    put(p, use_source_name_for_asset=not anim_only, asset_type_sub_folders=False, scene_name_sub_folder=False)
    put(p.get_editor_property('mesh_pipeline'), import_static_meshes=False, import_skeletal_meshes=not anim_only, create_physics_asset=True, import_morph_targets=True)
    put(p.get_editor_property('common_meshes_properties'), vertex_color_import_option=unreal.InterchangeVertexColorImportOption.IVCIO_REPLACE)
    put(p.get_editor_property('animation_pipeline'), import_animations=True)
    if anim_only:
        put(p.get_editor_property('material_pipeline'), import_materials=False)
        put(p.get_editor_property('common_skeletal_meshes_and_animations_properties'), import_only_animations=True)
    if skeleton:
        put(p.get_editor_property('common_skeletal_meshes_and_animations_properties'), skeleton=skeleton)
    return p


# ───────────────────────── モデル ─────────────────────────
class Model:
    def __init__(self, mid, group):
        self.id, self.group = mid, group
        self.boxes, self.points, self.parts = [], [], []
        self.mesh_collision, self.placeholder, self.size = False, False, 1.0


def glb_sources(P):
    """読み込むGLBの一覧。assets/world/ue が本命、ue5/Import/models は予備"""
    out = {}
    for d in (os.path.join(P.imp, 'models'), os.path.join(P.assets, 'world', 'ue')):
        if os.path.isdir(d):
            for f in sorted(os.listdir(d)):
                if f.lower().endswith('.glb'):
                    out[os.path.splitext(f)[0]] = os.path.join(d, f)
    return out


def stage_models(P, world):
    """GLBを1モデルずつに分けて Saved/BasouBuild/stage に書く。→ (モデル, 書いたファイル, 素材)"""
    models, files, mats, info = {}, [], {}, {}

    def emit(name, shape, kind, collision=None, gmats=None):
        """kind: nanite か plain。素材名は「群の名前_元の名前」に付け替える"""
        if not shape.tris():
            return False
        slots = glb.write_glb(P.st(name + '.glb'), shape, name)
        files.append({'name': name, 'kind': kind, 'collision': collision, 'leafy': any(info.get(s, {}).get('kind') == 'cut' for s in slots) if gmats != 'own' else False, 'slots': [[s, s if s in M.ORIGINAL else 'M_%s_%s' % (gmats, s[2:] if s.startswith('M_') else s)] for s in slots]})
        return True

    for group, path in sorted(glb_sources(P).items(), key=lambda q: (q[0] == 'animals', q[0])):
        try:
            g = glb.Glb(path)
            info = glb.materials_of(g)
            used = {}
            for n, d in info.items():
                for key, suf in (('base', 'col'), ('orm', 'orm'), ('normal', 'nrmgl'), ('emissive_tex', 'emi')):
                    if d[key] is None:
                        continue
                    b, mime, _ = g.image_bytes(d[key])
                    ext = {'image/png': '.png', 'image/jpeg': '.jpg'}.get(mime)
                    if not ext:
                        d.setdefault('lack', []).append('%s の画像%d（UE が読めない形式 %s）' % (group, d[key], mime))
                        continue
                    tn = used.setdefault((d[key], suf), 'T_glb_%s_%d_%s' % (group, d[key], suf))
                    fp = P.st(tn + ext)
                    with open(fp, 'wb') as f:
                        f.write(b)
                    d['t_' + {'base': 'base', 'orm': 'orm', 'normal': 'normal', 'emissive_tex': 'emissive'}[key]] = tn
                mats['M_%s_%s' % (group, n[2:] if n.startswith('M_') else n)] = d
            for r in g.roots():
                mid = g.nodes[r].get('name', '')
                mid = mid[:-4] if mid.endswith('_rig') else mid
                if not mid or glb.SKIP.search(mid) or mid in models:      # 同じ名前は先に読んだほう（乗れる馬は vehicles のもの）を使う
                    continue
                s = glb.split_model(g, r)
                for q in [s['body']] + [q['shape'] for q in s['parts']]:
                    glb.bake_windows(q, info, group == 'buildings')
                    if ROCKS.match(mid):
                        glb.tint(q, (.70, .66, .60))
                if mid == 'koban' and 'M_paint' in info:      # 赤い門灯と、看板を照らす灯り
                    at = glb.split_red(s['body'], 'M_paint', 'M_lampred', (1.9, 2.4, 2.6), (2.7, 3.0, 3.4))
                    if at:
                        info['M_lampred'] = mats['M_%s_lampred' % group] = dict(info['M_paint'])
                        s['points'].append({'name': 'LIGHT_red', 'pos': [at[0], at[1], at[2] + .35], 'heading': 0.0})
                    else:
                        R.warn('駐在所の赤い門灯が見つかりません（モデルの形が変わったようです）')
                    s['points'].append({'name': 'LIGHT_sign', 'pos': [.3, 3.53, 4.45], 'heading': 0.0})
                m = Model(mid, group)
                m.boxes, m.points, m.mesh_collision = s['boxes'], s['points'], s['mesh_collision']
                lo, hi = s['body'].bounds()
                m.size = max(.1, max(hi[a] - lo[a] for a in range(3))) if s['body'].tris() else 1.0
                movable = group in ('vehicles', 'animals')
                # ガラスなど透ける面は Nanite に入れられないので別の形にする（動く物は Nanite を使わないのでそのまま）
                if not movable:
                    see = glb.Shape()
                    for k in [k for k in s['body'].prims if info.get(k, {}).get('kind') == 'see']:
                        see.prims[k] = s['body'].prims.pop(k)
                    if see.tris():
                        s['parts'].append({'name': 'GLASS', 'pos': [0, 0, 0], 'shape': see, 'extras': {}})
                kind = 'plain' if movable or m.mesh_collision or s['body'].tris() < 200 else 'nanite'
                col = 'mesh' if m.mesh_collision else m.boxes or None
                if not emit('SM_' + mid, s['body'], kind, col, group):
                    if not s['parts']:
                        R.warn('モデル %s は中身が空です' % mid)
                        continue
                    box = glb.Shape()      # 本体が無く部品だけのモデル。目に見えない小さな箱を本体にする
                    box.box('M_Dark', 0, .01, 0, .005, .005, .005)
                    emit('SM_' + mid, box, 'plain', col, group)
                for q in s['parts']:
                    an = glb_name('%s__%s' % (mid, q['name']))
                    door = q['name'].startswith('DOOR_')
                    lo, hi = q['shape'].bounds() if q['shape'].tris() else ([0] * 3, [0] * 3)
                    # 壊れる部品・扉・車輪の当たりは、外形の箱で十分
                    bx = [[(lo[a] + hi[a]) / 2 for a in range(3)] + [max(.02, (hi[a] - lo[a]) / 2) for a in range(3)] + [0.0]] if door or q['name'].startswith('BRK_') else None
                    if emit('SM_' + an, q['shape'], 'plain', bx, group):
                        m.parts.append({'name': q['name'], 'asset': an, 'pos': q['pos'], 'extras': q['extras']})
                models[mid] = m
            R.info('モデルのまとまり「%s」を分けました（%s）' % (group, os.path.basename(path)))
        except Exception as e:
            R.fail('モデルのまとまり「%s」を読めませんでした' % group, e)
    info = {}
    # 届いていないモデルは、大きさの合った仮の形で埋める
    missing = [k for k in list(world.get('instances', {})) + ['rice_patch', 'grass_patch', 'cabbage', 'daikon_plant', 'negi', 'crossing_bar'] if k not in models]
    for k in missing:
        m = Model(k, 'own')
        size = (world.get('sizes') or {}).get(k)
        if k == 'rice_patch':
            shape = geo.blades('M_Rice', 2.0, 7, 5, .62, .011, (.035, .085, .014), (.17, .27, .05), 1)
        elif k == 'grass_patch':
            shape = geo.blades('M_Grass', 3.2, 9, 4, .34, .012, (.030, .055, .012), (.13, .17, .045), 2, .3)
        elif k == 'crossing_bar':
            shape = works.crossing_bar()
        else:
            shape = geo.placeholder(k, size)
            m.placeholder = True
            w, h, d = size or [1, 1, 1]
            tr = k in geo.TREES
            m.boxes = [[0, h / 2, 0, max(.1, w * .04) if tr else w / 2, h / 2, max(.1, w * .04) if tr else d / 2, 0.0]]
            m.size = max(w, h, d)
        emit('SM_' + k, shape, 'nanite' if shape.tris() >= 200 else 'plain', None if k in NO_COLLIDE else m.boxes, 'own')
        models[k] = m
    ph = sorted(k for k in missing if models[k].placeholder)
    if ph:
        R.warn('まだ届いていないモデル %d 種類は、大きさだけ合わせた仮の形です: %s' % (len(ph), ' '.join(ph)))
    meta = {'models': {k: {'parts': [{'name': q['name'], 'asset': q['asset'], 'pos': q['pos']} for q in m.parts], 'points': m.points, 'boxes': m.boxes, 'group': m.group} for k, m in sorted(models.items())}}
    with open(os.path.join(P.data, 'ue_models.json'), 'w', encoding='utf-8') as f:
        json.dump(meta, f, ensure_ascii=False, separators=(',', ':'))
    return models, files, mats


def glb_name(s):
    """UEのアセット名に使えない文字を _ にする"""
    return ''.join(c if c.isalnum() and ord(c) < 128 or c == '_' else '_' for c in s)


def stage_land(P, V, W, stunts=()):
    """地形・道・水・構造物の形と、素材が読む図を書き出す。→ (ファイル, 置く場所)"""
    files, place = [], []

    def emit(name, shape, collision, at=(0, 0, 0), kind='plain', cast=True, **more):
        if shape.tris():
            slots = glb.write_glb(P.st(name + '.glb'), shape, name)
            files.append(dict({'name': name, 'kind': kind, 'collision': collision, 'slots': [[s, s] for s in slots]}, **more))
            place.append((name, at, collision is not None, cast))
        return shape.tris()
    cells = V.CELLS
    nt, tri = (V.n - 1) // cells, 0
    for tz in range(nt):
        for tx in range(nt):
            s, x, z = V.terrain_tile(tx, tz, cells)
            tri += emit('SM_Terrain_%d_%d' % (tx, tz), s, 'mesh', (x, 0, z), 'nanite', exact=True)
    out = emit('SM_Outer', V.outer(), None, kind='nanite', cast=False)
    road = sum(emit('SM_Road_' + glb_name(rid), s, None, cast=False) for rid, s in V.roads())
    emit('SM_Fields', V.fields(), None, kind='nanite')
    built = 0
    for name, s, hit, cast in works.Works(V, stunts).all():
        built += emit('SM_W_' + glb_name(name), s, 'mesh' if hit else None, kind='nanite' if s.tris() > 2000 and name != 'Wires' and not hit else 'plain', cast=cast)
    R.info('地形 %d 枚（三角形 %d 万）・外の山と海底（%d 千）・道 %d 本（%d 千）・橋や石垣（%d 千）の形を計算しました' % (nt * nt, tri / 1e4, out / 1e3, len(V.w.get('roads', [])), road / 1e3, built / 1e3))
    n, maps = V.splat()
    for i, a in enumerate(maps):
        geo.write_png(P.st('T_map_w%d.png' % i), n, n, a, 4)
    n, a = V.land_map()
    geo.write_png(P.st('T_map_land.png'), n, n, a)
    n, im = V.minimap()
    geo.write_png(P.st('T_minimap.png'), n, n, im)
    if W:
        wet = 0
        for name, s in W.river_shapes() + W.sea_shapes():
            wet += emit('SM_' + glb_name(name), s, None, kind='water', cast=False)
        for name, s in W.fall_shapes():
            wet += emit('SM_' + glb_name(name), s, None, cast=False)
        for name, (w, h, a) in W.tables().items():
            geo.write_png(P.st(name + '.png'), w, h, a)
        R.info('川 %d 本・海・滝の水面の形を計算しました（三角形 %d 千）' % (len(W.rivers), wet / 1e3))
    return files, place


def exact(a, leafy=False):
    """Nanite の設定を足す。地面は、当たり判定にも使う代替の形を1枚も減らさない（足もとが見た目とずれないように）。葉は、遠くで痩せないように"""
    L = sub(unreal.StaticMeshEditorSubsystem)
    n = L.get_nanite_settings(a)
    put(n, enabled=True)
    if leafy:
        put(n, shape_preservation=unreal.NaniteShapePreservation.PRESERVE_AREA)
    else:
        # position_precision は全部の板で同じにする。板ごとに違うと、となりとの境目に髪の毛ほどのすき間が出る
        put(n, fallback_target=unreal.NaniteFallbackTarget.PERCENT_TRIANGLES, fallback_percent_triangles=1.0, fallback_relative_error=0.0, position_precision=3)
    L.set_nanite_settings(a, n, True)


def is_exact(a, leafy):
    """exact() の設定が入っているか"""
    n = sub(unreal.StaticMeshEditorSubsystem).get_nanite_settings(a)
    q = n.get_editor_property
    if not q('enabled'):
        return False
    if leafy:
        return q('shape_preservation') == unreal.NaniteShapePreservation.PRESERVE_AREA
    return q('fallback_target') == unreal.NaniteFallbackTarget.PERCENT_TRIANGLES and abs(q('fallback_percent_triangles') - 1) < 1e-4 and q('position_precision') == 3


def check_axis(P):
    """1m×2m×3m の箱を取り込んで、UEの読み込みが「X=東 Y=南 Z=上・1m=100cm」になっているか確かめる"""
    glb.write_glb(P.st('SM_Probe.glb'), geo.probe(), 'SM_Probe')
    a = run_tasks([(P.st('SM_Probe.glb'), 'SM_Probe')], MODELS, static_pipeline(False)).get('SM_Probe')
    if a is None:
        raise RuntimeError('試しの箱を取り込めませんでした。Interchange の設定が変わった可能性があります')
    ext = unreal.BasouBuildLibrary.get_mesh_extent(a)
    v = ext[0] if isinstance(ext, tuple) else ext
    got = [round(v.x * 2), round(v.y * 2), round(v.z * 2)]
    if [abs(g - e) <= 2 for g, e in zip(got, (100, 300, 200))] != [True] * 3:
        raise RuntimeError('モデルの向きか単位が想定と違います（期待 100,300,200 / 実際 %s）。basou_geo.py の ue_pos と読み込み設定を見直してください' % got)
    R.info('モデルの向きと単位は想定どおりです')
    # 絵の番地の縦が上下逆に読まれていないか。逆なら、これから書き出す形のほうで直す
    try:
        d = a.get_static_mesh_description(0)
        q = []
        for i in range(min(36, d.get_vertex_instance_count())):
            v = unreal.VertexInstanceID()
            v.import_text('(IDValue=%d)' % i)      # 番号は直接は書き換えられない決まりなので、文字から読ませる
            q.append(d.get_vertex_instance_uv(v, 0))
        us, vs = [p.x for p in q], [p.y for p in q]
    except Exception as e:
        us = []
        R.warn('絵の番地の向きは確かめられませんでした（%s）。川の模様が逆さのときは basou_glb.py の FLIP_V を True にしてください' % str(e).split('\n')[0][:100])
    if us:
        glb.FLIP_V = min(vs) > .5
        if abs(min(us) - 40) > .02 or not (max(vs) < .2 or min(vs) > .8):
            R.warn('絵の番地が想定と違います（横 %.3f〜%.3f 縦 %.3f〜%.3f）' % (min(us), max(us), min(vs), max(vs)))
        R.info('絵の番地の縦は%s' % ('逆さに読まれるので、書き出す側で直します' if glb.FLIP_V else '想定どおりです'))


def import_meshes(P, S, files):
    """形の取り込み → 素材の割り当て → 当たり判定 → 保存。
    素材・当たり判定・Nanite の設定まで全部うまくいった形だけを「できた」と記録する。前回できた形も、素材と当たりが付いているかは毎回確かめる"""
    n_new = n_ok = n_fix = 0
    # 設定の並びだけが変わった場合も拾えるよう、当たり判定と素材名も指紋に入れる
    todo = []
    for f in files:
        path = MODELS + '/' + f['name']
        h = S.digest(P.st(f['name'] + '.glb'), json.dumps([f['collision'], f['slots'], f['kind'], f.get('exact'), f.get('leafy'), glb.FLIP_V]))
        if not S.same(path, h):
            todo.append((f, h))
            continue
        try:
            a = load(path)
            why, fixed = finish_mesh(a, f, False)
            if fixed and not why and not lib().save_loaded_asset(a, False):
                why = ['保存できない']
        except Exception as e:
            why, fixed = [str(e).split('\n')[0][:120]], False
        if why:
            S.drop(path)
            R.fail('形 %s が仕上がっていません: %s' % (f['name'], ' / '.join(why)))
        else:
            n_ok += 1
            n_fix += bool(fixed)
    total = len(todo)
    for kind in ('plain', 'water', 'nanite'):
        part = [t for t in todo if t[0]['kind'] == kind]
        for b in batches(part, 24):
            lost = len(R.lost)
            for f, _ in b:
                S.drop(MODELS + '/' + f['name'])
            try:
                got = run_tasks([(P.st(f['name'] + '.glb'), f['name']) for f, _ in b], MODELS, static_pipeline(kind == 'nanite'))
            except Exception as e:
                R.fail('形の取り込みに失敗（%s ほか）' % b[0][0]['name'], e)
                continue
            pipe = ['取り込みの設定 ' + s for s in R.lost[lost:]]
            for f, h in b:
                a = got.get(f['name'])
                if a is None:
                    R.fail('形を取り込めませんでした: ' + f['name'])
                    continue
                try:
                    why = pipe + finish_mesh(a, f, True)[0]
                    if not lib().save_loaded_asset(a, False):
                        why.append('保存できない')
                except Exception as e:
                    why = [str(e).split('\n')[0][:120]]
                n_new += 1
                if why:
                    R.fail('形 %s が仕上がっていません: %s' % (f['name'], ' / '.join(why)))
                else:
                    S.set(MODELS + '/' + f['name'], h)
                    n_ok += 1
            S.save()
            unreal.log('[婆走] 形の取り込み %d / %d' % (n_new, total))
    R.info('仕上がった形 %d 個 / 全部で %d 個（今回新しく取り込んだのは %d 個、付け直したのは %d 個）' % (n_ok, len(files), n_new, n_fix))


def finish_mesh(a, f, fresh):
    """形に素材・Nanite の設定・当たり判定を付ける。fresh でなければ、付いているかを見て、足りない所だけ付け直す。→ ([だめだった所], 付け直したか)"""
    why, fixed = assign(a, f['slots'])
    L, B, lost = sub(unreal.StaticMeshEditorSubsystem), unreal.BasouBuildLibrary, len(R.lost)
    if f.get('exact') or (f['kind'] == 'nanite' and f.get('leafy')):
        leafy = not f.get('exact')
        if fresh or not is_exact(a, leafy):
            exact(a, leafy)
            fixed = True
            if not is_exact(a, leafy):
                why.append('Nanite の細かい設定')
    if fresh and f['kind'] == 'water':
        # 波で上下に動く分だけ、見えているかの判定を広げておく
        put(a, positive_bounds_extension=unreal.Vector(0, 0, 250), negative_bounds_extension=unreal.Vector(0, 0, 250), generate_mesh_distance_field=False)
    c, C = f['collision'], unreal.CollisionTraceFlag

    def solid():
        """当たり判定が、付けたいとおりに付いているか（箱は数で見る）"""
        t, n = L.get_collision_complexity(a), L.get_simple_collision_count(a)
        return t == C.CTF_USE_COMPLEX_AS_SIMPLE if c == 'mesh' else t == C.CTF_USE_SIMPLE_AS_COMPLEX and n == len(c or [])
    if fresh or not solid():
        if c == 'mesh':
            done = B.set_mesh_collision(a)
        elif c:
            done = B.set_box_collision(a, [unreal.Vector(*geo.ue_pos(q[0], q[1], q[2])) for q in c], [unreal.Vector(q[3] * 100, q[5] * 100, q[4] * 100) for q in c], [geo.ue_yaw_mesh(q[6]) for q in c])
        else:
            done = B.clear_collision(a)
        fixed = True
        if not done or not solid():
            why.append('当たり判定')
    return why + ['設定 ' + s for s in R.lost[lost:]], fixed


def assign(mesh, slots):
    """slots = [[GLBの中の素材名, 使うマテリアル名], …]。名前で合わせ、だめなら並び順で合わせる。→ ([足りない素材], 付け替えたか)"""
    by, why, fixed = {a: b for a, b in slots}, [], False
    names = [str(q.get_editor_property('material_slot_name')) for q in mesh.get_editor_property('static_materials')]
    for i, n in enumerate(names):
        want = by.get(n) or (slots[i][1] if i < len(slots) else None)
        m = load(MATS + '/' + want) if want else None
        if m is None:
            why.append('素材 %s が無い' % (want or n))
        elif mesh.get_material(i) != m:
            mesh.set_material(i, m)
            fixed = True
            if mesh.get_material(i) != m:
                why.append('素材 %s を付けられない' % want)
    return why, fixed


# ───────────────────────── 音・人物 ─────────────────────────
def make_audio(P, S):
    A = AUDIO + '/ATT_Basou'
    att = load(A)
    if att is None:
        att = unreal.AssetToolsHelpers.get_asset_tools().create_asset('ATT_Basou', AUDIO, unreal.SoundAttenuation, unreal.SoundAttenuationFactory())
        q = att.get_editor_property('attenuation')
        put(q, falloff_distance=6500.0, attenuation_shape_extents=unreal.Vector(350.0, 0.0, 0.0))
        put(att, attenuation=q)
        lib().save_loaded_asset(att, False)
    d = P.st('wav')
    os.makedirs(d, exist_ok=True)
    new, h = [], {}
    for k, p in wav.write_all(d):
        n = 'S_' + k
        h[n] = S.digest(p)
        if not S.same(AUDIO + '/' + n, h[n]):
            new.append((p, n))
    got = run_tasks(new, AUDIO) if new else {}
    for p, n in new:
        a = got.get(n)
        if a is None:
            R.fail('音を取り込めませんでした: ' + n)
            continue
        lost = len(R.lost)
        put(a, looping=n[2:] in wav.LOOPS, attenuation_settings=att)
        if len(R.lost) > lost or not lib().save_loaded_asset(a, False):
            R.fail('音の設定か保存に失敗: ' + n)
        else:
            S.set(AUDIO + '/' + n, h[n])
    for n in h:                    # 音の届く範囲の設定が消えて作り直されたときも、つなぎ直す
        a = load(AUDIO + '/' + n)
        if a is not None and a.get_editor_property('attenuation_settings') != att:
            put(a, attenuation_settings=att)
            lib().save_loaded_asset(a, False)
    R.info('効果音 %d 種類' % sum(S.same(AUDIO + '/' + n, h[n]) for n in h))


def stage_chars(P):
    """人物の絵を取り込み置き場に出し、服の色違いごとの素材の設定を返す。体格と動きの数値もゲーム用データへ写す"""
    d, mats = os.path.join(P.imp, 'chars'), {}
    meta = os.path.join(d, 'chars.json')
    if not os.path.exists(meta):
        R.warn('人物の設定（ue5/Import/chars/chars.json）がありません')
        return mats
    with open(meta, encoding='utf-8') as f:
        info = json.load(f)
    shutil.copyfile(meta, os.path.join(P.data, 'ue_chars.json'))
    for cid, c in info['chars'].items():
        names = {'normal': ('n', 'nrmgl'), 'orm': ('orm', 'orm')}
        names.update({'c%d' % i: ('c%d' % i, 'c%d_col' % i) for i in range(c['variants'])})
        got, lack = {}, []
        for k, (f, suf) in names.items():
            q = os.path.join(d, 'tex', '%s_%s.png' % (cid, f))
            if os.path.exists(q):
                got[k] = 'T_glb_char_%s_%s' % (cid, suf)
                shutil.copyfile(q, P.st(got[k] + '.png'))
            else:
                lack.append(os.path.basename(q))
        for i in range(c['variants']):
            mats['M_Char_%s_v%d' % (cid, i)] = {'human': True, 'kind': 'cut', 'cutoff': .5, 'two_sided': True, 'color': [1, 1, 1, 1], 'rough': 1.0, 'metal': 0.0, 'emissive': [0, 0, 0], 'emissive_strength': 1.0,
                                                't_base': got.get('c%d' % i), 't_orm': got.get('orm'), 't_normal': got.get('normal'), 'lack': lack}
    CLIPS[:] = list(info['anim']['clips'])
    return mats


def import_chars(P, S):
    """ue5/Import/chars/*.glb（または assets/chars/ue の .glb .fbx）。骨つきの人物と、動き"""
    src, seen = [], set()
    for d in (os.path.join(P.imp, 'chars'), os.path.join(P.assets, 'chars', 'ue')):
        for f in sorted(os.listdir(d)) if os.path.isdir(d) else []:
            stem, ext = os.path.splitext(f.lower())
            if ext in ('.glb', '.fbx') and stem not in seen:
                seen.add(stem)
                src.append(os.path.join(d, f))
    if not src:
        R.warn('人物モデル（ue5/Import/chars）がありません。人は仮の円柱で表示されます')
        return
    src.sort(key=lambda p: ('anim' in os.path.basename(p).lower(), not os.path.basename(p).lower().startswith(('granny', 'ume')), p))
    skel, n, na = None, 0, 0
    for p in src:
        stem, ext = os.path.splitext(os.path.basename(p))
        anim_only = 'anim' in stem.lower()
        name = 'SK_' + stem[3:] if stem.startswith('SK_') else 'SK_' + stem
        h = S.digest(p, 'chars')
        mark = ANIMS + '/.' + stem if anim_only else CHARS + '/' + name
        if anim_only and S.d['files'].get(mark) == h and all(lib().does_asset_exist(ANIMS + '/A_' + c) for c in CLIPS):
            continue
        if not anim_only and S.same(mark, h):
            skel = skel or load(mark).get_editor_property('skeleton')
            n += 1
            continue
        S.drop(mark)
        lost = len(R.lost)
        try:
            if ext.lower() == '.glb':
                glb.Glb(p)          # 圧縮されていて読めない物をここで見分ける
            tmp = CHARS + '/Src_' + glb_name(stem)
            st = P.st(name + ext.lower())
            shutil.copyfile(p, st)
            t = unreal.AssetImportTask()
            put(t, filename=st, destination_path=tmp, destination_name=name, automated=True, replace_existing=True, save=False)
            put(t, async_=False)
            o = unreal.InterchangePipelineStackOverride()
            o.add_pipeline(skeletal_pipeline(skel, name, anim_only))
            put(t, options=o)
            unreal.AssetToolsHelpers.get_asset_tools().import_asset_tasks([t])
            kept = []
            for q in lib().list_assets(tmp, True, False):
                q = str(q).split('.')[0]
                a = lib().load_asset(q)
                if isinstance(a, unreal.SkeletalMesh) and not anim_only:
                    move(q, CHARS + '/' + name)
                    a = load(CHARS + '/' + name)
                    skel = skel or a.get_editor_property('skeleton')
                    kept.append(a)
                elif isinstance(a, unreal.AnimSequence):
                    move(q, ANIMS + '/A_' + clip_name(q.rsplit('/', 1)[1], name))
                    na += 1
                    kept.append(a)
            if not kept:
                raise RuntimeError('骨つきの形も動きも見つかりませんでした')
            n += 0 if anim_only else 1
            lib().save_directory(CHARS, True, True)        # 骨組み・当たりの形など、いっしょにできた物も保存する
            lib().save_directory(ANIMS, True, True)
            if not all(lib().save_loaded_asset(a, False) for a in kept):
                raise RuntimeError('保存できませんでした')
            if len(R.lost) > lost:
                raise RuntimeError('取り込みの設定を入れられませんでした: ' + ' '.join(R.lost[lost:]))
            S.set(mark, h)
        except Exception as e:
            R.fail('人物の取り込みに失敗: ' + os.path.basename(p), e)
    lost = [c for c in CLIPS if not lib().does_asset_exist(ANIMS + '/A_' + c)]
    R.info('人物 %d 人・動き %d 種類' % (n, len(CLIPS) - len(lost)))
    if lost:
        R.fail('取り込めていない動き %d 種類: %s（その場面では、立ったままの姿勢になります）' % (len(lost), ' '.join(lost)))


# 動きの名前の一覧。人物の設定（chars.json）を読んだときに入れ替わる
CLIPS = 'idle walk run'.split()


def clip_name(asset, prefix=''):
    """取り込みで付いた長い名前（例 SK_ume_Anim_run_mad）から、動きの名前（run_mad）を取り出す"""
    s = asset.lower()
    best = ''
    for c in CLIPS:
        if (s == c or s.endswith('_' + c) or s.startswith(c + '_') or ('_' + c + '_') in s) and len(c) > len(best):
            best = c
    return best or glb_name(asset[len(prefix):].strip('_') or asset)


def move(a, b):
    if a == b:
        return
    if lib().does_asset_exist(b):
        lib().delete_asset(b)
    if not lib().rename_asset(a, b):
        raise RuntimeError('名前を付け直せませんでした: %s → %s' % (a, b))


# ───────────────────────── マップ ─────────────────────────
class Level:
    def __init__(self):
        self.L = sub(unreal.LevelEditorSubsystem)
        self.A = sub(unreal.EditorActorSubsystem)
        self.count = 0

    def open(self):
        if lib().does_asset_exist(LEVEL):
            if not self.L.load_level(LEVEL):
                raise RuntimeError('マップを開けませんでした: ' + LEVEL)
            old = [a for a in self.A.get_all_level_actors() if a and TAG in [str(t) for t in a.get_editor_property('tags')]]
            if old:
                self.A.destroy_actors(old)
            R.info('前回自動で置いた %d 個を片づけました（自分で足した物は残しています）' % len(old))
        elif not self.L.new_level(LEVEL):
            raise RuntimeError('新しいマップを作れませんでした: ' + LEVEL)

    def spawn(self, cls, name, folder, loc=(0, 0, 0), yaw=0.0, pitch=0.0):
        a = self.A.spawn_actor_from_class(cls, unreal.Vector(*loc), unreal.Rotator(roll=0.0, pitch=pitch, yaw=yaw))
        if a is None:
            raise RuntimeError('置けませんでした: ' + name)
        a.set_editor_property('tags', [unreal.Name(TAG)])
        try:
            a.set_actor_label(name)
            a.set_folder_path(unreal.Name('Basou/' + folder))
        except Exception:
            pass
        self.count += 1
        return a

    def mesh(self, asset, name, folder, loc, collide=True, cast=True):
        m = load(MODELS + '/' + asset)
        if m is None:
            return None
        a = self.spawn(unreal.StaticMeshActor, name, folder, loc)
        c = a.get_editor_property('static_mesh_component')
        c.set_static_mesh(m)
        c.set_collision_profile_name('BlockAll' if collide else 'NoCollision')
        put(c, cast_shadow=cast)
        if asset.startswith('SM_W_Hidden'):      # 当たりだけの形。見える細い柱の足もとなど
            c.set_visibility(False)
            put(a, hidden=True)
        if asset.startswith(('SM_Sea', 'SM_River', 'SM_Falls')):
            put(c, affect_distance_field_lighting=False, affect_dynamic_indirect_lighting=False)
        return a

    def save(self):
        if not self.L.save_current_level():
            raise RuntimeError('マップを保存できませんでした')


def xform(x, y, z, ry, s):
    return unreal.Transform(location=unreal.Vector(*geo.ue_pos(x, y, z)), rotation=unreal.Rotator(roll=0.0, pitch=0.0, yaw=geo.ue_yaw_mesh(ry)), scale=unreal.Vector(s, s, s))


def offset(i, pos):
    """置いた個体 i=[x,y,z,ry,s] の中の、部品の位置（m）"""
    c, s = math.cos(i[3]), math.sin(i[3])
    k = i[4] if len(i) > 4 and isinstance(i[4], (int, float)) else 1.0
    return (i[0] + (pos[0] * c + pos[2] * s) * k, i[1] + pos[1] * k, i[2] + (-pos[0] * s + pos[2] * c) * k)


def scale_of(i):
    return float(i[4]) if len(i) > 4 and isinstance(i[4], (int, float)) and i[4] else 1.0


def tilt(x, y, z, ry, s, wide=1.0, roll=0.0, pitch=0.0):
    """少し傾けて、横幅を変えて置く（木がみな同じ姿にならないように）"""
    return unreal.Transform(location=unreal.Vector(*geo.ue_pos(x, y, z)), rotation=unreal.Rotator(roll=roll, pitch=pitch, yaw=geo.ue_yaw_mesh(ry)), scale=unreal.Vector(s * wide, s * wide, s))


def forest(inst, models, V):
    """木の種類を混ぜ、大きさと傾きを1本ずつ変える。足もとに下草・倒木・苔の岩を置く。→ {モデル: [置き方]}"""
    rng = random.Random(17)
    have = lambda k: k in models and not models[k].placeholder
    out, spots = {}, []
    for k in sorted(k for k in inst if k in geo.TREES):
        mix = [m for m in MIX.get(k, ()) if have(m[0])] or [(k, 1.0)]
        for i in inst[k]:
            r, name = rng.random() * sum(w for _, w in mix), k
            for q, w in mix:
                name, r = q, r - w
                if r < 0:
                    break
            s = scale_of(i) * (.92 + .16 * rng.random() if name == k else .82 + .34 * rng.random() ** .8)
            le = (.035 if name in CONIFER else .07) * rng.random() ** 1.5
            a = rng.random() * 6.283
            out.setdefault(name, []).append(tilt(i[0], i[1] - .10 - le * .6, i[2], i[3], s, .92 + .16 * rng.random(), math.degrees(le) * math.cos(a), math.degrees(le) * math.sin(a)))
            spots.append(i)
    under = [u for u in UNDER if have(u[0])]
    tot = sum(u[1] for u in under)
    for i in spots if under else []:
        if rng.random() > .62:
            continue
        a, d = rng.random() * 6.283, .9 + 2.6 * rng.random()
        x, z = i[0] + math.cos(a) * d, i[2] + math.sin(a) * d
        if abs(x) > 508 or abs(z) > 508 or V.cls(x, z) not in (0, 1, 3) or V.normal(x, z)[1] < .72:
            continue
        r = rng.random() * tot
        for k, w, k2 in under:
            r -= w
            if r < 0:
                break
        out.setdefault(k, []).append(tilt(x, V.at(x, z) - .04, z, rng.random() * 6.283, k2 * (.65 + .6 * rng.random())))
    for x, z, y, k, s in V.far_trees():
        if have(k):
            out.setdefault(k + '@far', []).append(tilt(x, y - .3, z, rng.random() * 6.283, s, .92 + .16 * rng.random()))
    return out


def gates(LV, md, arr, world):
    """踏切の竿と警報灯。列車が近づくと動く（ABasouCrossing）"""
    bar = load(MODELS + '/SM_crossing_bar')
    pos = {q['name']: q['pos'] for q in md.parts + md.points}
    if bar is None or not all(k in pos for k in ('BAR', 'LIGHT_blink_0', 'LIGHT_blink_1')):
        R.warn('踏切の竿か警報灯の位置が見つからないので、動く踏切を置きませんでした')
        return
    done = set()
    for i in arr:
        x, y, z = offset(i, pos['BAR'])
        k, c = min(enumerate(world.get('crossings') or [{'x': x, 'z': z, 'heading': i[3]}]), key=lambda q: math.hypot(q[1]['x'] - x, q[1]['z'] - z))
        nx, nz = math.cos(c['heading']), -math.sin(c['heading'])      # 道を横切る向き。竿は道の真ん中へ向けて下りる
        if (c['x'] - x) * nx + (c['z'] - z) * nz < 0:
            nx, nz = -nx, -nz
        a = LV.spawn(unreal.BasouCrossing, '踏切_%d' % len(done), '部品', geo.ue_pos(x, y, z), math.degrees(math.atan2(nz, nx)))
        a.setup(bar, *(unreal.Vector(*geo.ue_pos(*offset(i, pos[q]))) for q in ('LIGHT_blink_0', 'LIGHT_blink_1')), k not in done)
        done.add(k)


def place_models(LV, models, world, V):
    inst = dict(world.get('instances', {}))
    for k, v in V.crop_instances().items():
        inst[k] = inst.get(k, []) + v
    n = doors = lamps = 0
    trees = forest(inst, models, V)
    for k, i, hit in V.cave_rocks():      # 洞の口の岩。上に載る岩には当たりを付けない（出入りのじゃまをしない）
        if hit:
            inst[k] = inst.get(k, []) + [i]
        else:
            trees.setdefault(k + '@far', []).append(xform(*i))
    for key, xf in sorted(trees.items()):
        mid, far = key.split('@')[0], key.endswith('@far')
        mesh = load(MODELS + '/SM_' + mid)
        if mesh is None:
            R.warn('置けないモデル: ' + mid)
            continue
        g = LV.spawn(unreal.BasouInstanceGroup, ('遠くの木_' if far and mid in geo.TREES else '岩_' if far else '') + mid, '森')
        g.setup(mesh, xf, unreal.Name(mid), not far and mid not in NO_COLLIDE, 0.0 if mid in geo.TREES or far else 12000.0)
        if mid in BREAK and not far:
            g.set_breakable(unreal.Name(BREAK[mid][0]), float(BREAK[mid][1]))
        n += len(xf)
    for mid, arr in sorted((k, v) for k, v in inst.items() if k not in geo.TREES):
        mesh = load(MODELS + '/SM_' + mid)
        md = models.get(mid)
        if mesh is None or md is None:
            R.warn('置けないモデル: ' + mid)
            continue
        try:
            building = md.group == 'buildings' or mid in ('crossing',)
            cull = 0.0 if building or mid == 'denchu' or mid.startswith(('boat_', 'shed')) else min(42000.0, max(6000.0, md.size * 4600.0))
            if mid == 'rice_patch':
                cull = 22000.0
            g = LV.spawn(unreal.BasouInstanceGroup, mid, 'モデル')
            g.setup(mesh, [xform(i[0], i[1], i[2], i[3], scale_of(i)) for i in arr], unreal.Name(mid), mid not in NO_COLLIDE, cull)
            if mid in BREAK:
                g.set_breakable(unreal.Name(BREAK[mid][0]), float(BREAK[mid][1]))
            n += len(arr)
            if mid == 'crossing':
                gates(LV, md, arr, world)
            for q in md.parts:
                if q['name'] == 'BAR':      # 竿は動くので、踏切の係が持つ
                    continue
                pm = load(MODELS + '/SM_' + q['asset'])
                if pm is None:
                    continue
                at = [offset(i, q['pos']) for i in arr]
                if q['name'].startswith('DOOR_'):
                    ex = q['extras'] or {}
                    sl = ex.get('slide') or [0, 0, 0]
                    for i, p in zip(arr, at):
                        d = LV.spawn(unreal.BasouDoor, '%s_%s' % (mid, q['name']), '扉', geo.ue_pos(*p), geo.ue_yaw_mesh(i[3]))
                        d.setup(pm, unreal.Vector(*geo.ue_pos(*sl)), float(-ex.get('hinge', 0) if ex.get('hinge') else 0 if ex.get('slide') else -95))
                        doors += 1
                    continue
                g = LV.spawn(unreal.BasouInstanceGroup, '%s_%s' % (mid, q['name']), '部品')
                brk = q['name'].startswith('BRK_')
                kind = (q['extras'] or {}).get('brk') or (q['name'].split('_') + ['wood'])[1] if brk else ''
                g.setup(pm, [xform(p[0], p[1], p[2], i[3], scale_of(i)) for i, p in zip(arr, at)], unreal.Name(mid), brk, 0.0 if not brk else 16000.0)
                if brk:
                    g.set_breakable(unreal.Name(kind if kind in ('glass', 'wood', 'shoji', 'tile', 'pot') else 'wood'), 6.0)
            if any(q['name'].startswith('LIGHT_') for q in md.points):
                street = mid == 'denchu'
                for q in md.points:
                    if not q['name'].startswith('LIGHT_') or q['name'].startswith('LIGHT_blink') or lamps > 900:
                        continue
                    for i in arr:
                        a = LV.spawn(unreal.PointLight, '灯り_%s_%s' % (mid, q['name'][6:]), '灯り', geo.ue_pos(*offset(i, q['pos'])))
                        c = a.get_editor_property('point_light_component')
                        c.set_mobility(unreal.ComponentMobility.MOVABLE)
                        put(c, intensity_units=unreal.LightUnits.LUMENS, intensity=1400.0 if street else 170.0, attenuation_radius=1500.0 if street else 700.0, cast_shadows=False, max_draw_distance=16000.0 if street else 6000.0, max_distance_fade_range=1200.0, light_color=unreal.Color(**dict(zip('rgba', LAMP_COLOR.get(q['name'], (255, 206, 150, 255))))))
                        lamps += 1
        except Exception as e:
            R.fail('モデルを置けませんでした: ' + mid, e)
    # 草は128m四方ごとに分ける
    gm = load(MODELS + '/SM_grass_patch')
    if gm:
        for (a, b), arr in sorted(V.grass_instances().items()):
            g = LV.spawn(unreal.BasouInstanceGroup, '草_%d_%d' % (a, b), '草')
            g.setup(gm, [xform(*i) for i in arr], unreal.Name('grass_patch'), False, 9000.0)
            n += len(arr)
    R.info('モデル %d 個・扉 %d 枚・灯り %d 個を置きました' % (n, doors, lamps))


def place_sky(LV):
    LV.spawn(unreal.SkyAtmosphere, '大気', '空')
    a = LV.spawn(unreal.DirectionalLight, '太陽', '空', (0, 0, 30000), yaw=-120.0, pitch=-46.0)
    c = a.get_component_by_class(unreal.DirectionalLightComponent)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    # 光の筋: 太陽の方を見たときに、木や屋根のすき間から光がのびて見える。近い所の細かい影も足す
    put(c, intensity=9.0, atmosphere_sun_light=True, cast_cloud_shadows=True, light_source_angle=.6, enable_light_shaft_bloom=True, bloom_scale=.12, enable_light_shaft_occlusion=True, occlusion_mask_darkness=.35, contact_shadow_length=.02)
    a = LV.spawn(unreal.SkyLight, '空の光', '空', (0, 0, 20000))
    c = a.get_component_by_class(unreal.SkyLightComponent)
    c.set_mobility(unreal.ComponentMobility.MOVABLE)
    put(c, real_time_capture=True, lower_hemisphere_is_black=False)
    a = LV.spawn(unreal.ExponentialHeightFog, '霞', '空', (0, 0, 0))
    c = a.get_component_by_class(unreal.ExponentialHeightFogComponent)
    # 1つ目は山までとどく薄い霞（濃さは天気に合わせて C++ が変える）。2つ目は、田や川の上に低くたまるもや
    put(c, fog_density=.006, fog_height_falloff=.12, enable_volumetric_fog=True, volumetric_fog_distance=9000.0, volumetric_fog_scattering_distribution=.55, fog_max_opacity=.92)
    q = c.get_editor_property('second_fog_data')
    put(q, fog_density=.010, fog_height_falloff=1.6, fog_height_offset=250.0)
    put(c, second_fog_data=q)
    LV.spawn(unreal.VolumetricCloud, '雲', '空')
    a = LV.spawn(unreal.PostProcessVolume, '画づくり', '空')
    s = a.get_editor_property('settings')
    for k, v in dict(auto_exposure_min_brightness=-1.0, auto_exposure_max_brightness=12.0, auto_exposure_bias=.35, bloom_intensity=.5, vignette_intensity=.28, motion_blur_amount=.18, film_grain_intensity=.06,
                     color_saturation=unreal.Vector4(1.04, 1.04, 1.0, 1.0)).items():
        put(s, **{'override_' + k: True, k: v})
    put(a, unbound=True, settings=s)
    R.info('空・太陽・雲・霞・画づくりを置きました')


def build_level(P, V, models, place):
    LV = Level()
    LV.open()
    for name, at, collide, cast in place:
        LV.mesh(name, name[3:], '地形', geo.ue_pos(*at), collide, cast)
    place_models(LV, models, V.w, V)
    place_sky(LV)
    # 村の端の見えない壁
    cube = unreal.EditorAssetLibrary.load_asset('/Engine/BasicShapes/Cube')
    for k, (x, y, sx, sy) in enumerate(((51150, 0, 1, 1024), (-51150, 0, 1, 1024), (0, 51150, 1024, 1), (0, -51150, 1024, 1))):
        a = LV.spawn(unreal.StaticMeshActor, '見えない壁_%d' % k, '地形', (x, y, 10000))
        c = a.get_editor_property('static_mesh_component')
        c.set_static_mesh(cube)
        a.set_actor_scale3d(unreal.Vector(sx, sy, 320))
        c.set_visibility(False)
        put(a, hidden=True)
    with open(os.path.join(P.data, 'pois.json'), encoding='utf-8') as f:
        spawn = json.load(f).get('spawn') or {'x': -47, 'z': 42, 'heading': 1.57}
    y = V.at(spawn.get('x', 0), spawn.get('z', 0))
    LV.spawn(unreal.PlayerStart, '開始位置', '', geo.ue_pos(spawn.get('x', 0), y + 1.2, spawn.get('z', 0)), geo.ue_yaw_facing(spawn.get('heading', 0)))
    LV.save()
    R.info('マップ %s に %d 個を置いて保存しました' % (LEVEL, LV.count))


# ───────────────────────── 全体の流れ ─────────────────────────
def copy_data(P):
    src = os.path.join(P.repo, 'data')
    n = 0
    if os.path.isdir(src):
        for f in os.listdir(src):
            if f.lower().endswith(('.json', '.bin')):
                shutil.copyfile(os.path.join(src, f), os.path.join(P.data, f))
                n += 1
    for need in ('world.json', 'heightmap.bin', 'surface.bin', 'water.bin', 'outer.bin', 'pois.json', 'missions.json', 'activities.json', 'npcs.json', 'vehicles.json', 'weapons.json'):
        if not os.path.exists(os.path.join(P.data, need)):
            raise RuntimeError('必要なデータがありません: Content/Data/%s（basou/data が ue5 の隣にあるか確かめてください）' % need)
    if n:
        R.info('データ %d 個を写しました' % n)


def step(name, fn, *a):
    unreal.log('[婆走] ── %s ──' % name)
    try:
        return fn(*a)
    except Exception as e:
        R.fail(name + ' に失敗', e)
        return None


def make_materials(S, T, mpc, water, mats):
    """素材を1つずつ作る。絵が欠けたり組み立てに失敗したりしても、その素材だけの失敗にして残りを続ける"""
    jobs = (step('地面と水の素材の支度', M.site_jobs, T, mpc, water) or []) + (step('専用の素材の支度', M.own_jobs, T) or [])
    jobs += [(n, d, lambda n=n, d=d: M.make_glb_material(n, d, T, mpc)) for n, d in sorted(mats.items())]
    mark, got = M.source_mark(), []
    for i, (n, about, fn) in enumerate(jobs):
        got.append(step('素材 ' + n, M.make_material, S, T, mark, n, about, fn))
        if i % 10 == 9:
            S.save()
    S.save()
    R.info('できている素材 %d 種類 / 全部で %d 種類（今回作ったのは %d、前回のままは %d）' % (len(jobs) - got.count(None), len(jobs), got.count('new'), got.count('same')))
    if R.no_renderer:
        R.fail('画面なしの起動では素材を組み立てて確かめられませんでした。エディターを開いた状態でのやり直しが要ります')


def main():
    R.reset()
    P = Paths()
    rep = os.path.join(P.out, '村づくり報告.txt')
    plain = os.path.join(P.out, 'report.txt')          # バッチファイルが読む用（英数字の名前）
    finished = False
    S = State(os.path.join(P.out, 'state.json'))
    try:
        if not hasattr(unreal, 'BasouBuildLibrary'):
            raise RuntimeError('ゲーム本体（C++）がまだ組み立てられていません。SETUP_WINDOWS.bat を最初から実行してください')
        copy_data(P)
        for f in os.listdir(P.stage):
            q = P.st(f)
            if os.path.isfile(q):
                os.remove(q)
        with open(os.path.join(P.data, 'world.json'), encoding='utf-8') as f:
            world = json.load(f)
        rd = lambda n: open(os.path.join(P.data, n), 'rb').read()
        V = geo.Village(world, rd('heightmap.bin'), rd('surface.bin'), rd('outer.bin'))
        W = water.Water(V, rd('water.bin'))
        for d in (MODELS, MATS, TEX, UI, AUDIO, CHARS, ANIMS, MAPS):
            lib().make_directory(d)
        check_axis(P)
        models, files, mats = stage_models(P, world)
        mats.update(step('人物の準備', stage_chars, P) or {})
        with open(os.path.join(P.data, 'activities.json'), encoding='utf-8') as f:
            stunts = json.load(f).get('stunts') or []
        land, place = stage_land(P, V, W, stunts)
        T = step('画像の取り込み', M.make_textures, P, S) or {}
        S.save()
        mpc = step('水と天気の数値の入れ物', M.make_mpc, S)
        make_materials(S, M.Pics(T), mpc, W.info(), mats)
        step('形の取り込み', import_meshes, P, S, land + files)
        S.save()
        step('効果音づくり', make_audio, P, S)
        S.save()
        step('人物の取り込み', import_chars, P, S)
        S.save()
        step('村の配置', build_level, P, V, models, place)
        finished = True
    except Exception as e:
        R.fail('村づくりを続けられません', e)
    S.save()
    for p in (rep, plain):
        R.write(p, finished)
    unreal.log('[婆走] 村づくり%s。報告: %s' % ('完了' if finished and not R.bad else 'に失敗がありました', rep))
    return finished and not R.bad


if __name__ == '__main__':
    main()
