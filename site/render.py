# Makes the pictures in site/img. Usage: python render.py SCENE OUT.png WIDTH HEIGHT SAMPLES
import bpy, sys, math, random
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
BRASS = lambda: mat('brass', (.62, .47, .29), .15, 1); BLACK = lambda: mat('black', (.012, .011, .01), .28, 0, coat=.6); STEEL = lambda: mat('steel', (.62, .6, .57), .2, 1)
CONC = lambda: mat('conc', (.36, .335, .3), .88, 0, .32, 9, .2, 13); ROCK = lambda: mat('rock', (.25, .205, .16), .93, 0, .75, 12, .5); WALL = lambda c=(.56, .5, .43): mat('wall', c, .95, 0, .25, 5, .09)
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
    body = body or BRASS(); base = base or BLACK(); dome = []
    for i in range(33):
        a = math.pi / 2 * i / 32; dome.append((.80 * math.cos(a) ** .82 if i < 32 else 0.001, .30 + .66 * math.sin(a)))
    parts = [lathe([(0, 0), (1.02, 0, .03), (1.02, .11, .04), (.93, .16, .05), (.5, .19), (0, .19)], base),
             lathe([(.86, .20), (.90, .205), (.915, .222), (.90, .24), (.85, .262), (.815, .285)] + dome, body),
             lathe([(0, .94), (.2, .945, .02), (.17, .985, .02), (.075, 1.0, .02), (.075, 1.09)], body),
             lathe([(.0, 1.08), (.215, 1.085, .02), (.24, 1.12, .03), (.225, 1.165, .035), (.12, 1.19), (0.001, 1.198)], body)]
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
if what == 'hero':
    sc.render.film_transparent = True; world((.86, .8, .72), .38)
    bell((0, 0, .62), .98); box((2.95, 2.3, .62), (0, 0, .31), CONC(), .5, .018); rock((2.9, 2.35, 2.6), (0, 0, -1.31), ROCK(), .5)
    sun((.62, .5, -.62), 3.6, 1.6); area((-4, -4.5, 4), (0, 0, 1), 1.1, 260, (1, .96, .9), 4); area((4.2, -2.5, 2.2), (0, 0, .9), .5, 90, (1, .93, .84), 3.5)
    gobo((-1.0, -9, 2.2), (.5, .02, 3.6)); cam((0, -11, 3.0), (0, 0, .16), 78)
if what in ('wide', 'wall'):
    world((.8, .74, .66), .3); w = WALL(); box((30, .2, 14), (0, 2.6, 4), w, 0, .001); box((30, 14, .2), (0, -4, -1.72), w, 0, .001)
    if what == 'wide': bell((2.55, .1, .12), .86); box((5.4, 1.7, .42), (3.4, .1, -.09), CONC(), -.06, .015); box((.7, 1.3, 1.4), (2.0, .15, -1.0), CONC(), -.06, .015)
    sun((.72, .62, -.5), 5.2, .9, (1, .87, .7))
    # a window opening somewhere off to the left: light falls through the gap
    for o in ([(-9.4, -7.5, 9.4), (9, .1, 9)], [(1.6, -7.5, 11.6), (6.4, .1, 9)], [(-3, -7.5, 1.4), (9, .1, 2.6)]): gobo(o[0], o[1], (0, .32, 0))
    area((-3, -6, 4), (2.5, 0, .4), 1.2, 130, (1, .95, .88), 3.5); cam((0, -12, 1.25), (0, 0, .85), 48)
if what == 'dark':
    world((.02, .02, .02), .4); bell((0, 0, 0), 1.0, mat('chrome', (.55, .54, .53), .09, 1), BLACK()); m = mat('floor', (.008, .008, .008), .24, 0); box((60, 60, .1), (0, 0, -.05), m, 0, .001)
    area((-3.4, .6, 2.6), (0, 0, .6), .5, 170, (1, .97, .93), 4); area((3.2, 1.4, 2.2), (0, 0, .6), .35, 150, (1, .95, .9), 3.5); area((0, -1, 5), (0, 0, .6), 1.4, 55); area((-1.6, -5, 1.6), (0, 0, .6), .14, 22, (1, 1, 1), 3); cam((0, -8, 1.5), (0, 0, .62), 85, 4)
if what in ('clinic', 'study', 'gym'):
    world((.8, .74, .66), .34); g = mat('back', (.40, .335, .27), .95, 0, .2, 5, .07); box((30, 30, .2), (0, 0, -.1), g, 0, .001); sun((.7, .35, -.62), 4.4, 1.4); area((-3, -3, 4), (0, 0, .3), 1.2, 130, (1, .96, .9))
    if what == 'clinic':
        st = STEEL(); bl = BLACK(); lathe([(0, .02), (.62, .02, .03), (.66, .1, .04), (.6, .16, .04), (.24, .2, .04), (.2, .42, .05), (.42, .46, .03), (.44, .54, .04), (.36, .57), (0, .575)], st, (-.35, -.35, 0)); tube([(-.15, -.35, .34), (.35, -.35, .34), (.95, -.5, .1), (1.5, .1, .09), (1.1, .95, .1), (.2, 1.05, .1), (-.9, .9, .1), (-1.6, 1.5, .1), (-2.4, 2.6, .1)], .085, bl); cam((-.6, -5.2, 5.0), (.12, .12, .1), 72, 5.6)
    if what == 'study':
        def book(z, sx, sy, h, r, c): box((sx, sy, .045), (0, 0, z + .022), c, r, .012); box((sx, sy, .045), (0, 0, z + h - .022), c, r, .012); p = mat('page', (.78, .72, .6), .9, 0, .5, 40, .1); o = box((sx - .1, sy - .1, h - .09), (0, 0, z + h / 2), p, r, .005); box((.05, sy, h), (-(sx / 2 - .02) * math.cos(r), -(sx / 2 - .02) * math.sin(r), z + h / 2), c, r, .018)
        book(0, 2.3, 1.65, .34, .28, mat('b1', (.02, .018, .016), .55, 0, .15, 60)); book(.345, 2.1, 1.5, .26, .02, mat('b2', (.33, .22, .13), .6, 0, .15, 60)); book(.61, 1.85, 1.35, .3, .42, mat('b3', (.62, .55, .45), .7, 0, .15, 60)); bell((.02, 0, .915), .42); cam((-2.4, -5.6, 3.3), (0, 0, .62), 70, 5.6)
    if what == 'gym':
        st = STEEL(); bl = mat('iron', (.018, .017, .016), .5, 0, .25, 30)
        e = link(bpy.data.objects.new('d', None))
        for p in [lathe([(0, -1.35), (.12, -1.35, .02), (.12, 1.35, .02), (0, 1.35)], st)] + [lathe([(0, z), (.56, z, .06), (.56, z + w, .06), (0, z + w)], m) for z, w, m in [(.62, .3, bl), (.94, .24, bl), (-.92, .3, bl), (-1.18, .24, bl), (.56, .05, st), (-.61, .05, st)]]: p.parent = e
        for p in e.children: pass
        e.rotation_euler = (math.radians(90), 0, math.radians(38)); e.location = (0, 0, .56); cam((-1.6, -5.6, 3.4), (0, 0, .42), 66, 5.6)
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA' if what == 'hero' else 'RGB'; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
