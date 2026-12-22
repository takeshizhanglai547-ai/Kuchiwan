"""樹木ビルボードを焼く: 正射影・アルベド(発光)で Cycles CPU。 → bill.png / bill.json"""
import sys; from kit import *; import nature
from PIL import Image
nature.BL.clear(); S = 2048; L = [('sugi', 0, 0, .25, .5), ('take', .25, 0, .25, .5), ('matsu', .5, 0, .25, .25), ('broadleaf_a', .75, 0, .25, .25), ('broadleaf_b', .5, .25, .25, .25), ('sakura', .75, .25, .25, .25), ('persimmon', 0, .5, .25, .25), ('bush', .25, .5, .25, .125), ('hedge', .25, .625, .25, .125)]
if __name__ == '__main__':
    A = np.zeros((S, S, 4), 'f4'); J = {}
    for id, x, y, w, h in L:
        reset(); sc = bpy.context.scene; m = Model(id, ()); m.lod1(); nature.BUILDERS[id][0](m); m.lod = None; m.cols.clear(); emit(m, sc.collection); P = np.array([q for p in m.parts for f in p.faces for q in f[0]]); lo, hi = P.min(0), P.max(0); W = 2 * max(abs(lo[0]), abs(hi[0])) * 1.02; y0 = max(lo[1], -.05); H = hi[1] - y0
        for mt in bpy.data.materials:
            nt = mt.node_tree; b = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None); o = next(n for n in nt.nodes if n.type == 'OUTPUT_MATERIAL')
            if not b: continue
            e = nt.nodes.new('ShaderNodeEmission'); src = b.inputs['Base Color']
            if src.links: nt.links.new(src.links[0].from_socket, e.inputs['Color'])
            else: e.inputs['Color'].default_value = src.default_value
            al = b.inputs['Alpha']; tr = nt.nodes.new('ShaderNodeBsdfTransparent'); mx = nt.nodes.new('ShaderNodeMixShader')
            if al.links: nt.links.new(al.links[0].from_socket, mx.inputs[0])
            else: mx.inputs[0].default_value = 1
            nt.links.new(tr.outputs[0], mx.inputs[1]); nt.links.new(e.outputs[0], mx.inputs[2]); nt.links.new(mx.outputs[0], o.inputs['Surface'])
        cam = bpy.data.cameras.new('c'); cam.type = 'ORTHO'; pw, ph = int(w * S), int(h * S); cam.ortho_scale = max(W, H * pw / ph) if False else max(W, H); co = bpy.data.objects.new('c', cam); sc.collection.objects.link(co); co.location = (0, -40, y0 + H / 2); co.rotation_euler = (math.pi / 2, 0, 0); sc.camera = co; sc.render.engine = 'CYCLES'; sc.cycles.device = 'CPU'; sc.cycles.samples = 16; sc.cycles.use_denoising = False; sc.cycles.transparent_max_bounces = 48; sc.cycles.max_bounces = 0; sc.render.film_transparent = True; sc.view_settings.view_transform = 'Standard'
        k = max(pw, ph); sc.render.resolution_x = max(8, int(k * W / max(W, H))); sc.render.resolution_y = max(8, int(k * H / max(W, H))); sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'; f = OUT + '/_b.png'; sc.render.filepath = f; bpy.ops.render.render(write_still=True)
        im = np.asarray(Image.open(f).convert('RGBA').resize((pw - 8, ph - 8), Image.LANCZOS)).astype('f4'); x0, yy = int(x * S) + 4, int(y * S) + 4; A[yy:yy + ph - 8, x0:x0 + pw - 8] = im; J[id] = dict(rect=[(x0) / S, yy / S, (pw - 8) / S, (ph - 8) / S], w=round(W, 3), h=round(H, 3), y0=round(y0, 3)); print(id, W, H, flush=True)
    al = A[..., 3:] / 255; rgb = A[..., :3]; out = rgb.copy(); fl = al < .5; w = (al >= .5).astype('f4'); acc = rgb * w
    def bx(z, r):
        for ax in (0, 1): q = np.concatenate([np.repeat(z.take([0], ax), r + 1, ax), z, np.repeat(z.take([-1], ax), r, ax)], ax).cumsum(ax, dtype='f8'); n = z.shape[ax]; z = (q.take(range(2 * r + 1, 2 * r + 1 + n), ax) - q.take(range(n), ax)) / (2 * r + 1)
        return z
    for r in (2, 6, 20): Wt, Ac = bx(w, r), bx(acc, r); f = fl & (Wt > 1e-3); out = np.where(f, Ac / np.maximum(Wt, 1e-3), out); fl = fl & ~f
    al = np.clip((al - .35) * 1.6 + .4, 0, 1) * (al > .02); Image.fromarray(np.concatenate([np.clip(out, 0, 255), al * 255], -1).astype('u1')).resize((1024, 1024), Image.LANCZOS).save(OUT + '/bill.png'); json.dump(J, open(OUT + '/bill.json', 'w'))
