# Makes the pictures in site/img. Usage: python render.py SCENE OUT.png WIDTH HEIGHT SAMPLES
# Scenes: back and front (the hero; taller than wide gives the phone version), depth (how far away each part of the hero is, for the live fog), wide, wall, clinic, study, gym. 'parts' makes the scroll frames: OUT is then a folder, with FIRST LAST after SAMPLES
# The light comes from real skies in site/sky (CC0, from the @pmndrs/assets package). grade.py does the colour afterwards
import bpy, sys, math, random, os
from mathutils import noise, Vector
what, out, W, H, N = sys.argv[1], sys.argv[2], int(sys.argv[3]), int(sys.argv[4]), int(sys.argv[5])
bpy.ops.wm.read_factory_settings(use_empty=True); sc = bpy.context.scene
sc.render.engine = 'CYCLES'; cy = sc.cycles; cy.samples = N; cy.use_denoising = True; cy.device = 'CPU'; cy.max_bounces = 8; cy.sample_clamp_indirect = 4
sc.render.resolution_x, sc.render.resolution_y = W, H; sc.render.resolution_percentage = 100
sc.view_settings.view_transform = 'AgX'
try: sc.view_settings.look = 'AgX - Medium High Contrast'
except Exception as e: print(e)
def link(o): sc.collection.objects.link(o); return o
def mat(name, col, rough=.5, metal=0, bump=0, scale=8, var=0, pits=0, coat=0):
    m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; n = t.nodes; b = n.get('Principled BSDF') or next(x for x in n if x.type == 'BSDF_PRINCIPLED')
    b.inputs['Base Color'].default_value = (*col, 1); b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = metal; b.inputs['Coat Weight'].default_value = coat
    if bump or var or pits:
        c = n.new('ShaderNodeTexCoord'); ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = scale; ns.inputs['Detail'].default_value = 12; ns.inputs['Roughness'].default_value = .62; t.links.new(c.outputs['Object'], ns.inputs['Vector'])
        big = n.new('ShaderNodeTexNoise'); big.inputs['Scale'].default_value = scale * .18; big.inputs['Detail'].default_value = 6; t.links.new(c.outputs['Object'], big.inputs['Vector'])
        r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .3; r.color_ramp.elements[1].position = .72
        r.color_ramp.elements[0].color = (*[x * (1 - var) for x in col], 1); r.color_ramp.elements[1].color = (*[min(1, x * (1 + var * .6)) for x in col], 1)
        mx = n.new('ShaderNodeMath'); mx.operation = 'ADD'; hx = n.new('ShaderNodeMath'); hx.operation = 'MULTIPLY'; hx.inputs[1].default_value = .5
        t.links.new(ns.outputs[0], mx.inputs[0]); t.links.new(big.outputs[0], mx.inputs[1]); t.links.new(mx.outputs[0], hx.inputs[0]); t.links.new(hx.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs['Base Color'])
        h = ns.outputs[0]
        if pits:
            v = n.new('ShaderNodeTexVoronoi'); v.inputs['Scale'].default_value = pits; t.links.new(c.outputs['Object'], v.inputs['Vector'])
            mr = n.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .05; mr.inputs['From Max'].default_value = .17; t.links.new(v.outputs['Distance'], mr.inputs[0])
            # only some cells have a hole
            wn = n.new('ShaderNodeSeparateColor'); t.links.new(v.outputs['Color'], wn.inputs[0]); gt = n.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = .22; t.links.new(wn.outputs[0], gt.inputs[0])
            mm = n.new('ShaderNodeMath'); mm.operation = 'MAXIMUM'; t.links.new(mr.outputs[0], mm.inputs[0]); t.links.new(gt.outputs[0], mm.inputs[1])
            ad = n.new('ShaderNodeMath'); ad.operation = 'MULTIPLY_ADD'; ad.inputs[1].default_value = .8; t.links.new(mm.outputs[0], ad.inputs[0]); t.links.new(ns.outputs[0], ad.inputs[2]); h = ad.outputs[0]
        bp = n.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = bump; bp.inputs['Distance'].default_value = .03; t.links.new(h, bp.inputs['Height']); t.links.new(bp.outputs[0], b.inputs['Normal'])
    return m
def part(m, kind): return next(x for x in m.node_tree.nodes if x.type == kind)
def noise_at(m, scale, stretch=(1, 1, 1), detail=6, kind=None):
    n = m.node_tree.nodes; l = m.node_tree.links; c = n.new('ShaderNodeTexCoord'); p = n.new('ShaderNodeMapping'); p.inputs['Scale'].default_value = stretch; t = n.new('ShaderNodeTexNoise'); t.inputs['Scale'].default_value = scale; t.inputs['Detail'].default_value = detail
    if kind: t.noise_type = kind
    l.new(c.outputs['Object'], p.inputs[0]); l.new(p.outputs[0], t.inputs['Vector']); return t.outputs[0]
def span(m, x, a, b, lo, hi):
    q = m.node_tree.nodes.new('ShaderNodeMapRange'); m.node_tree.links.new(x, q.inputs[0])
    for k, v in zip(('From Min', 'From Max', 'To Min', 'To Max'), (a, b, lo, hi)): q.inputs[k].default_value = v
    return q.outputs[0]
def calc(m, op, a, b):
    q = m.node_tree.nodes.new('ShaderNodeMath'); q.operation = op
    for i, v in enumerate((a, b)):
        if isinstance(v, (int, float)): q.inputs[i].default_value = v
        else: m.node_tree.links.new(v, q.inputs[i])
    return q.outputs[0]
def worn(m, lo, hi, scale=3.5, turned=0):
    # roughness map: handling marks, fine dust and, on turned metal, the rings left by the lathe
    a = calc(m, 'ADD', calc(m, 'MULTIPLY', noise_at(m, scale, detail=9), .7), calc(m, 'MULTIPLY', noise_at(m, scale * 14, (1, 1, 1)), .3))
    if turned: a = calc(m, 'ADD', calc(m, 'MULTIPLY', a, .6), calc(m, 'MULTIPLY', noise_at(m, turned, (.02, .02, 1), 3), .4))
    m.node_tree.links.new(span(m, a, .36, .66, lo, hi), part(m, 'BSDF_PRINCIPLED').inputs['Roughness']); return m
def coat(m, k, rough=.1):
    # clearcoat: a thin, smooth lacquer over the matte paint
    b = part(m, 'BSDF_PRINCIPLED'); b.inputs['Coat Weight'].default_value = k; m.node_tree.links.new(span(m, noise_at(m, 5, detail=8), .4, .7, rough * .6, rough * 2.2), b.inputs['Coat Roughness']); return m
def crevice(m, dist):
    # ambient occlusion: dirt and shade settle where the surface folds in
    l = m.node_tree.links; s = part(m, 'BSDF_PRINCIPLED').inputs['Base Color']; o = m.node_tree.nodes.new('ShaderNodeAmbientOcclusion'); o.samples = 8; o.inputs['Distance'].default_value = dist
    if s.links: l.new(s.links[0].from_socket, o.inputs['Color'])
    else: o.inputs['Color'].default_value = s.default_value
    l.new(o.outputs['Color'], s); return m
def displace(m, h, scale, mid=.5):
    d = m.node_tree.nodes.new('ShaderNodeDisplacement'); d.inputs['Midlevel'].default_value = mid; d.inputs['Scale'].default_value = scale; m.node_tree.links.new(h, d.inputs['Height']); m.node_tree.links.new(d.outputs[0], part(m, 'OUTPUT_MATERIAL').inputs['Displacement']); m.displacement_method = 'BOTH'; return m
def dice(o, px=1.0):
    # cut the mesh into pieces about a pixel wide, so the displacement map moves real geometry
    if what == 'depth': return o
    s = o.modifiers.new('dice', 'SUBSURF'); s.subdivision_type = 'SIMPLE'; s.use_adaptive_subdivision = True; s.adaptive_pixel_size = px * max(1, max(W, H) / 1200); return o
def wet_edge(m, z0, z1):
    # darker and shinier close to the water
    l = m.node_tree.links; b = part(m, 'BSDF_PRINCIPLED'); g = m.node_tree.nodes.new('ShaderNodeNewGeometry'); s = m.node_tree.nodes.new('ShaderNodeSeparateXYZ'); l.new(g.outputs['Position'], s.inputs[0])
    dry = span(m, calc(m, 'ADD', s.outputs[2], calc(m, 'MULTIPLY', noise_at(m, 2.2), .22)), z0 + .11, z1 + .11, 0, 1); x = m.node_tree.nodes.new('ShaderNodeVectorMath'); x.operation = 'SCALE'; l.new(b.inputs['Base Color'].links[0].from_socket, x.inputs[0]); l.new(span(m, dry, 0, 1, .3, 1), x.inputs['Scale']); l.new(x.outputs[0], b.inputs['Base Color'])
    old = b.inputs['Roughness'].links[0].from_socket; l.new(calc(m, 'MULTIPLY', old, span(m, dry, 0, 1, .2, 1)), b.inputs['Roughness']); return m
def sky(name, k, turn=0, sat=.35, top=None):
    # HDRI: a photographed sky lights the scene and shows up in every reflection
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; n = t.nodes; b = next(x for x in n if x.type == 'BACKGROUND'); c = n.new('ShaderNodeTexCoord'); p = n.new('ShaderNodeMapping'); p.inputs['Rotation'].default_value[2] = math.radians(turn)
    e = n.new('ShaderNodeTexEnvironment'); e.interpolation = 'Cubic'; e.image = bpy.data.images.load(os.path.join(os.path.dirname(os.path.abspath(__file__)), 'sky', name + '.exr')); h = n.new('ShaderNodeHueSaturation'); h.inputs['Saturation'].default_value = sat
    t.links.new(c.outputs['Generated'], p.inputs[0]); t.links.new(p.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], h.inputs['Color'])
    lo = n.new('ShaderNodeVectorMath'); lo.operation = 'MINIMUM'; lo.inputs[1].default_value = (top or 60,) * 3; t.links.new(h.outputs[0], lo.inputs[0]); t.links.new(lo.outputs[0], b.inputs[0]); b.inputs[1].default_value = k; return w
def fog(size, loc, density, scale, low, high, col=(1, 1, 1), g=.5):
    # volumetric fog: real scattering in a box of air, thick near the ground, with drifting holes in it
    m = bpy.data.materials.new('fog'); m.use_nodes = True; t = m.node_tree; v = t.nodes.new('ShaderNodeVolumePrincipled'); v.inputs['Color'].default_value = (*col, 1); v.inputs['Anisotropy'].default_value = g
    ge = t.nodes.new('ShaderNodeNewGeometry'); s = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(ge.outputs['Position'], s.inputs[0]); q = t.nodes.new('ShaderNodeTexNoise'); q.inputs['Scale'].default_value = scale; q.inputs['Detail'].default_value = 4; p = t.nodes.new('ShaderNodeMapping'); p.inputs['Scale'].default_value = (.5, .8, 2.4); t.links.new(ge.outputs['Position'], p.inputs[0]); t.links.new(p.outputs[0], q.inputs['Vector'])
    d = calc(m, 'MULTIPLY', calc(m, 'MULTIPLY', span(m, q.outputs[0], .38, .66, .12, 1), span(m, s.outputs[2], low, high, 1, 0)), density); t.links.new(d, v.inputs['Density']); o = part(m, 'OUTPUT_MATERIAL')
    for x in list(o.inputs['Surface'].links): t.links.remove(x)
    t.links.new(v.outputs[0], o.inputs['Volume']); b = box(size, loc, m, 0, .001); b.modifiers.clear(); return b
def beads(e, n, s, seed=2):
    # rain standing on the bell
    random.seed(seed); w = mat('drop', (1, 1, 1), .02); t = w.node_tree; mx, cl, gl, fr = (t.nodes.new('ShaderNode' + k) for k in ('MixShader', 'BsdfTransparent', 'BsdfGlossy', 'Fresnel')); gl.inputs['Roughness'].default_value = .04; fr.inputs['IOR'].default_value = 1.5
    # clear beads: see the paint through them, with a sharp glint and a bright rim
    t.links.new(calc(w, 'ADD', fr.outputs[0], .1), mx.inputs[0]); t.links.new(cl.outputs[0], mx.inputs[1]); t.links.new(gl.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], part(w, 'OUTPUT_MATERIAL').inputs[0]); v, f = [], []; d = e.children[1].data; P = [p for p in d.polygons if p.area > 1e-5 and p.normal.z > -.1]
    for p in random.choices(P, [p.area for p in P], k=n):
        R = s * random.uniform(.35, 1) ** 2.2; N = p.normal; N = N if N.dot(Vector((p.center.x, p.center.y, p.center.z - .3))) > 0 else -N; A = N.orthogonal().normalized(); B = N.cross(A); at = p.center + A * random.uniform(-.02, .02) + B * random.uniform(-.02, .02); k = len(v)
        for i in range(5):
            a = math.pi / 2 * i / 5
            for j in range(12): u = math.tau * j / 12; v.append(at + (A * math.cos(u) + B * math.sin(u)) * R * math.cos(a) + N * R * .62 * math.sin(a))
        v.append(at + N * R * .62)
        for i in range(4):
            for j in range(12): f.append((k + i * 12 + j, k + i * 12 + (j + 1) % 12, k + i * 12 + 12 + (j + 1) % 12, k + i * 12 + 12 + j))
        for j in range(12): f.append((k + 48 + j, k + 48 + (j + 1) % 12, k + 60))
    me = bpy.data.meshes.new('d'); me.from_pydata([tuple(x) for x in v], [], f); me.polygons.foreach_set('use_smooth', [True] * len(f)); me.materials.append(w); o = link(bpy.data.objects.new('d', me)); o.parent = e; return o
BRASS = lambda: worn(mat('brass', (.74, .54, .31), .3, 1), .16, .42, 4, 26); BLACK = lambda: coat(worn(mat('black', (.006, .006, .006), .42), .32, .6), .5, .12); MATTE = lambda: coat(worn(mat('matte', (.0085, .0085, .009), .5, 0, .06, 90), .4, .66), .32, .16); STEEL = lambda: worn(mat('steel', (.62, .6, .57), .2, 1), .15, .21, 5, 30)
CONC = lambda: mat('conc', (.05, .05, .051), .82, 0, .32, 9, .2, 13); 
def ROCK():
    m = mat('rock', (.05, .049, .048), .8, 0, .5, 26, .6); h = calc(m, 'ADD', calc(m, 'MULTIPLY', noise_at(m, 3.2, (1, 1, 1.8), 12), .72), calc(m, 'MULTIPLY', noise_at(m, 17, detail=9), .28))
    return displace(wet_edge(crevice(worn(m, .55, .95, 6), .3), .02, .26), h, .16)
WALL = lambda c=(.075, .074, .073): mat('wall', c, .95, 0, .25, 5, .09)
def lathe(pts, m, loc=(0, 0, 0), seg=160):
    # round the corners of the outline, then spin it
    P = [Vector((x, y)) for x, y, *_ in pts]; R = [p[2] if len(p) > 2 else 0 for p in pts]; o = []
    for i, p in enumerate(P):
        if R[i] and 0 < i < len(P) - 1:
            a, b = P[i-1] - p, P[i+1] - p; k = min(R[i], a.length * .49, b.length * .49); a = p + a.normalized() * k; b = p + b.normalized() * k
            for j in range(9): u = j / 8; o.append((1-u)**2 * a + 2*u*(1-u) * p + u*u * b)
        else: o.append(p)
    v, f = [], []
    for s in range(seg):
        t = 2 * math.pi * s / seg; v += [(q.x * math.cos(t), q.x * math.sin(t), q.y) for q in o]
    n = len(o)
    for s in range(seg):
        for i in range(n - 1): a, b = s * n + i, ((s + 1) % seg) * n + i; f.append((a, b, b + 1, a + 1))
    me = bpy.data.meshes.new('l'); me.from_pydata(v, [], f); me.validate(); me.polygons.foreach_set('use_smooth', [True] * len(me.polygons)); me.materials.append(m); ob = link(bpy.data.objects.new('l', me)); ob.location = loc
    w = ob.modifiers.new('w', 'WELD'); w.merge_threshold = 1e-5; return ob
def bell(loc=(0, 0, 0), s=1, body=None, base=None):
    knob = body or BRASS(); body = body or MATTE(); base = base or BLACK(); dome = []
    for i in range(33):
        a = math.pi / 2 * i / 32; dome.append((.80 * math.cos(a) ** .82 if i < 32 else 0.001, .30 + .66 * math.sin(a)))
    parts = [lathe([(0, 0), (1.02, 0, .03), (1.02, .11, .04), (.93, .16, .05), (.5, .19), (0, .19)], base),
             lathe([(.86, .20), (.90, .205), (.915, .222), (.90, .24), (.85, .262), (.815, .285)] + dome, body),
             lathe([(0, .94), (.2, .945, .02), (.17, .985, .02), (.075, 1.0, .02), (.075, 1.09)], knob),
             lathe([(.0, 1.08), (.215, 1.085, .02), (.24, 1.12, .03), (.225, 1.165, .035), (.12, 1.19), (0.001, 1.198)], knob)]
    e = link(bpy.data.objects.new('bell', None))
    for p in parts: p.parent = e
    e.location = loc; e.scale = (s,) * 3; return e
def box(size, loc, m, rot=0, bev=.02):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot)); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True); b = o.modifiers.new('b', 'BEVEL'); b.width = bev; b.segments = 4; o.data.materials.append(m); return o
def rock(size, loc, m, rot=0, seed=3):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=(0, 0, rot)); o = bpy.context.object; o.scale = size; bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.subdivide(number_cuts=100); bpy.ops.mesh.subdivide(number_cuts=1); bpy.ops.object.mode_set(mode='OBJECT')
    o.data.materials.append(m); hz = size[2] / 2
    for v in o.data.vertices:
        p = v.co.copy(); q = p * .95 + Vector((seed, seed * 2, 0)); q.z *= 1.25
        d, _ = noise.voronoi(q); facet = d[1] - d[0]; rid = noise.ridged_multi_fractal(p * 1.6 + Vector((seed, 0, 5)), 1.0, 2.1, 6, 1.0, 2.0)
        side = Vector((p.x, p.y, 0)); side = side.normalized() if side.length > .01 else side; top = max(0, min(1, (hz - p.z) / .18))
        v.co += side * (min(facet, .5) * .34 + rid * .11 + noise.fractal(p * 6, 1, 2, 5) * .035 - .24) * (.35 + .65 * top) * (1 if abs(p.z) < hz + 1 else 0)
        if p.z > hz - .001: v.co.z += noise.fractal(p * 4, 1, 2, 4) * .015 - .01
    o.data.polygons.foreach_set('use_smooth', [False] * len(o.data.polygons)); return o
def tube(pts, r, m, cyc=False):
    c = bpy.data.curves.new('c', 'CURVE'); c.dimensions = '3D'; c.bevel_depth = r; c.bevel_resolution = 8; c.resolution_u = 24; s = c.splines.new('NURBS'); s.points.add(len(pts) - 1); s.order_u = 4; s.use_endpoint_u = True; s.use_cyclic_u = cyc
    for p, q in zip(s.points, pts): p.co = (*q, 1)
    c.materials.append(m); c.use_fill_caps = True; return link(bpy.data.objects.new('t', c))
def aim(o, at): o.rotation_euler = (Vector(at) - o.location).to_track_quat('-Z', 'Y').to_euler()
def cam(loc, at, lens=70, f=0, shift=0):
    c = bpy.data.cameras.new('c'); o = link(bpy.data.objects.new('c', c)); o.location = loc; aim(o, at); c.lens = lens; c.shift_y = shift; sc.camera = o
    if f: c.dof.use_dof = True; c.dof.aperture_fstop = f; c.dof.focus_distance = (Vector(at) - o.location).length
def area(loc, at, size, power, col=(1, 1, 1), sy=None):
    l = bpy.data.lights.new('a', 'AREA'); l.size = size; l.energy = power; l.color = col
    if sy: l.shape = 'RECTANGLE'; l.size_y = sy
    o = link(bpy.data.objects.new('a', l)); o.location = loc; aim(o, at); o.visible_camera = False; return o
def sun(d, power, ang=1.2, col=(1, .9, .76)):
    l = bpy.data.lights.new('s', 'SUN'); l.energy = power; l.angle = math.radians(ang); l.color = col; o = link(bpy.data.objects.new('s', l)); o.rotation_euler = Vector(d).to_track_quat('-Z', 'Y').to_euler()
def world(col, k):
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; b = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); b.inputs[1].default_value = k; t = w.node_tree; n = t.nodes
    # a room, not an even glow: dark floor, brighter ceiling, so metal has something to reflect
    c = n.new('ShaderNodeTexCoord'); x = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); t.links.new(c.outputs['Generated'], x.inputs[0]); m = n.new('ShaderNodeMapRange'); m.inputs['From Min'].default_value = -1; t.links.new(x.outputs[2], m.inputs[0]); t.links.new(m.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], b.inputs[0])
    e = r.color_ramp.elements; e[0].position = .42; e[0].color = (*[q * .12 for q in col], 1); e[1].position = .9; e[1].color = (*[q * 1.35 for q in col], 1); z = e.new(.55); z.color = (*[q * .3 for q in col], 1); z = e.new(.68); z.color = (*[q * .95 for q in col], 1)
def gobo(loc, size, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot); o = bpy.context.object; o.scale = size; o.data.materials.append(mat('g', (.1, .09, .08), 1)); o.visible_camera = False; o.visible_glossy = False
GREY = (.86, .9, 1); WARM = (1, .9, .78)
if what in ('back', 'front', 'depth'):
    # A lake at dusk. 'back' is the scenery, 'front' the bell and its rocks cut out, so the page can put its name between them.
    FOG = (.20, .205, .215); tall = H > W; front = what == 'front'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; n = t.nodes; b = next(x for x in n if x.type == 'BACKGROUND')
    c = n.new('ShaderNodeTexCoord'); x = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); t.links.new(c.outputs['Generated'], x.inputs[0])
    # brightest straight ahead at the waterline, falling to near black overhead
    cl = n.new('ShaderNodeTexNoise'); cl.inputs['Scale'].default_value = 2.2; cl.inputs['Detail'].default_value = 7; mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 5); t.links.new(c.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], cl.inputs['Vector'])
    ma = n.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = .14; t.links.new(cl.outputs[0], ma.inputs[0]); t.links.new(x.outputs[2], ma.inputs[2]); t.links.new(ma.outputs[0], r.inputs[0])
    e = r.color_ramp.elements; e[0].position = .05; e[0].color = (.40, .385, .37, 1); e[1].position = .75; e[1].color = (.004, .004, .005, 1); z = e.new(.16); z.color = (.15, .15, .155, 1); z = e.new(.3); z.color = (.026, .027, .03, 1)
    sx = n.new('ShaderNodeMapRange'); sx.inputs['From Min'].default_value = -.2; sx.inputs['From Max'].default_value = 1; sx.inputs['To Min'].default_value = .12; sx.inputs['To Max'].default_value = 1; t.links.new(x.outputs[1], sx.inputs[0]); t.links.new(r.outputs[0], b.inputs[0]); t.links.new(sx.outputs[0], b.inputs[1])
    seen = w; w = sky('dawn', .075, 205, .4); t = w.node_tree; n = t.nodes; b2 = next(x for x in n if x.type == 'BACKGROUND'); out2 = next(x for x in n if x.type == 'OUTPUT_WORLD'); lp = n.new('ShaderNodeLightPath'); mx = n.new('ShaderNodeMixShader')
    # the camera and the lake look at the drawn dusk, sharp at any size; everything else is lit by, and reflects, the photograph
    gr = bpy.data.node_groups.new('dusk', 'ShaderNodeTree'); gr.interface.new_socket('Background', in_out='OUTPUT', socket_type='NodeSocketShader'); twin = {}
    for x in seen.node_tree.nodes:
        if x.type == 'OUTPUT_WORLD': continue
        q = gr.nodes.new(x.bl_idname); twin[x.name] = q
        if x.type == 'MATH': q.operation = x.operation
        for i, s in enumerate(x.inputs):
            if hasattr(s, 'default_value') and i < len(q.inputs):
                try: q.inputs[i].default_value = s.default_value
                except Exception: pass
        if x.type == 'VALTORGB':
            while len(q.color_ramp.elements) < len(x.color_ramp.elements): q.color_ramp.elements.new(.5)
            for a, z in zip(q.color_ramp.elements, x.color_ramp.elements): a.position = z.position; a.color = z.color
    for l in seen.node_tree.links:
        if l.to_node.type == 'OUTPUT_WORLD': continue
        i = list(l.from_node.outputs).index(l.from_socket); j = list(l.to_node.inputs).index(l.to_socket); gr.links.new(twin[l.from_node.name].outputs[i], twin[l.to_node.name].inputs[j])
    go = gr.nodes.new('NodeGroupOutput'); gr.links.new(next(q for q in twin.values() if q.type == 'BACKGROUND').outputs[0], go.inputs[0]); gn = n.new('ShaderNodeGroup'); gn.node_tree = gr
    own = n.new('ShaderNodeMath'); own.operation = 'MAXIMUM'; t.links.new(lp.outputs['Is Camera Ray'], own.inputs[0])
    if not front: t.links.new(lp.outputs['Is Glossy Ray'], own.inputs[1])
    t.links.new(own.outputs[0], mx.inputs[0]); t.links.new(b2.outputs[0], mx.inputs[1]); t.links.new(gn.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], out2.inputs[0])
    def fogged(name, col, k, bump=.6):
        m = mat(name, col, .95, 0, bump, 1.5, .4); t = m.node_tree; n = t.nodes; o = n['Material Output'] if 'Material Output' in n else next(x for x in n if x.type == 'OUTPUT_MATERIAL'); p = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
        em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = (*FOG, 1); mx = n.new('ShaderNodeMixShader'); cd = n.new('ShaderNodeCameraData'); g = n.new('ShaderNodeNewGeometry'); sp = n.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Position'], sp.inputs[0])
        sy = n.new('ShaderNodeMapRange'); sy.inputs['From Min'].default_value = 8; sy.inputs['From Max'].default_value = k; sy.inputs['To Max'].default_value = .5; t.links.new(sp.outputs[1], sy.inputs[0])
        sz = n.new('ShaderNodeMapRange'); sz.inputs['From Min'].default_value = 0; sz.inputs['From Max'].default_value = 9; sz.inputs['To Min'].default_value = 1; sz.inputs['To Max'].default_value = .28; t.links.new(sp.outputs[2], sz.inputs[0])
        q = n.new('ShaderNodeMath'); q.operation = 'MULTIPLY'; t.links.new(sy.outputs[0], q.inputs[0]); t.links.new(sz.outputs[0], q.inputs[1]); t.links.new(q.outputs[0], mx.inputs[0]); t.links.new(p.outputs[0], mx.inputs[1]); t.links.new(em.outputs[0], mx.inputs[2]); t.links.new(mx.outputs[0], o.inputs[0]); return m
    if not front:
        nx, ny = 420, 190; v, f = [], []
        for j in range(ny):
            y = 24 + (j / (ny - 1)) ** 1.5 * 110
            for i in range(nx):
                X = (i / (nx - 1) - .5) * (60 + y * 1.5); p = Vector((X * .05 + 7.3, y * .05, 1.7)); rg = noise.ridged_multi_fractal(p, .9, 2.15, 9, 1.0, 2.0); fn = noise.fractal(p * 7, 1, 2, 5)
                side = min(1, (abs(X + 2) / (9 + y * .17)) ** 1.35); up = min(1, (y - 24) / 34); h = (rg * 4.0 + fn * .5) * (.12 + .88 * side) * (.12 + .88 * up) - .75 + side * up * 3.2
                v.append((X, y, h))
        for j in range(ny - 1):
            for i in range(nx - 1): a = j * nx + i; f.append((a, a + 1, a + nx + 1, a + nx))
        me = bpy.data.meshes.new('m'); me.from_pydata(v, [], f); hm = fogged('hill', (.05, .05, .052), 105, .35); displace(hm, calc(hm, 'ADD', calc(hm, 'MULTIPLY', noise_at(hm, .55, (1, 1, .6), 13), .75), calc(hm, 'MULTIPLY', noise_at(hm, 2.6, detail=8), .25)), 1.5, .56); me.materials.append(hm); me.polygons.foreach_set('use_smooth', [True] * len(f)); dice(link(bpy.data.objects.new('m', me)), 1.2)
        sun((-.8, .18, -.4), 3.4, 2, (.8, .88, 1))
        fog((150, 62, 3.2), (0, 47, 1.62), .02, .16, .1, 2.9, (.96, .97, 1), .35)
        random.seed(4); tv, tf = [], []
        for k in range(1500):
            q = random.choice(v[:nx * 70]); X, y, h = q
            if h < .02 or h > 3.4 or abs(X) < 5: continue
            X += random.uniform(-.5, .5); y += random.uniform(-.4, .4); s = random.uniform(.5, 1.25)
            for lv in range(5):
                b0 = len(tv); rr = s * .25 * (1 - lv * .17); zz = h - .1 + s * (.12 + lv * .19)
                for q in range(7): an = q * math.tau / 7 + lv; R = rr * random.uniform(.6, 1.15); tv.append((X + R * math.cos(an), y + R * math.sin(an), zz))
                tv.append((X, y, zz + s * .34))
                for q in range(7): tf.append((b0 + q, b0 + (q + 1) % 7, b0 + 7))
        me = bpy.data.meshes.new('t'); me.from_pydata(tv, [], tf); me.materials.append(fogged('tree', (.012, .013, .013), 85, 0)); link(bpy.data.objects.new('t', me))
    if not front:
        def glow(name, col, k): m = bpy.data.materials.new(name); m.use_nodes = True; t = m.node_tree; o = next(x for x in t.nodes if x.type == 'OUTPUT_MATERIAL'); em = t.nodes.new('ShaderNodeEmission'); em.inputs[0].default_value = (*col, 1); em.inputs[1].default_value = k; t.links.new(em.outputs[0], o.inputs[0]); return m
        def cards(L, m):
            v, f = [], []
            for X, Y, Z, a, b in L: q = len(v); v += [(X - a, Y, Z - b), (X + a, Y, Z - b), (X + a, Y, Z + b), (X - a, Y, Z + b)]; f.append((q, q + 1, q + 2, q + 3))
            me = bpy.data.meshes.new('c'); me.from_pydata(v, [], f); me.materials.append(m); return link(bpy.data.objects.new('c', me))
        random.seed(11)
        for k, n, a in [(.7, 5200, .07), (2.2, 1000, .1), (8, 100, .14)]:
            L = []
            while len(L) < n:
                X, Z = random.uniform(-190, 190), random.uniform(4, 260); band = math.exp(-((Z - 105 - X * .32) / 34) ** 2)
                if random.random() < .22 + .78 * band: L.append((X, 330, Z, a, a))
            cards(L, glow('st', (.9, .95, 1), k)).visible_glossy = False
        L = []
        for cx, cy, w0 in [(-9.6, 23.6, 3), (-12.7, 23.5, 1), (-5.2, 23.9, 1), (6.3, 23.8, 2), (9.6, 23.6, 1), (12.4, 23.5, 3)]:
            for i in range(w0): L.append((cx + i * .2, cy, .2 + (i % 2) * .02, .028, .042))
        cards(L, glow('win', (1, .42, .1), 26))
    wm = mat('water', (.004, .004, .005), .07, 0, .1, 2.2); wt = box((400, 300, .02), (0, 100, -.01), wm, 0, .0001)
    for x in wm.node_tree.nodes:
        if x.type == 'TEX_COORD':
            for l in list(x.outputs['Object'].links): to = l.to_socket; m2 = wm.node_tree.nodes.new('ShaderNodeMapping'); m2.inputs['Scale'].default_value = (.5, 1.7, 1); wm.node_tree.links.new(x.outputs['Object'], m2.inputs[0]); wm.node_tree.links.new(m2.outputs[0], to)
    R = ROCK(); hide = []
    def boulder(sz, lo, ro, se, flat=0):
        o = rock(sz, (lo[0], lo[1], lo[2]), R, ro, se); hx, hy, hz = [q / 2 for q in sz]; k = Vector((se * 1.7, se, 2))
        for v in o.data.vertices:
            p = v.co; d = max(0, (p.x / hx) ** 4 + (p.y / hy) ** 4) ** .25; up = max(0, min(1, (p.z + hz * .2) / hz)); n1 = noise.ridged_multi_fractal(p * 1.1 + k, .9, 2.1, 8, 1, 2)
            keep = 0 if not flat else max(0, min(1, (1.42 - math.hypot(p.x, p.y)) / .36)); drop = (max(0, d - .45) ** 1.7 * .95 + (n1 - .9) * .16 + noise.fractal(p * 5 + k, 1, 2, 6) * .035) * hz * 1.5
            p.z -= up * drop * (1 - keep)
            if keep: p.z = p.z * (1 - keep) + keep * (hz - .012 + noise.fractal(p * 9 + k, 1, 2, 4) * .006)
        hide.append(dice(o, .9)); return o
    boulder((4.3, 3.0, 1.3), (0, .1, -.1), .18, 5, 1)
    for a in [((2.1, 1.7, 1.0), (-3.3, .5, -.12), .6, 9), ((1.7, 1.3, .8), (3.25, -.2, -.14), 1.1, 12), ((.8, .7, .5), (-2.1, -1.8, -.1), .3, 15), ((1.0, .8, .55), (4.75, .9, -.1), .9, 17), ((.6, .5, .4), (1.9, -1.9, -.09), .2, 21), ((1.5, 1.1, .75), (-5.2, 1.6, -.12), .2, 23), ((.5, .4, .32), (2.65, -1.55, -.08), .8, 27)]: boulder(*a)
    e = bell((0, 0, .535), 1.0); hide += list(e.children)
    if front: sc.render.film_transparent = True; wt.is_holdout = True
    else:
        for o in hide: o.visible_camera = False
    area((-5, 2.6, 3.6), (0, 0, 1), 1.2, 900, (1, .97, .93), 5); area((5, 2.2, 3.2), (0, 0, 1), 1, 620, GREY, 5); area((-1.5, -3.5, 6.5), (0, 0, .9), 2.6, 300, (1, .97, .94)); area((-4, -7, 2), (0, 0, .4), 2, 120, (1, .96, .92), 3)
    for o in list(sc.objects):
        if o.type == 'LIGHT': o.visible_glossy = o.location.z > 0
    if front: pass
    else:
        for x in [o for o in sc.objects if o.type == 'LIGHT']: x.data.specular_factor = .15
    C = cam((0, -11, 1.35), (0, 0, 1.35), 50 if not tall else 62)
    if what == 'depth':
        # red: distance. green: the lake
        for o in list(sc.objects):
            if o.type == 'MESH' and o.material_slots and o.material_slots[0].material and o.material_slots[0].material.name.split('.')[0] in ('fog', 'st', 'win'): bpy.data.objects.remove(o)
        m = bpy.data.materials.new('far'); m.use_nodes = True; t = m.node_tree; cd = t.nodes.new('ShaderNodeCameraData'); g = t.nodes.new('ShaderNodeNewGeometry'); s = t.nodes.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Position'], s.inputs[0]); cc = t.nodes.new('ShaderNodeCombineColor'); e = t.nodes.new('ShaderNodeEmission')
        t.links.new(calc(m, 'SUBTRACT', 1, calc(m, 'POWER', 2.718, calc(m, 'MULTIPLY', cd.outputs['View Distance'], -1 / 45))), cc.inputs[0]); t.links.new(calc(m, 'LESS_THAN', s.outputs[2], .004), cc.inputs[1]); t.links.new(cc.outputs[0], e.inputs[0]); t.links.new(e.outputs[0], part(m, 'OUTPUT_MATERIAL').inputs[0]); bpy.context.view_layer.material_override = m
        w = bpy.data.worlds.new('far'); w.use_nodes = True; sc.world = w; b = next(x for x in w.node_tree.nodes if x.type == 'BACKGROUND'); b.inputs[0].default_value = (1, 0, 0, 1); b.inputs[1].default_value = 1; sc.view_settings.view_transform = 'Raw'; sc.view_settings.look = 'None'; sc.cycles.use_denoising = False
if what in ('wide', 'wall'):
    # After closing time in the rain: lit windows run away down a wet street
    def em(col, k, tex=0):
        m = bpy.data.materials.new('e'); m.use_nodes = True; t = m.node_tree; n = t.nodes; o = next(x for x in n if x.type == 'OUTPUT_MATERIAL'); e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = k
        if tex:
            c = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.35, .35, 2.2); ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.6; r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .36; r.color_ramp.elements[0].color = (.09, .03, .006, 1); r.color_ramp.elements[1].position = .7; r.color_ramp.elements[1].color = (1, .36, .07, 1)
            t.links.new(c.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], ns.inputs['Vector']); t.links.new(ns.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], e.inputs[0])
        t.links.new(e.outputs[0], o.inputs[0]); return m
    sky('night', .16, 0, .7).cycles_visibility.camera = False; wet = mat('wet', (.012, .012, .013), .16, 0, .5, 3.2); box((200, 200, .1), (0, 60, -.05), wet, 0, .001); fog((60, 90, 6.5), (0, 40, 3.3), .009, .2, .5, 6.4, (.9, .94, 1), .55)
    n = wet.node_tree.nodes; b = next(x for x in n if x.type == 'BSDF_PRINCIPLED'); ns = next(x for x in n if x.type == 'TEX_NOISE' and x.inputs['Scale'].default_value < 1); mr = n.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = .42; mr.inputs['From Max'].default_value = .62; mr.inputs['To Min'].default_value = .05; mr.inputs['To Max'].default_value = .34; wet.node_tree.links.new(ns.outputs[0], mr.inputs[0]); wet.node_tree.links.new(mr.outputs[0], b.inputs['Roughness'])
    wall = mat('w', (.02, .021, .026), .45, 0, .2, 5); ang = math.radians(98); dx, dy = math.cos(ang), math.sin(ang); amber = em((1, .5, .15), 1.7, 1); strip = em((1, .66, .3), 9); cold = em((.85, .93, 1), 12); red = em((1, .03, .02), 60)
    P = lambda d, off=0: (7.6 + dx * d + dy * off, -7 + dy * d - dx * off)
    x, y = P(45, .35); box((110, .3, 5.4), (x, y, 2.7), wall, ang, .01); x, y = P(45, -.02); box((110, .1, .16), (x, y, 1.02), em((1, .55, .2), .35), ang, .01)
    for i in range(34):
        d = i * 2.9; x, y = P(d, .14); box((2.25, .06, 1.75), (x, y, 2.2), amber, ang, .02)
        if i % 3 != 1: x, y = P(d, .1); box((1.5, .05, .05), (x, y, 2.78), strip, ang, .001)
    x, y = P(45, -.7); box((110, 2.3, .16), (x, y, 5.2), wall, ang, .01)
    for i in range(24): x, y = P(4 + i * 4.4, -1.1); box((1.5, .14, .08), (x, y, 5.06), cold, ang, .01)
    for q in [(-4.2, 62, 3.4), (-6.5, 80, 3.2), (-1.8, 48, 3.0)]: box((.3, .1, .3), q, red, 0, .01)
    for q in range(9): box((.09, .09, 7), (-7.5 + q * .15, 6 + q * 10, 3.5), wall, 0, .001)
    if what == 'wide':
        box((3.0, 2.3, .5), (1.75, -1.4, .25), crevice(coat(worn(mat('st', (.03, .03, .031), .22, 0, .35, 5), .16, .5, 2), .6, .06), .2), .16, .03); beads(bell((1.75, -1.4, .5), .92), 1900, .019)
        area((-3.5, 2, 4.2), (1.7, -1.4, 1), 1, 480, GREY, 4); area((.4, -6.5, 4.6), (1.7, -1.4, .9), 1.4, 170, (.9, .95, 1), 2.5); area((5.6, .8, 2.4), (1.7, -1.4, .9), 1, 520, (1, .5, .16), 2.5)
        cam((0, -12, 1.75), (0, 0, 1.42), 44, .6); sc.camera.data.dof.focus_distance = 10.4
    else: cam((0, -12, 1.75), (0, 0, 1.6), 40, .16); sc.camera.data.dof.focus_distance = 3
def insides():
    b = BRASS(); st = STEEL(); g = []
    g.append(lathe([(0, .19), (.30, .19, .02), (.30, .25, .02), (.09, .27, .02), (.09, .84, .02), (0, .84)], b))
    g.append(tube([((.17) * math.cos(i * .55), (.17) * math.sin(i * .55), .29 + i * .0042) for i in range(100)], .019, st))
    g.append(tube([(.1, -.06, .36), (.26, -.12, .37), (.38, -.18, .42), (.46, -.21, .47)], .032, st)); bpy.ops.mesh.primitive_uv_sphere_add(radius=.085, location=(.47, -.22, .49), segments=48, ring_count=24); o = bpy.context.object; o.data.polygons.foreach_set('use_smooth', [True] * len(o.data.polygons)); o.data.materials.append(b); g.append(o)
    g.append(lathe([(0, .27), (.055, .27), (.055, .42, .02), (0, .42)], st, (-.52, .1, -.08))); return g
if what == 'parts':
    sc.render.film_transparent = True; sc.render.use_persistent_data = True; sky('studio', .035, 60, .2, 30); e = bell(); base, dome, stem, knob = e.children; inner = insides()
    area((-4.4, 1.4, 3.2), (0, 0, 1.1), 1, 520, (1, .97, .94), 5); area((4.4, .8, 2.8), (0, 0, 1.1), .8, 380, GREY, 5); area((-1, -3.4, 6), (0, 0, 1), 2.2, 230, (1, .97, .94)); area((-3, -6, 1.2), (0, 0, 1), 1.6, 110, (1, .96, .92), 3)
    F, L = int(sys.argv[6]), int(sys.argv[7]); T = 39; ez = lambda x: (lambda t: t * t * (3 - 2 * t))(max(0, min(1, x))); cam((0, -10, 3), (0, 0, .6), 100); C = sc.camera; mv = [(knob, 1.62, 0, .45), (stem, 1.42, .04, .5), (dome, .98, .16, .72)]
    sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA'
    home = {o: o.location.z for o in inner}
    for i in range(F, L + 1):
        t = i / T
        for o, d, a, z in mv: o.location.z = d * ez((t - a) / (z - a))
        for o in inner: o.location.z = home[o] + .26 * ez((t - .5) / .4)
        k = ez(t); q = math.radians(16 + 8 * math.sin(t * math.pi)); aimz = .56 + .72 * k; C.location = (0, -10 * math.cos(q), aimz + 10 * math.sin(q)); aim(C, (0, 0, aimz)); C.data.lens = 122 - 30 * k
        sc.render.filepath = f'{out}/{i:02d}.png'; bpy.ops.render.render(write_still=True)
    sys.exit()
if what in ('clinic', 'study', 'gym'):
    sky('studio', .028, 60, .2, 30); g = crevice(worn(mat('back', (.034, .034, .035), .9, 0, .2, 5, .07), .78, .95, 1.4), .5); box((40, 40, .2), (0, 0, -.1), g, 0, .001); area((-3.6, 1.8, 3.4), (0, 0, .3), 1, 420, (1, .97, .93), 4); area((3.8, 1.2, 2.6), (0, 0, .3), .7, 230, GREY, 4); area((-1, -3, 5), (0, 0, .3), 1.8, 150)
    if what == 'clinic':
        st = STEEL(); bl = MATTE(); lathe([(0, .02), (.62, .02, .03), (.66, .1, .04), (.6, .16, .04), (.24, .2, .04), (.2, .42, .05), (.42, .46, .03), (.44, .54, .04), (.36, .57), (0, .575)], st, (-.35, -.35, 0)); tube([(-.15, -.35, .34), (.35, -.35, .34), (.95, -.5, .1), (1.5, .1, .09), (1.1, .95, .1), (.2, 1.05, .1), (-.9, .9, .1), (-1.6, 1.5, .1), (-2.4, 2.6, .1)], .085, bl); cam((-.6, -5.2, 5.0), (.12, .12, .1), 62, 5.6)
    if what == 'study':
        def book(z, sx, sy, h, r, c): box((sx, sy, .045), (0, 0, z + .022), c, r, .012); box((sx, sy, .045), (0, 0, z + h - .022), c, r, .012); p = mat('page', (.42, .40, .37), .9); bp = p.node_tree.nodes.new('ShaderNodeBump'); bp.inputs['Strength'].default_value = .6; bp.inputs['Distance'].default_value = .012; p.node_tree.links.new(noise_at(p, 1, (.6, .6, 95), 2), bp.inputs['Height']); p.node_tree.links.new(bp.outputs[0], part(p, 'BSDF_PRINCIPLED').inputs['Normal']); o = box((sx - .1, sy - .1, h - .09), (0, 0, z + h / 2), p, r, .005); box((.05, sy, h), (-(sx / 2 - .02) * math.cos(r), -(sx / 2 - .02) * math.sin(r), z + h / 2), c, r, .018)
        book(0, 2.3, 1.65, .34, .28, mat('b1', (.014, .014, .014), .6, 0, .15, 60)); book(.345, 2.1, 1.5, .26, .02, mat('b2', (.05, .049, .048), .65, 0, .15, 60)); book(.61, 1.85, 1.35, .3, .42, mat('b3', (.02, .02, .021), .6, 0, .15, 60)); bell((.02, 0, .915), .42); cam((-2.4, -5.6, 3.3), (0, 0, .62), 62, 5.6)
    if what == 'gym':
        st = STEEL(); bl = MATTE(); e = link(bpy.data.objects.new('d', None))
        for p in [lathe([(0, -1.35), (.12, -1.35, .02), (.12, 1.35, .02), (0, 1.35)], st)] + [lathe([(0, z), (.56, z, .06), (.56, z + w, .06), (0, z + w)], m) for z, w, m in [(.62, .3, bl), (.94, .24, bl), (-.92, .3, bl), (-1.18, .24, bl), (.56, .05, st), (-.61, .05, st)]]: p.parent = e
        e.rotation_euler = (math.radians(90), 0, math.radians(38)); e.location = (0, 0, .56); cam((-1.6, -5.6, 3.4), (0, 0, .42), 56, 5.6)
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA' if what == 'front' else 'RGB'; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
