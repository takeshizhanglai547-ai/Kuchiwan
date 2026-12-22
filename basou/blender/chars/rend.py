"""確認用レンダラ（Cycles CPU）。parts=[dict(v,f,color|tex,uv,...)]（Y上・+Z前, m）"""
import math, bpy, numpy as np

def y2z(v): v = np.asarray(v, float); return np.stack([v[..., 0], -v[..., 2], v[..., 1]], -1)

def reset(w=640, h=800, spp=24, sun=3.2, sky=.9, threads=2):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.device = 'CPU'; s.cycles.samples = spp
    s.cycles.use_denoising = True; s.cycles.max_bounces = 4
    s.render.threads_mode = 'FIXED'; s.render.threads = threads
    s.render.resolution_x = w; s.render.resolution_y = h; s.view_settings.view_transform = 'AgX'
    wd = bpy.data.worlds.new('w'); s.world = wd; wd.use_nodes = True
    wd.node_tree.nodes['Background'].inputs[0].default_value = (.62, .72, .85, 1); wd.node_tree.nodes['Background'].inputs[1].default_value = sky
    l = bpy.data.lights.new('sun', 'SUN'); l.energy = sun; l.angle = .03; o = bpy.data.objects.new('sun', l); s.collection.objects.link(o)
    o.rotation_euler = (math.radians(48), 0, math.radians(-38))
    return s

def mat(name, color=(.6, .5, .45), tex=None, nrm=None, rough=.6, orm=None, alpha=False):
    m = bpy.data.materials.new(name); m.use_nodes = True; n = m.node_tree; b = n.nodes['Principled BSDF']
    b.inputs['Roughness'].default_value = rough; b.inputs['Base Color'].default_value = (*color, 1)
    def im(path, cs):
        t = n.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path); t.image.colorspace_settings.name = cs; return t
    if tex:
        t = im(tex, 'sRGB'); n.links.new(t.outputs[0], b.inputs['Base Color'])
        if alpha: n.links.new(t.outputs[1], b.inputs['Alpha'])
    if nrm:
        t = im(nrm, 'Non-Color'); k = n.nodes.new('ShaderNodeNormalMap'); n.links.new(t.outputs[0], k.inputs['Color']); n.links.new(k.outputs[0], b.inputs['Normal'])
    if orm:
        t = im(orm, 'Non-Color'); k = n.nodes.new('ShaderNodeSeparateColor'); n.links.new(t.outputs[0], k.inputs[0]); n.links.new(k.outputs[1], b.inputs['Roughness']); n.links.new(k.outputs[2], b.inputs['Metallic'])
    return m

def add(name, v, f, m, uv=None, smooth=True):
    me = bpy.data.meshes.new(name); fl = [list(dict.fromkeys(q)) for q in np.asarray(f).tolist()]
    me.from_pydata(y2z(v).tolist(), [], fl); me.materials.append(m)
    if uv is not None:
        l = me.uv_layers.new(name='uv'); u = np.concatenate([uv[i][:len(q)] for i, q in enumerate(fl)]) if len(uv) == len(fl) and np.asarray(uv).ndim == 3 else np.asarray(uv)[np.concatenate(fl)]
        l.data.foreach_set('uv', np.asarray(u, 'f').ravel())
    if smooth: me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
    o = bpy.data.objects.new(name, me); bpy.context.scene.collection.objects.link(o); return o

def cam(pos, look, fov=30):
    from mathutils import Vector
    p, l = Vector(y2z(pos)), Vector(y2z(look)); s = bpy.context.scene
    if s.camera is None:
        c = bpy.data.cameras.new('c'); o = bpy.data.objects.new('c', c); s.collection.objects.link(o); s.camera = o
    s.camera.data.angle = math.radians(fov); s.camera.location = p; s.camera.rotation_euler = (l - p).to_track_quat('-Z', 'Y').to_euler()

def shot(path): bpy.context.scene.render.filepath = path; bpy.ops.render.render(write_still=True)
