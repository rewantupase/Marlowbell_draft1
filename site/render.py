# Makes the pictures in site/img. Usage: python render.py SCENE OUT.png WIDTH HEIGHT SAMPLES
# Scenes: back and front (the hero; taller than wide gives the phone version), wide, wall, clinic, study, gym. 'parts' makes the scroll frames: OUT is then a folder, with FIRST LAST after SAMPLES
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
BRASS = lambda: mat('brass', (.74, .54, .31), .3, 1); BLACK = lambda: mat('black', (.006, .006, .006), .42); MATTE = lambda: mat('matte', (.017, .017, .018), .5, 0, .05, 90); STEEL = lambda: mat('steel', (.62, .6, .57), .2, 1)
CONC = lambda: mat('conc', (.05, .05, .051), .82, 0, .32, 9, .2, 13); ROCK = lambda: mat('rock', (.03, .03, .031), .8, 0, .75, 12, .5); WALL = lambda c=(.075, .074, .073): mat('wall', c, .95, 0, .25, 5, .09)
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
if what in ('back', 'front'):
    # A lake at dusk. 'back' is the scenery, 'front' the bell and its rocks cut out, so the page can put its name between them.
    FOG = (.20, .205, .215); tall = H > W; front = what == 'front'
    w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; t = w.node_tree; n = t.nodes; b = next(x for x in n if x.type == 'BACKGROUND')
    c = n.new('ShaderNodeTexCoord'); x = n.new('ShaderNodeSeparateXYZ'); r = n.new('ShaderNodeValToRGB'); t.links.new(c.outputs['Generated'], x.inputs[0])
    # brightest straight ahead at the waterline, falling to near black overhead
    cl = n.new('ShaderNodeTexNoise'); cl.inputs['Scale'].default_value = 2.2; cl.inputs['Detail'].default_value = 7; mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (1, 1, 5); t.links.new(c.outputs['Generated'], mp.inputs[0]); t.links.new(mp.outputs[0], cl.inputs['Vector'])
    ma = n.new('ShaderNodeMath'); ma.operation = 'MULTIPLY_ADD'; ma.inputs[1].default_value = .14; t.links.new(cl.outputs[0], ma.inputs[0]); t.links.new(x.outputs[2], ma.inputs[2]); t.links.new(ma.outputs[0], r.inputs[0])
    e = r.color_ramp.elements; e[0].position = .05; e[0].color = (.40, .385, .37, 1); e[1].position = .75; e[1].color = (.004, .004, .005, 1); z = e.new(.16); z.color = (.15, .15, .155, 1); z = e.new(.3); z.color = (.026, .027, .03, 1)
    sx = n.new('ShaderNodeMapRange'); sx.inputs['From Min'].default_value = -.2; sx.inputs['From Max'].default_value = 1; sx.inputs['To Min'].default_value = .12; sx.inputs['To Max'].default_value = 1; t.links.new(x.outputs[1], sx.inputs[0]); t.links.new(r.outputs[0], b.inputs[0]); t.links.new(sx.outputs[0], b.inputs[1])
    def fogged(name, col, k, bump=.6):
        m = mat(name, col, .95, 0, bump, 1.5, .4); t = m.node_tree; n = t.nodes; o = n['Material Output'] if 'Material Output' in n else next(x for x in n if x.type == 'OUTPUT_MATERIAL'); p = next(x for x in n if x.type == 'BSDF_PRINCIPLED')
        em = n.new('ShaderNodeEmission'); em.inputs[0].default_value = (*FOG, 1); mx = n.new('ShaderNodeMixShader'); cd = n.new('ShaderNodeCameraData'); g = n.new('ShaderNodeNewGeometry'); sp = n.new('ShaderNodeSeparateXYZ'); t.links.new(g.outputs['Position'], sp.inputs[0])
        sy = n.new('ShaderNodeMapRange'); sy.inputs['From Min'].default_value = 8; sy.inputs['From Max'].default_value = k; sy.inputs['To Max'].default_value = .95; t.links.new(sp.outputs[1], sy.inputs[0])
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
        me = bpy.data.meshes.new('m'); me.from_pydata(v, [], f); me.materials.append(fogged('hill', (.035, .035, .037), 95)); me.polygons.foreach_set('use_smooth', [True] * len(f)); link(bpy.data.objects.new('m', me))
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
        for k, n, a in [(.7, 5200, .10), (1.8, 1100, .14), (6, 120, .19)]:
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
        hide.append(o); return o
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
if what in ('wide', 'wall'):
    # After closing time in the rain: lit windows run away down a wet street
    def em(col, k, tex=0):
        m = bpy.data.materials.new('e'); m.use_nodes = True; t = m.node_tree; n = t.nodes; o = next(x for x in n if x.type == 'OUTPUT_MATERIAL'); e = n.new('ShaderNodeEmission'); e.inputs[0].default_value = (*col, 1); e.inputs[1].default_value = k
        if tex:
            c = n.new('ShaderNodeTexCoord'); mp = n.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (.35, .35, 2.2); ns = n.new('ShaderNodeTexNoise'); ns.inputs['Scale'].default_value = 1.6; r = n.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = .36; r.color_ramp.elements[0].color = (.09, .03, .006, 1); r.color_ramp.elements[1].position = .7; r.color_ramp.elements[1].color = (1, .36, .07, 1)
            t.links.new(c.outputs['Object'], mp.inputs[0]); t.links.new(mp.outputs[0], ns.inputs['Vector']); t.links.new(ns.outputs[0], r.inputs[0]); t.links.new(r.outputs[0], e.inputs[0])
        t.links.new(e.outputs[0], o.inputs[0]); return m
    world((.05, .065, .1), .5); wet = mat('wet', (.012, .012, .013), .16, 0, .5, 3.2); box((200, 200, .1), (0, 60, -.05), wet, 0, .001)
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
        box((3.0, 2.3, .5), (1.75, -1.4, .25), mat('st', (.03, .03, .031), .22, 0, .35, 5), .16, .03); bell((1.75, -1.4, .5), .92)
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
    sc.render.film_transparent = True; sc.render.use_persistent_data = True; world((.5, .52, .56), .06); e = bell(); base, dome, stem, knob = e.children; inner = insides()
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
    world((.5, .52, .56), .06); g = mat('back', (.034, .034, .035), .9, 0, .2, 5, .07); box((40, 40, .2), (0, 0, -.1), g, 0, .001); area((-3.6, 1.8, 3.4), (0, 0, .3), 1, 420, (1, .97, .93), 4); area((3.8, 1.2, 2.6), (0, 0, .3), .7, 230, GREY, 4); area((-1, -3, 5), (0, 0, .3), 1.8, 150)
    if what == 'clinic':
        st = STEEL(); bl = MATTE(); lathe([(0, .02), (.62, .02, .03), (.66, .1, .04), (.6, .16, .04), (.24, .2, .04), (.2, .42, .05), (.42, .46, .03), (.44, .54, .04), (.36, .57), (0, .575)], st, (-.35, -.35, 0)); tube([(-.15, -.35, .34), (.35, -.35, .34), (.95, -.5, .1), (1.5, .1, .09), (1.1, .95, .1), (.2, 1.05, .1), (-.9, .9, .1), (-1.6, 1.5, .1), (-2.4, 2.6, .1)], .085, bl); cam((-.6, -5.2, 5.0), (.12, .12, .1), 62, 5.6)
    if what == 'study':
        def book(z, sx, sy, h, r, c): box((sx, sy, .045), (0, 0, z + .022), c, r, .012); box((sx, sy, .045), (0, 0, z + h - .022), c, r, .012); p = mat('page', (.42, .40, .37), .9, 0, .5, 40, .1); o = box((sx - .1, sy - .1, h - .09), (0, 0, z + h / 2), p, r, .005); box((.05, sy, h), (-(sx / 2 - .02) * math.cos(r), -(sx / 2 - .02) * math.sin(r), z + h / 2), c, r, .018)
        book(0, 2.3, 1.65, .34, .28, mat('b1', (.014, .014, .014), .6, 0, .15, 60)); book(.345, 2.1, 1.5, .26, .02, mat('b2', (.05, .049, .048), .65, 0, .15, 60)); book(.61, 1.85, 1.35, .3, .42, mat('b3', (.02, .02, .021), .6, 0, .15, 60)); bell((.02, 0, .915), .42); cam((-2.4, -5.6, 3.3), (0, 0, .62), 62, 5.6)
    if what == 'gym':
        st = STEEL(); bl = MATTE(); e = link(bpy.data.objects.new('d', None))
        for p in [lathe([(0, -1.35), (.12, -1.35, .02), (.12, 1.35, .02), (0, 1.35)], st)] + [lathe([(0, z), (.56, z, .06), (.56, z + w, .06), (0, z + w)], m) for z, w, m in [(.62, .3, bl), (.94, .24, bl), (-.92, .3, bl), (-1.18, .24, bl), (.56, .05, st), (-.61, .05, st)]]: p.parent = e
        e.rotation_euler = (math.radians(90), 0, math.radians(38)); e.location = (0, 0, .56); cam((-1.6, -5.6, 3.4), (0, 0, .42), 56, 5.6)
sc.render.image_settings.file_format = 'PNG'; sc.render.image_settings.color_mode = 'RGBA' if what == 'front' else 'RGB'; sc.render.filepath = out; bpy.ops.render.render(write_still=True)
