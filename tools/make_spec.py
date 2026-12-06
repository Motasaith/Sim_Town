"""Blender models for trade, Vu and specialization buildings.
Run:  blender -b -P tools/make_spec.py [-- name ...]
Conventions as make_heroes.py: Z up, front = -Y, origin = footprint centre, 1 tile = 6 m.
Port has a `ship` empty and the airport a `plane` empty (the game hides them when away).
"""
import bpy, math, os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_heroes import box, cyl, sphere, pyramid, empty, text, finalize, mat, reset, base_mats, OUT
from make_more import on_face, windows, ribbon, door, tree, bush, lot, flat_roof, gable, fence

LIGHTS = lambda: mat("lights", 0xfff3c2, 0.3, emit=0xfff3c2, emit_strength=0.0)


def adopt(o, p):
    bpy.context.view_layer.update()
    o.parent = p
    o.matrix_parent_inverse = p.matrix_world.inverted()
    return o


def sign(label, x, y, z, size, bg, M, w=None):
    w = w or len(label) * size * 0.75 + 1
    box("signbd", (w, 0.3, size * 1.6), (x, y, z), mat("sign_%x" % bg, bg, 0.6), bevel=0.05)
    text("sign", label, (x, y - 0.2, z), size, M["trim"])


def columns(n, x0, x1, y, z0, h, r, m):
    for i in range(n):
        x = x0 + (x1 - x0) * i / (n - 1)
        cyl("col", r, h, (x, y, z0), m, 14)
        box("cap", (r * 2.6, r * 2.6, 0.3), (x, y, z0 + h), m)
        box("base", (r * 2.6, r * 2.6, 0.3), (x, y, z0 + 0.15), m)


def pediment(cx, y, z, w, h, d, m):
    me = bpy.data.meshes.new("ped")
    hw = w / 2
    v = [(cx - hw, y - d / 2, z), (cx + hw, y - d / 2, z), (cx, y - d / 2, z + h), (cx - hw, y + d / 2, z), (cx + hw, y + d / 2, z), (cx, y + d / 2, z + h)]
    f = [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)]
    me.from_pydata(v, [], f); me.update()
    o = bpy.data.objects.new("ped", me); bpy.context.collection.objects.link(o); o.data.materials.append(m)
    return o


def steps(x, y, w, n, M):
    for i in range(n):
        box("step", (w - i * 0.4, 1.0 * (n - i), 0.25), (x, y - 0.5 * i, 0.2 + i * 0.25 + 0.125), M["stone"])


def palm(x, y, s=1.0):
    trunk = mat("palmtrunk", 0x9a7a52, 0.9)
    for i in range(6):
        cyl("palm", 0.28 * s - i * 0.02, 1.2 * s, (x + i * 0.12 * s, y, 0.2 + i * 1.15 * s), trunk, 8)
    leaf = mat("palmleaf", 0x4fae4a, 0.8)
    top = (x + 0.75 * s, y, 0.2 + 7 * s)
    for k in range(7):
        a = k * math.tau / 7
        box("frond", (3.4 * s, 0.7 * s, 0.08), (top[0] + math.cos(a) * 1.5 * s, top[1] + math.sin(a) * 1.5 * s, top[2] - 0.4 * s), leaf, rot=(0, 0.35, a))


# ------------------------------------------------------------------ trade
def thq():
    reset(); M = base_mats(); lot(18, 18, 0xd9d4c8)
    marble = mat("marble", 0xf1ece0, 0.5)
    box("podium", (15, 11, 1.2), (0, 1.5, 0.8), marble, 0.05)
    box("hall", (13, 9, 9), (0, 2, 1.4 + 4.5), marble, 0.05)
    windows("left", 0, 2, 13, 9, 1.4, 2, 3, M, fh=4.2, ww=1.4, wh=2.6)
    windows("right", 0, 2, 13, 9, 1.4, 2, 3, M, fh=4.2, ww=1.4, wh=2.6)
    columns(6, -5.6, 5.6, -3.6, 1.4, 8.2, 0.45, marble)
    box("entab", (13.6, 2.2, 1.0), (0, -3.0, 10.1), marble)
    pediment(0, -3.0, 10.6, 13.6, 2.8, 2.2, marble)
    box("roofslab", (13.4, 9.4, 0.5), (0, 2, 10.6), marble)
    cyl("drum", 3.4, 2.2, (0, 2.5, 10.8), marble, 28)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=3.4, location=(0, 2.5, 13.0), segments=28, ring_count=14)
    d = bpy.context.object; d.scale = (1, 1, 0.85); d.data.materials.append(M["roof_green"]); bpy.ops.object.shade_smooth()
    sphere("globe", 1.3, (0, 2.5, 17.4), mat("globe", 0x3a8fd0, 0.3, 0.2))
    bpy.ops.mesh.primitive_torus_add(major_radius=1.7, minor_radius=0.08, location=(0, 2.5, 17.4), rotation=(math.radians(70), 0, 0.4))
    bpy.context.object.data.materials.append(M["gold"])
    bpy.ops.mesh.primitive_torus_add(major_radius=1.7, minor_radius=0.08, location=(0, 2.5, 17.4), rotation=(math.radians(110), 0, -0.4))
    bpy.context.object.data.materials.append(M["gold"])
    door("front", 0, 2, 13, 9, 0, M, 0x2a4f9e, z0=1.4)
    steps(0, -5.4, 9, 4, M)
    text("sign", "GLOBAL TRADE", (0, -4.15, 10.2), 0.85, M["gold"])
    for s in (-1, 1):
        cyl("pole", 0.08, 8, (s * 7.6, -7.4, 0.2), M["steel"], 8)
        box("flag", (1.6, 0.05, 1.0), (s * 7.6 + 0.85, -7.4, 7.4), mat("flag%d" % s, 0x2a8fd8 if s < 0 else 0xe8a23c, 0.7))
        tree(s * 7.4, 6.8, 0.9)
    finalize(os.path.join(OUT, "thq.glb"))


def depot():
    reset(); M = base_mats(); lot(12, 12, 0xc2bfb6)
    wall = mat("depotw", 0xd88a3a, 0.8)
    box("shed", (9, 7, 5), (0, 1.5, 2.7), wall, 0.05)
    gable(0, 1.5, 5.2, 9, 7, 2.6, 0.5, True, mat("depotroof", 0x6b4b3a, 0.8), wall)
    on_face("open", "front", 0, 1.5, 9, 7, 0, 0.2, (6, 0.1, 4.0), mat("dark", 0x2a2420, 0.9))
    sign("TRADE DEPOT", 0, -2.2, 6.0, 0.6, 0x2f6fb5, M, w=7.5)
    crate = mat("crate", 0xb8864f, 0.8)
    for i, (x, y, z) in enumerate([(-4, -4.5, 0), (-2.8, -4.5, 0), (-3.4, -4.5, 1), (3.8, -4.2, 0), (4.4, -5.0, 0)]):
        box("crate", (1.1, 1.1, 1.0), (x, y, 0.2 + 0.5 + z), crate, 0.03)
    box("truckbody", (2.0, 3.4, 1.8), (1.2, -4.0, 1.4), mat("trk", 0x3a8f4a, 0.5), 0.1)
    box("truckcab", (2.0, 1.4, 1.4), (1.2, -6.1, 1.2), mat("trk", 0x3a8f4a, 0.5), 0.1)
    for x in (0.25, 2.15):
        for y in (-5.8, -3.0):
            cyl("tire", 0.4, 0.3, (x, y, 0.4), mat("tire", 0x15171a, 0.9), 14, rot=(0, math.pi / 2, 0))
    finalize(os.path.join(OUT, "depot.glb"))


def vu():
    reset(); M = base_mats(); lot(12, 12, 0x4a4652)
    dark = mat("vudark", 0x2b2438, 0.4, 0.4)
    purple = mat("vuglow", 0xb05aff, 0.3, emit=0xb05aff, emit_strength=3.0)
    cyl("base", 4.6, 3, (0, 0, 0.2), dark, 8, r2=4.0)
    for k, (r0, r1, h, z) in enumerate([(3.6, 2.8, 9, 3.2), (2.6, 1.9, 8, 12.2), (1.7, 1.0, 7, 20.2)]):
        cyl("tier", r0, h, (0, 0, z), dark, 8, r2=r1)
        cyl("band", r1 + 0.12, 0.5, (0, 0, z + h - 0.6), purple, 8, r2=r1 + 0.12)
        for i in range(8):
            a = i * math.tau / 8 + math.pi / 8
            box("slit", (0.3, 0.3, h * 0.6), (math.cos(a) * (r0 + r1) / 2, math.sin(a) * (r0 + r1) / 2, z + h * 0.45), purple, rot=(0, 0, a))
    cyl("spire", 0.5, 6, (0, 0, 27.2), dark, 8, r2=0.05)
    sphere("orb", 0.9, (0, 0, 28.4), purple)
    for s in (-1, 1):
        box("fin", (0.4, 4, 10), (s * 3.4, 0, 5.4), dark, rot=(0, s * 0.2, 0))
    text("sign", "VU", (0, -4.9, 1.7), 1.4, purple)
    finalize(os.path.join(OUT, "vu.glb"))


def port():
    reset(); M = base_mats(); lot(24, 18, 0xa9a8a2)
    box("quay", (24, 4, 1.2), (0, 7.5, 0.6), mat("quay", 0x8a8f94, 0.9))
    for x in range(-11, 12, 4):
        cyl("bollard", 0.3, 0.6, (x, 9.2, 1.2), M["black"], 10)
    cols = [0xd8392b, 0x2f6fb5, 0x3a9a4a, 0xe8a23c, 0x7a5ac8]
    for i in range(10):
        x, y, z = -10 + (i % 5) * 2.8, -1.5 - (i // 5) * 2.8 * 0, (i // 5) * 2.6
        box("cont", (2.6, 6.0, 2.5), (x, -2 + (i // 5) * 0.0, 0.2 + 1.25 + z), mat("cont%d" % (i % 5), cols[i % 5], 0.6), 0.03)
    # gantry crane straddling the quay
    yel = mat("crane", 0xf2b23a, 0.5, 0.3)
    for x in (4, 10):
        for y in (3.5, 8.5):
            box("cleg", (0.6, 0.6, 14), (x, y, 7.2), yel)
    box("cbeam", (0.8, 16, 1.2), (4, 9, 14.4), yel); box("cbeam", (0.8, 16, 1.2), (10, 9, 14.4), yel)
    box("ctrolley", (7, 2, 1.4), (7, 12, 13.4), mat("cab", 0x2f343c, 0.6))
    cyl("cable", 0.05, 6, (7, 12, 7.2), M["steel"], 6)
    box("office", (5, 4, 4), (-8, -6.5, 2.2), M["white"], 0.06)
    windows("front", -8, -6.5, 5, 4, 0.2, 1, 2, M)
    sign("CARGO PORT", -8, -8.7, 5.0, 0.55, 0x2f6fb5, M, w=6.5)
    # the ship (hidden while away)
    sh = empty("ship", (0, 0, 0))
    hull = mat("hull", 0x2f4a6a, 0.6); deck = mat("deck", 0xa8452a, 0.7)
    parts = [box("hull", (34, 7, 3.4), (0, 14.5, 0.3), hull, 0.4), box("hullred", (34.2, 7.2, 1.0), (0, 14.5, -0.6), deck),
             box("deck", (33, 6.4, 0.3), (0, 14.5, 2.1), mat("deckg", 0x6a6f74, 0.8)),
             box("bridge", (5, 6, 5), (13, 14.5, 4.6), M["white"], 0.08), box("bridgewin", (5.1, 6.1, 0.8), (13, 14.5, 6.2), mat("bwin", 0x1f3345, 0.1, 0.4)),
             box("funnel", (2, 2, 3), (13.5, 14.5, 8.5), mat("funnel", 0xe8a23c, 0.5))]
    parts.append(pyramid("bow", 7, 7, 4, (-17, 14.5, 0.3), hull, rotz=math.pi / 4))
    parts[-1].scale = (0.5, 1, 0.85)
    for i in range(12):
        parts.append(box("scont", (2.5, 2.8, 2.3), (-12 + (i % 6) * 3.6, 13.0 + (i // 6) * 3.0, 3.4), mat("cont%d" % (i % 5), cols[i % 5], 0.6), 0.03))
    for p in parts:
        adopt(p, sh)
    finalize(os.path.join(OUT, "port.glb"))


def airport():
    reset(); M = base_mats(); lot(24, 24, 0x93c46e)
    box("runway", (23, 6, 0.12), (0, 6.5, 0.26), mat("asphalt", 0x3a3d42, 0.9))
    for i in range(8):
        box("dash", (1.6, 0.3, 0.05), (-9.5 + i * 2.8, 6.5, 0.34), M["white"])
    box("apron", (12, 8, 0.12), (4, -3, 0.26), mat("apronc", 0x8a8f94, 0.9))
    box("hangar", (9, 8, 5), (-6.5, -5.5, 2.7), mat("hangar", 0xd8dde2, 0.6), 0.05)
    bpy.ops.mesh.primitive_cylinder_add(radius=4.5, depth=8, location=(-6.5, -5.5, 5.2), rotation=(math.pi / 2, 0, 0), vertices=24)
    o = bpy.context.object; o.scale = (1, 1, 1); o.data.materials.append(mat("hangarroof", 0x6c7782, 0.5, 0.4))
    box("hdoor", (7, 0.2, 4.2), (-6.5, -9.6, 2.4), mat("hdoorc", 0x4a5058, 0.5))
    cyl("tower", 1.0, 11, (9.5, -9, 0.2), M["white"], 14)
    cyl("cab", 2.1, 2.2, (9.5, -9, 11.2), mat("twin", 0x2f5f86, 0.1, 0.3, emit=0xffd98a), 12, r2=2.4)
    cyl("cabroof", 2.5, 0.5, (9.5, -9, 13.4), mat("troof", 0x2f343c, 0.6), 12)
    cyl("radar", 0.9, 0.2, (9.5, -9, 14.2), M["steel"], 12)
    for i in range(6):
        cyl("rlight", 0.15, 0.3, (-10 + i * 4, 3.2, 0.2), LIGHTS(), 8)
    sign("AIRPORT", 1, -7.5, 4.0, 0.55, 0x2f6fb5, M, w=5)
    pl = empty("plane", (0, 0, 0))
    wm = mat("planew", 0xf4f6f8, 0.4, 0.2); tm = mat("planetail", 0x2f6fb5, 0.4)
    ps = []
    bpy.ops.mesh.primitive_cylinder_add(radius=1.0, depth=11, location=(4, -2.6, 2.0), rotation=(0, math.pi / 2, 0), vertices=18)
    o = bpy.context.object; o.data.materials.append(wm); bpy.ops.object.shade_smooth(); ps.append(o)
    ps.append(sphere("nose", 1.0, (-1.5, -2.6, 2.0), wm, (1.6, 1, 1)))
    ps.append(box("wing", (3, 13, 0.25), (4.4, -2.6, 1.7), wm, 0.1))
    ps.append(box("tailv", (2, 0.25, 3), (9.2, -2.6, 3.6), tm, 0.08))
    ps.append(box("tailh", (1.6, 5, 0.2), (9.2, -2.6, 2.4), wm, 0.08))
    for s in (-1, 1):
        ps.append(cyl("engine", 0.45, 1.8, (3.6, -2.6 + s * 3.2, 1.4), mat("eng", 0x9aa3ad, 0.4, 0.6), 12, rot=(0, math.pi / 2, 0)))
    ps.append(box("stripe", (10, 2.05, 0.3), (4, -2.6, 2.3), tm))
    for p in ps:
        adopt(p, pl)
    finalize(os.path.join(OUT, "airport.glb"))


# ------------------------------------------------------------------ entertainment
def cinema():
    reset(); M = base_mats(); lot(12, 12, 0xc2bfb6)
    wall = mat("cinw", 0x8a2f4a, 0.6)
    box("body", (10, 8, 8), (0, 1, 4.2), wall, 0.05)
    flat_roof(0, 1, 10, 8, 8.2, M, random.Random(1))
    box("marquee", (8, 2, 1.2), (0, -3.6, 4.4), mat("marq", 0x2b2b30, 0.5), 0.05)
    for i in range(14):
        sphere("bulb", 0.14, (-3.6 + i * 0.55, -4.62, 4.95), LIGHTS())
        sphere("bulb", 0.14, (-3.6 + i * 0.55, -4.62, 3.85), LIGHTS())
    text("sign", "CINEMA", (0, -4.7, 4.4), 0.8, mat("signy", 0xffd25a, 0.4, emit=0xffd25a, emit_strength=0.6))
    box("vsign", (1.2, 0.6, 5), (4.2, -3.4, 9.0), mat("vsignc", 0xd8332a, 0.5), 0.05)
    for s in (-1, 1):
        box("poster", (1.6, 0.1, 2.3), (s * 3.2, -3.05, 1.8), mat("poster%d" % s, 0x3a6fb5 if s < 0 else 0xe8a23c, 0.6))
    on_face("glassdoor", "front", 0, 1, 10, 8, 0, 0.2, (3, 0.12, 2.6), M["glass"], 0.04)
    finalize(os.path.join(OUT, "spec_cinema.glb"))


def bowling():
    reset(); M = base_mats(); lot(18, 12, 0xc2bfb6)
    wall = mat("bowlw", 0x3a7fc8, 0.6)
    box("body", (15, 8, 6), (0, 1, 3.2), wall, 0.05)
    flat_roof(0, 1, 15, 8, 6.2, M, random.Random(3))
    box("stripe", (15.05, 8.05, 0.8), (0, 1, 5.0), mat("bstripe", 0xffd25a, 0.5))
    windows("front", 0, 1, 15, 8, 0.2, 1, 5, M, skip=((0, 2),))
    door("front", 0, 1, 15, 8, 0, M, 0xd8332a)
    pin = mat("pin", 0xf6f6f2, 0.4)
    cyl("pinb", 1.3, 3.5, (3.5, 1, 6.6), pin, 20, r2=0.6)
    sphere("pinbelly", 1.35, (3.5, 1, 8.0), pin)
    cyl("pinneck", 0.55, 1.6, (3.5, 1, 9.2), pin, 16, r2=0.5)
    sphere("pinhead", 0.8, (3.5, 1, 11.2), pin)
    cyl("pinring", 0.62, 0.35, (3.5, 1, 10.0), mat("pinred", 0xd8332a, 0.5), 16)
    sphere("ball", 1.4, (-0.2, 1, 7.6), mat("ball", 0x2a2440, 0.2, 0.3))
    sign("BOWLING", -4.5, -3.2, 7.4, 0.8, 0xd8332a, M)
    finalize(os.path.join(OUT, "spec_bowling.glb"))


def concert():
    reset(); M = base_mats(); lot(18, 18, 0xd9d4c8)
    shell = mat("shell", 0xf4f2ea, 0.35)
    for i in range(5):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=8 - i * 1.2, location=(0, 4 - i * 1.6, 0.2), segments=28, ring_count=14)
        o = bpy.context.object; o.scale = (1, 1.1, 1.05)
        bpy.ops.object.mode_set(mode='EDIT'); import bmesh
        bm = bmesh.from_edit_mesh(o.data)
        for v in [v for v in bm.verts if v.co.z < -0.01 or v.co.y < -0.5]:
            bm.verts.remove(v)
        bmesh.update_edit_mesh(o.data); bpy.ops.object.mode_set(mode='OBJECT')
        mod = o.modifiers.new("s", "SOLIDIFY"); mod.thickness = 0.35
        o.data.materials.append(shell); bpy.ops.object.shade_smooth()
    box("stage", (12, 5, 1.2), (0, 2, 0.8), mat("stage", 0x6a4a30, 0.7))
    for i in range(5):
        box("seats", (14 - i * 0.5, 1.0, 0.5 + i * 0.35), (0, -3 - i * 1.2, 0.2 + (0.5 + i * 0.35) / 2), mat("seat", 0xc83a3a, 0.7))
    for s in (-1, 1):
        cyl("lightpole", 0.12, 9, (s * 8, -7.5, 0.2), M["steel"], 8)
        box("spot", (1.2, 0.8, 0.8), (s * 8, -7.2, 9.2), LIGHTS())
    sign("CONCERT HALL", 0, -8.6, 2.0, 0.6, 0x7a3ac8, M, w=8)
    finalize(os.path.join(OUT, "spec_concert.glb"))


def stadium():
    reset(); M = base_mats(); lot(24, 24, 0xc2bfb6)
    def oval(name, rx, ry, h, z, m, r2s=1.0):
        bpy.ops.mesh.primitive_cylinder_add(radius=1, depth=h, location=(0, 0, z + h / 2), vertices=48)
        o = bpy.context.object; o.name = name; o.scale = (rx, ry, 1); o.data.materials.append(m); return o
    oval("outer", 11.5, 9.5, 7, 0.2, mat("stadw", 0xdfe3e8, 0.5))
    inner = oval("inner", 9.6, 7.6, 9, 1.0, mat("x", 0, 1))
    outer = [o for o in bpy.data.objects if o.name == "outer"][0]
    mod = outer.modifiers.new("cut", "BOOLEAN"); mod.object = inner; mod.operation = "DIFFERENCE"
    bpy.context.view_layer.objects.active = outer; bpy.ops.object.modifier_apply(modifier="cut")
    bpy.data.objects.remove(inner)
    for t in range(3):
        rx, ry = 8.2 + t * 0.55, 6.2 + t * 0.55
        sm = mat("stands%d" % (t % 2), (0x2f6fb5, 0xd8332a)[t % 2], 0.7)
        for i in range(44):
            a = i * math.tau / 44
            x, y = math.cos(a) * rx, math.sin(a) * ry
            tang = math.atan2(math.cos(a) * ry, -math.sin(a) * rx)
            box("stand", (1.5, 0.6, 1.0 + t * 1.2), (x, y, 0.7 + (1.0 + t * 1.2) / 2), sm, rot=(0, 0, tang))
    oval("pitch", 7.8, 5.8, 0.3, 0.2, mat("pitch", 0x4fae4a, 0.9))
    box("line", (0.15, 11, 0.05), (0, 0, 0.55), M["white"])
    bpy.ops.mesh.primitive_torus_add(major_radius=1.6, minor_radius=0.07, location=(0, 0, 0.55))
    bpy.context.object.data.materials.append(M["white"])
    for sx in (-1, 1):
        for sy in (-1, 1):
            cyl("mast", 0.25, 14, (sx * 10.5, sy * 8.5, 0.2), M["steel"], 8)
            box("flood", (2.4, 0.6, 1.4), (sx * 10.2, sy * 8.2, 14.4), LIGHTS(), rot=(0, 0, math.atan2(sy, sx)))
    sign("STADIUM", 0, -10.4, 5.5, 0.8, 0xd8332a, M)
    finalize(os.path.join(OUT, "spec_stadium.glb"))


# ------------------------------------------------------------------ education
def library():
    reset(); M = base_mats(); lot(12, 12, 0xd9d4c8)
    stone = mat("libstone", 0xe8dcc0, 0.7)
    box("body", (10, 7, 6.5), (0, 1.5, 3.45), stone, 0.05)
    columns(4, -3.6, 3.6, -2.6, 0.7, 5.6, 0.35, stone)
    box("entab", (9.4, 1.6, 0.8), (0, -2.0, 6.7), stone)
    pediment(0, -2.0, 7.1, 9.4, 2.0, 1.6, stone)
    box("roof", (10.4, 7.4, 0.4), (0, 1.5, 6.9), mat("libroof", 0x6c5a4a, 0.7))
    windows("left", 0, 1.5, 10, 7, 0.2, 1, 2, M, fh=6, wh=3.0)
    windows("right", 0, 1.5, 10, 7, 0.2, 1, 2, M, fh=6, wh=3.0)
    door("front", 0, 1.5, 10, 7, 0, M, 0x6a3a2a, z0=0.7)
    steps(0, -3.6, 7, 3, M)
    text("sign", "LIBRARY", (0, -2.85, 6.7), 0.6, M["black"])
    tree(-4.8, -4.8, 0.8); tree(4.8, -4.8, 0.8)
    finalize(os.path.join(OUT, "spec_library.glb"))


def college():
    reset(); M = base_mats(); lot(18, 12, 0xd9d4c8)
    br = mat("collbrick", 0xb85a40, 0.9)
    box("body", (16, 7, 7), (0, 1.5, 3.7), br, 0.05)
    flat_roof(0, 1.5, 16, 7, 7.2, M, random.Random(5))
    windows("front", 0, 1.5, 16, 7, 0.2, 2, 6, M, skip=((0, 2), (0, 3)))
    box("tower", (3.4, 3.4, 13), (0, -0.5, 6.7), br, 0.05)
    cyl("clock", 1.1, 0.2, (0, -2.25, 10.5), M["clock"], 24, rot=(math.pi / 2, 0, 0))
    pyramid("spire", 4, 4, 4, (0, -0.5, 13.2), M["roof_green"])
    door("front", 0, -0.5, 3.4, 3.4, 0, M, 0x2f5d7a)
    sign("COLLEGE", 5, -2.2, 6.0, 0.6, 0x7a2f3a, M, w=5)
    tree(-7.6, -4.6, 0.9); tree(7.6, -4.6, 0.9)
    finalize(os.path.join(OUT, "spec_college.glb"))


def univ():
    reset(); M = base_mats(); lot(24, 18, 0x86cf5a)
    stone = mat("unistone", 0xefe6d2, 0.6)
    box("main", (10, 8, 10), (0, 3, 5.2), stone, 0.05)
    columns(5, -3.6, 3.6, -1.5, 0.2, 8.4, 0.38, stone)
    box("entab", (9.6, 1.6, 1.0), (0, -1.0, 9.0), stone)
    pediment(0, -1.0, 9.5, 9.6, 2.2, 1.6, stone)
    cyl("drum", 3.0, 2.0, (0, 3.5, 10.2), stone, 24)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=3.0, location=(0, 3.5, 12.0), segments=24, ring_count=12)
    o = bpy.context.object; o.scale = (1, 1, 0.9); o.data.materials.append(M["roof_green"]); bpy.ops.object.shade_smooth()
    for s in (-1, 1):
        box("wing", (6, 7, 7), (s * 8.2, 3.5, 3.7), stone, 0.05)
        flat_roof(s * 8.2, 3.5, 6, 7, 7.2, M, random.Random(7 + s))
        windows("front", s * 8.2, 3.5, 6, 7, 0.2, 2, 2, M)
    door("front", 0, 3, 10, 8, 0, M, 0x2a4f9e)
    box("walk", (2, 7, 0.1), (0, -5, 0.26), mat("path", 0xd9d3c4, 0.9))
    for x in (-8, -4, 4, 8):
        tree(x, -6.2, 0.9)
    sign("UNIVERSITY", 0, -2.3, 1.2, 0.5, 0x2a4f9e, M, w=6)
    finalize(os.path.join(OUT, "spec_univ.glb"))


def planet():
    reset(); M = base_mats(); lot(18, 18, 0xd9d4c8)
    cyl("drum", 6.5, 4, (0, 1, 0.2), mat("pdrum", 0x3a4a6a, 0.5), 32)
    bpy.ops.mesh.primitive_uv_sphere_add(radius=6.6, location=(0, 1, 4.2), segments=32, ring_count=16)
    o = bpy.context.object; o.data.materials.append(mat("pdome", 0xeef1f4, 0.25, 0.3)); bpy.ops.object.shade_smooth()
    bpy.ops.mesh.primitive_torus_add(major_radius=7.6, minor_radius=0.18, location=(0, 1, 7.5), rotation=(0.35, 0.2, 0))
    bpy.context.object.data.materials.append(M["gold"])
    sphere("planet", 0.8, (6.2, -4.2, 10.4), mat("pplanet", 0xe8a23c, 0.4))
    on_face("glass", "front", 0, 1, 13, 13, 0, 0.2, (5, 0.12, 3.2), M["glass"], 0.04)
    cyl("tpost", 0.25, 2.5, (-6.5, -6.5, 0.2), M["steel"], 8)
    cyl("tele", 0.5, 3.5, (-6.5, -6.5, 2.7), M["white"], 14, rot=(0.7, 0, 0.6))
    sign("PLANETARIUM", 0, -6.2, 4.6, 0.55, 0x3a4a6a, M, w=7.4)
    finalize(os.path.join(OUT, "spec_planet.glb"))


# ------------------------------------------------------------------ transport
def bus_model(x, y, rz=0):
    box("bus", (2.4, 8, 2.6), (x, y, 1.6), mat("busbody", 0x2f8fd8, 0.4), 0.2, rot=(0, 0, rz))
    box("buswin", (2.45, 6.6, 0.8), (x, y + 0.3, 2.1), mat("buswinc", 0x1f3345, 0.1, 0.4), rot=(0, 0, rz))


def busterm():
    reset(); M = base_mats(); lot(18, 12, 0xa9a8a2)
    box("term", (6, 5, 4.5), (-5.5, 2.5, 2.45), M["white"], 0.06)
    windows("front", -5.5, 2.5, 6, 5, 0.2, 1, 3, M)
    box("canopy", (11, 8, 0.4), (3, 0, 5.2), mat("canopy", 0x2f8fd8, 0.4), 0.1)
    for x in (-2, 3, 8):
        for y in (-3, 3):
            cyl("cpost", 0.15, 5, (x, y, 0.2), M["steel"], 8)
    for x in (0.5, 5.5):
        box("platform", (1.5, 9, 0.3), (x - 1.8, 0, 0.35), mat("plat", 0xd8d3c4, 0.9))
        bus_model(x, -0.5)
    sign("BUS TERMINAL", -5.5, -0.2, 5.6, 0.45, 0x2f8fd8, M, w=6)
    finalize(os.path.join(OUT, "spec_busterm.glb"))


def helipad():
    reset(); M = base_mats(); lot(12, 12, 0xa9a8a2)
    box("tower", (8, 8, 9), (0, 0, 4.7), mat("helit", 0xdfe3e8, 0.5), 0.06)
    ribbon("front", 0, 0, 8, 8, 0.2, 3, M, fh=3)
    ribbon("left", 0, 0, 8, 8, 0.2, 3, M, fh=3)
    cyl("pad", 5.2, 0.4, (0, 0, 9.2), mat("padc", 0x3a3d42, 0.8), 32)
    bpy.ops.mesh.primitive_torus_add(major_radius=4.3, minor_radius=0.12, location=(0, 0, 9.65))
    bpy.context.object.data.materials.append(mat("padline", 0xffd25a, 0.5))
    for i in range(8):
        a = i * math.tau / 8
        sphere("padlight", 0.15, (math.cos(a) * 4.9, math.sin(a) * 4.9, 9.7), LIGHTS())
    heli = mat("heli", 0xd8332a, 0.4)
    sphere("hbody", 1.2, (0, 0, 11.0), heli, (1.6, 1, 1))
    box("htail", (4, 0.3, 0.4), (2.8, 0, 11.2), heli)
    box("hfin", (0.6, 0.15, 1.2), (4.7, 0, 11.6), heli)
    box("rotor", (8, 0.3, 0.06), (0, 0, 12.3), M["black"], rot=(0, 0, 0.5))
    box("rotor2", (8, 0.3, 0.06), (0, 0, 12.3), M["black"], rot=(0, 0, -1.07))
    for s in (-1, 1):
        box("skid", (3, 0.12, 0.12), (0, s * 0.8, 9.85), M["black"])
    sign("HELIPORT", 0, -4.2, 3.0, 0.5, 0xd8332a, M, w=5)
    finalize(os.path.join(OUT, "spec_helipad.glb"))


def trainst():
    reset(); M = base_mats(); lot(24, 12, 0xa9a8a2)
    br = mat("stbrick", 0xc8a070, 0.8)
    box("station", (10, 5, 6), (-5.5, -2.5, 3.2), br, 0.05)
    gable(-5.5, -2.5, 6.2, 10, 5, 2.4, 0.5, True, mat("stroof", 0x5a6a7a, 0.6), br)
    windows("front", -5.5, -2.5, 10, 5, 0.2, 1, 4, M, skip=((0, 1),))
    door("front", -5.5, -2.5, 10, 5, -1.25, M, 0x2a4f9e)
    cyl("stclock", 0.8, 0.2, (-5.5, -5.1, 5.0), M["clock"], 20, rot=(math.pi / 2, 0, 0))
    box("platform", (22, 3, 0.6), (0, 2, 0.5), mat("plat", 0xd8d3c4, 0.9))
    for x in (-9, 9):
        box("rail", (22, 0.15, 0.15), (0, 4.5 + (0.7 if x > 0 else -0.7), 0.3), M["steel"])
    for i in range(11):
        box("sleeper", (0.4, 2.2, 0.12), (-10 + i * 2, 4.5, 0.25), mat("sleep", 0x6a4a30, 0.9))
    bpy.ops.mesh.primitive_cylinder_add(radius=3.2, depth=20, location=(2, 3.2, 3.4), rotation=(0, math.pi / 2, 0), vertices=24)
    o = bpy.context.object; o.scale = (1, 1, 0.6); o.data.materials.append(mat("canopyg", 0x9fd0e8, 0.1, 0.3))
    for i in range(3):
        box("car", (6.4, 2.6, 2.8), (-6 + i * 6.8, 4.5, 1.9), mat("train", 0xe8452a if i == 0 else 0xf4f4f4, 0.4), 0.25)
        box("carwin", (5.4, 2.65, 0.8), (-6 + i * 6.8, 4.5, 2.4), mat("trainwin", 0x1f3345, 0.1, 0.4))
    sign("STATION", -5.5, -5.2, 7.2, 0.6, 0x2a4f9e, M)
    finalize(os.path.join(OUT, "spec_trainst.glb"))


# ------------------------------------------------------------------ beach
def beach_lot(W, D):
    box("sand", (W - 0.5, D - 0.5, 0.2), (0, 0, 0.1), mat("sand", 0xe8d8a2, 0.95))


def lifeguard():
    reset(); M = base_mats(); beach_lot(12, 12)
    wood = mat("lgwood", 0xf4f2ea, 0.7); red = mat("lgred", 0xd8332a, 0.5)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box("stilt", (0.3, 0.3, 4), (sx * 1.6, sy * 1.6, 2.2), wood, rot=(sy * 0.08, -sx * 0.08, 0))
    box("deck", (4.4, 4.4, 0.3), (0, 0, 4.3), wood)
    box("hut", (3.2, 3.2, 2.6), (0, 0, 5.75), red, 0.05)
    box("hutwin", (3.25, 3.25, 0.8), (0, 0, 6.0), M["glass"])
    pyramid("hutroof", 4.4, 4.4, 1.4, (0, 0, 7.05), wood)
    box("ramp", (1.2, 5, 0.2), (0, -3.6, 2.2), wood, rot=(math.radians(-48), 0, 0))
    cyl("flagp", 0.06, 3, (2.0, 2.0, 7.0), M["steel"], 8)
    box("flag", (1.0, 0.04, 0.6), (2.5, 2.0, 9.6), red)
    for x, y, c in ((-4, -4, 0xe8a23c), (4, -3.5, 0x2f8fd8)):
        cyl("upole", 0.05, 2.4, (x, y, 0.2), M["steel"], 6)
        cyl("umb", 1.4, 0.6, (x, y, 2.3), mat("umb%x" % c, c, 0.6), 12, r2=0.05)
        box("towel", (0.9, 1.8, 0.03), (x + 1.2, y, 0.25), mat("towel%x" % c, c, 0.8))
    box("buoy", (0.5, 0.2, 0.5), (1.6, -2.3, 3.4), red)
    finalize(os.path.join(OUT, "spec_lifeguard.glb"))


def boardwalk():
    reset(); M = base_mats(); beach_lot(18, 12)
    wood = mat("bwwood", 0xb8864f, 0.85)
    box("deck", (17, 6, 0.4), (0, -1.5, 0.6), wood)
    for i in range(9):
        cyl("pile", 0.2, 0.8, (-8 + i * 2, 1.5, 0.0), wood, 8)
    kiosk = [(0xf2a6c8, "ICE"), (0x8fd0e8, "SURF"), (0xffd25a, "SNACK")]
    for i, (c, lab) in enumerate(kiosk):
        x = -5.5 + i * 5.5
        box("kiosk", (4, 3.2, 2.8), (x, 2.6, 2.2), mat("kio%x" % c, c, 0.6), 0.05)
        box("kroof", (4.6, 3.8, 0.3), (x, 2.6, 3.75), M["white"])
        box("kawn", (4.2, 1.2, 0.1), (x, 0.7, 3.2), mat("kawn%x" % c, c, 0.6), rot=(0.4, 0, 0))
        text("ksign", lab, (x, 0.95, 2.3), 0.55, M["trim"])
    for i in range(5):
        cyl("lamp", 0.07, 3.8, (-8 + i * 4, -4.2, 0.8), M["steel"], 8)
        sphere("lampb", 0.25, (-8 + i * 4, -4.2, 4.7), LIGHTS())
    box("rail", (17, 0.1, 0.1), (0, -4.4, 1.7), M["white"])
    finalize(os.path.join(OUT, "spec_boardwalk.glb"))


def resort():
    reset(); M = base_mats(); beach_lot(18, 18)
    wall = mat("reswall", 0xf6efe0, 0.5)
    box("tower", (12, 6, 18), (0, 4.5, 9.2), wall, 0.06)
    for f in range(5):
        for b in range(5):
            x = -4.8 + b * 2.4
            on_face("bal", "front", 0, 4.5, 12, 6, x, 1.5 + f * 3.4, (2.0, 1.0, 0.15), M["white"], 0.5)
            on_face("balg", "front", 0, 4.5, 12, 6, x, 1.65 + f * 3.4, (2.0, 0.06, 0.8), mat("resglass", 0x8fd0e8, 0.1, 0.3), 1.0)
            on_face("win", "front", 0, 4.5, 12, 6, x, 1.8 + f * 3.4, (1.6, 0.1, 2.0), M["glass"], 0.02)
    box("roofslab", (12.4, 6.4, 0.5), (0, 4.5, 18.45), mat("resroof", 0x2f8fd8, 0.5))
    sign("RESORT", 0, 1.3, 19.5, 0.9, 0x2f8fd8, M)
    box("pooldeck", (12, 7, 0.3), (0, -4.5, 0.35), mat("pdeck", 0xd9cfb8, 0.8))
    box("pool", (8, 4.4, 0.1), (0, -4.5, 0.52), mat("poolw", 0x3ab4e6, 0.05, 0.1))
    for x in (-5, 5):
        cyl("upole", 0.05, 2.4, (x, -7.3, 0.5), M["steel"], 6)
        cyl("umb", 1.3, 0.5, (x, -7.3, 2.6), mat("umbw", 0xffffff, 0.6), 12, r2=0.05)
    palm(-7.5, -6.5, 1.0); palm(7.5, -6.5, 0.9); palm(-7.8, 6.5, 0.8); palm(7.6, 6.8, 1.0)
    finalize(os.path.join(OUT, "spec_resort.glb"))


ALL = dict(thq=thq, depot=depot, vu=vu, port=port, airport=airport, cinema=cinema, bowling=bowling, concert=concert,
           stadium=stadium, library=library, college=college, univ=univ, planet=planet, busterm=busterm, helipad=helipad,
           trainst=trainst, lifeguard=lifeguard, boardwalk=boardwalk, resort=resort)

if __name__ == "__main__":
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for k, fn in ALL.items():
        if not only or k in only:
            try:
                fn()
            except Exception as e:
                import traceback; traceback.print_exc(); print("FAILED", k, e)
