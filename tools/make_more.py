"""Second batch of Blender hero models: cars, houses, stores, factories, utilities, services, parks.
Run:  blender -b -P tools/make_more.py
Conventions as in make_heroes.py (front = -Y, origin = footprint centre, 1 unit = 1 m).
"""
import bpy, math, os, sys, random
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_heroes import (box, cyl, sphere, pyramid, empty, text, finalize, mat, reset, base_mats, OUT, hexc)
from mathutils import Vector

FACES = {"front": ((0, -1), (1, 0)), "back": ((0, 1), (-1, 0)), "right": ((1, 0), (0, 1)), "left": ((-1, 0), (0, -1))}


def on_face(name, face, cx, cy, W, D, t, z, size, m, off=0.0, bevel=0.0):
    n, tg = FACES[face]
    half = D / 2 if face in ("front", "back") else W / 2
    px = cx + n[0] * (half + off) + tg[0] * t
    py = cy + n[1] * (half + off) + tg[1] * t
    w, th, h = size
    sx, sy = (w, th) if face in ("front", "back") else (th, w)
    return box(name, (sx, sy, h), (px, py, z + h / 2), m, bevel)


def windows(face, cx, cy, W, D, z0, floors, bays, M, fh=3.2, ww=1.3, wh=1.7, sill=0.9, skip=()):
    L = W if face in ("front", "back") else D
    for f in range(floors):
        for b in range(bays):
            if (f, b) in skip:
                continue
            t = -L / 2 + (b + 0.5) * L / bays
            z = z0 + f * fh + sill
            on_face("frame", face, cx, cy, W, D, t, z - 0.15, (ww + 0.3, 0.12, wh + 0.3), M["trim"], 0.0)
            on_face("glass", face, cx, cy, W, D, t, z, (ww, 0.1, wh), M["glass"], 0.04)
            on_face("mull", face, cx, cy, W, D, t, z, (0.07, 0.12, wh), M["trim"], 0.05)
            on_face("mullh", face, cx, cy, W, D, t, z + wh / 2, (ww, 0.12, 0.07), M["trim"], 0.05)
            on_face("sill", face, cx, cy, W, D, t, z - 0.28, (ww + 0.5, 0.3, 0.12), M["stone_d"], 0.1)


def ribbon(face, cx, cy, W, D, z0, floors, M, fh=3.2, inset=0.6):
    L = W if face in ("front", "back") else D
    for f in range(floors):
        on_face("ribbon", face, cx, cy, W, D, 0, z0 + f * fh + 0.7, (L - inset * 2, 0.1, fh - 1.1), M["glass"], 0.03)
        on_face("slab", face, cx, cy, W, D, 0, z0 + f * fh, (L + 0.2, 0.2, 0.3), M["trim"], 0.1)


def door(face, cx, cy, W, D, t, M, color, z0=0.2):
    dm = mat("door_%x" % color, color, 0.6)
    on_face("doorframe", face, cx, cy, W, D, t, z0, (2.1, 0.18, 2.7), M["trim"], 0.0)
    on_face("door", face, cx, cy, W, D, t, z0, (1.5, 0.2, 2.4), dm, 0.04)
    on_face("knob", face, cx, cy, W, D, t + 0.45, z0 + 1.1, (0.12, 0.16, 0.12), M["gold"], 0.12)
    on_face("canopy", face, cx, cy, W, D, t, z0 + 2.8, (2.7, 1.2, 0.14), M["trim"], 0.5)


def tree(x, y, s=1.0, col=0x5fae45):
    M = mat("trunk", 0x7a5230, 0.9)
    cyl("trunk", 0.22 * s, 1.8 * s, (x, y, 0.2), M, 7)
    leaf = mat("leaf_%x" % col, col, 0.9)
    for dx, dy, dz, r in ((0, 0, 2.9, 1.35), (0.7, 0.3, 2.3, 0.95), (-0.6, -0.4, 2.2, 0.9)):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=r * s, location=(x + dx * s, y + dy * s, dz * s))
        o = bpy.context.object
        o.name = "leaf"
        o.data.materials.append(leaf)


def bush(x, y, s=1.0, col=0x4f9d3d):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=1, radius=0.7 * s, location=(x, y, 0.55 * s))
    o = bpy.context.object
    o.name = "bush"
    o.scale = (1.2, 1.0, 0.8)
    o.data.materials.append(mat("bush_%x" % col, col, 0.9))


def fence(x0, y0, x1, y1, h=0.85, color=0xf5f1e6):
    M = mat("fence", color, 0.7)
    d = Vector((x1 - x0, y1 - y0, 0))
    L = d.length
    n = max(1, int(L / 0.6))
    ang = math.atan2(d.y, d.x)
    for z in (h * 0.3, h * 0.75):
        box("rail", (L, 0.06, 0.06), ((x0 + x1) / 2, (y0 + y1) / 2, 0.2 + z), M, rot=(0, 0, ang))
    for i in range(n + 1):
        t = i / n
        box("picket", (0.08, 0.08, h), (x0 + d.x * t, y0 + d.y * t, 0.2 + h / 2), M)


def lot(W, D, color=0x86cf5a, name="lot"):
    box(name, (W - 0.5, D - 0.5, 0.2), (0, 0, 0.1), mat("lot_%x" % color, color, 0.95))


def gable(cx, cy, z, W, D, h, over, along_x, M, color_end):
    """Open roof slopes (solidified) + end triangles."""
    hw, hd = W / 2 + (over if along_x else 0.5 * over), D / 2 + (0.5 * over if along_x else over)
    hw = W / 2 + over
    hd = D / 2 + over
    if along_x:
        verts = [(-hw, -hd, 0), (hw, -hd, 0), (hw, 0, h), (-hw, 0, h), (-hw, hd, 0), (hw, hd, 0)]
        faces = [(0, 1, 2, 3), (3, 2, 5, 4)]
    else:
        verts = [(-hw, -hd, 0), (-hw, hd, 0), (0, hd, h), (0, -hd, h), (hw, -hd, 0), (hw, hd, 0)]
        faces = [(1, 0, 3, 2), (2, 3, 4, 5)]
        faces = [(0, 1, 2, 3), (3, 2, 5, 4)]
    me = bpy.data.meshes.new("roof")
    me.from_pydata([(v[0] + cx, v[1] + cy, v[2] + z) for v in verts], [], faces)
    me.update()
    o = bpy.data.objects.new("roof", me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(M)
    mod = o.modifiers.new("s", "SOLIDIFY")
    mod.thickness = 0.22
    mod.offset = -1
    # recompute normals outwards
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.shade_flat()
    # gable end triangles
    iw, idp = W / 2, D / 2
    tm = bpy.data.meshes.new("gend")
    if along_x:
        tv = [(iw, -idp, 0), (iw, idp, 0), (iw, 0, h * (1 - idp / hd) * 0 + h * idp / hd * 0 + h * (1 - (hd - idp) / hd) * 0 + h * idp / hd)]
        tv = [(cx + iw, cy - idp, z), (cx + iw, cy + idp, z), (cx + iw, cy, z + h * idp / hd),
              (cx - iw, cy - idp, z), (cx - iw, cy + idp, z), (cx - iw, cy, z + h * idp / hd)]
        tf = [(0, 1, 2), (3, 5, 4)]
    else:
        tv = [(cx - iw, cy - idp, z), (cx + iw, cy - idp, z), (cx, cy - idp, z + h * iw / hw),
              (cx - iw, cy + idp, z), (cx + iw, cy + idp, z), (cx, cy + idp, z + h * iw / hw)]
        tf = [(0, 2, 1), (3, 4, 5)]
    tm.from_pydata(tv, [], tf)
    tm.update()
    t = bpy.data.objects.new("gend", tm)
    bpy.context.collection.objects.link(t)
    t.data.materials.append(color_end)


def chimney(x, y, z, h=2.6, color=0xa5553f):
    box("chimney", (0.9, 0.9, h), (x, y, z + h / 2), mat("chim", color, 0.9), bevel=0.03)
    box("chimcap", (1.2, 1.2, 0.2), (x, y, z + h + 0.1), mat("chimcap", 0x6e6a64, 0.8))


def balcony(face, cx, cy, W, D, t, z, w=2.4, M=None):
    on_face("bslab", face, cx, cy, W, D, t, z, (w, 1.1, 0.18), M["trim"], 0.55)
    on_face("brail", face, cx, cy, W, D, t, z + 0.18, (w, 0.06, 0.9), M["glass"], 1.05)
    for s in (-1, 1):
        on_face("bpost", face, cx, cy, W, D, t + s * (w / 2 - 0.05), z + 0.18, (0.08, 0.08, 0.95), M["trim"], 1.05)


def flat_roof(cx, cy, W, D, z, M, rng, tank=False):
    box("roofslab", (W + 0.3, D + 0.3, 0.4), (cx, cy, z + 0.2), mat("flatroof", 0x8e8e88, 0.85))
    for sx, sy, w, d in ((0, 1, W + 0.3, 0.25), (0, -1, W + 0.3, 0.25), (1, 0, 0.25, D + 0.3), (-1, 0, 0.25, D + 0.3)):
        box("parapet", (w, d, 0.7), (cx + sx * (W / 2 + 0.05), cy + sy * (D / 2 + 0.05), z + 0.75), M["trim"])
    for _ in range(2 + rng.randint(0, 2)):
        x, y = cx + (rng.random() - 0.5) * (W - 2.5), cy + (rng.random() - 0.5) * (D - 2.5)
        box("ac", (1.1, 1.1, 0.7), (x, y, z + 0.75), M["steel"], bevel=0.04)
        cyl("fan", 0.35, 0.1, (x, y, z + 1.1), mat("fan", 0x6b7178, 0.5), 12)
    if tank:
        x, y = cx + W / 2 - 1.6, cy + D / 2 - 1.6
        for sx in (-0.6, 0.6):
            for sy in (-0.6, 0.6):
                box("tleg", (0.12, 0.12, 1.2), (x + sx, y + sy, z + 1.0), M["wood"])
        cyl("tank", 1.0, 1.6, (x, y, z + 1.6), mat("tank", 0x9b6a45, 0.8), 14)
        cyl("tankroof", 1.1, 0.7, (x, y, z + 3.2), mat("tankroof", 0x5a4632, 0.8), 14, r2=0.0)


PALETTES = [
    dict(wall=0xf4e9d4, roof=0xb5483a, door=0x8a3b2b, brick=0xd9917a),
    dict(wall=0xd3e0ec, roof=0x41607e, door=0x2f5d7a, brick=0xc27458),
]


def wall_m(c):
    return mat("wall_%x" % c, c, 0.85)


# ------------------------------------------------------------------ houses (12x12 lot)
def house(lv, var):
    reset()
    M = base_mats()
    rng = random.Random(lv * 10 + var)
    P = PALETTES[var]
    WM, RM = wall_m(P["wall"]), mat("roof_%x" % P["roof"], P["roof"], 0.75)
    y0 = 0.2
    if lv <= 3:
        lot(12, 12)
    else:
        lot(12, 12, 0x93c46e if lv < 6 else 0xa9a8a2)
    if lv == 1:
        W, D, h = 9, 6, 3.2
        box("body", (W, D, h), (0, -1.5, y0 + h / 2), WM, bevel=0.05)
        gable(0, -1.5, y0 + h, W, D, 2.8, 0.7, True, RM, WM)
        windows("front", 0, -1.5, W, D, y0, 1, 3, M, skip=((0, 1),))
        windows("left", 0, -1.5, W, D, y0, 1, 2, M)
        windows("right", 0, -1.5, W, D, y0, 1, 2, M)
        door("front", 0, -1.5, W, D, 0, M, P["door"])
        chimney(2.8, -2.6, y0 + 2.8)
        box("path", (1.6, 4, 0.12), (0, 3.6, 0.26), mat("path", 0xd9d3c4, 0.9))
        fence(-5.6, 5.4, -1.2, 5.4); fence(1.2, 5.4, 5.6, 5.4)
        bush(-2.4, 2.0); bush(2.4, 2.0, 1, 0xe36c9a); tree(-4.2, -4.6); tree(4.6, 3.2, 0.8)
    elif lv == 2:
        W, D, h = 9, 9, 6.4
        box("body", (W, D, h), (0, -1, y0 + h / 2), WM, bevel=0.05)
        gable(0, -1, y0 + h, W, D, 3.6, 0.8, True, RM, WM)
        windows("front", 0, -1, W, D, y0, 2, 3, M, skip=((0, 1),))
        windows("left", 0, -1, W, D, y0, 2, 3, M); windows("right", 0, -1, W, D, y0, 2, 3, M)
        door("front", 0, -1, W, D, 0, M, P["door"])
        box("garage", (3.2, 3.5, 3.2), (-6.4 + 0.2, -0.5, y0 + 1.6), mat("garage", 0xd7d3cb, 0.85), bevel=0.04)
        box("garroof", (3.6, 3.9, 0.3), (-6.2, -0.5, y0 + 3.3), RM)
        box("garagedoor", (2.6, 0.12, 2.4), (-6.2, -2.3, y0 + 1.2), M["white"])
        chimney(-2.6, -2.5, y0 + 5.6)
        box("path", (1.6, 3.5, 0.12), (0, 4.4, 0.26), mat("path", 0xd9d3c4, 0.9))
        fence(-5.8, 5.6, -1.4, 5.6); fence(1.4, 5.6, 5.8, 5.6)
        tree(4.8, 4.4); tree(-5.2, -5.2, 1.1); bush(-2.6, 3.8); bush(2.6, 3.8, 1.1, 0xe36c9a)
    elif lv == 3:
        box("main", (6, 9, 6.4), (-3, -1.5, y0 + 3.2), WM, bevel=0.05)
        pyramid("hip", 6.0 + 1.6, 9 + 1.6, 3.6, (-3, -1.5, y0 + 6.4), RM, rotz=math.pi / 4)
        box("wing", (6, 6, 3.2), (3, -3, y0 + 1.6), WM, bevel=0.05)
        gable(3, -3, y0 + 3.2, 6, 6, 2.4, 0.6, False, RM, WM)
        windows("front", -3, -1.5, 6, 9, y0, 2, 2, M, skip=((0, 0),))
        windows("front", 3, -3, 6, 6, y0, 1, 2, M, skip=((0, 1),))
        windows("left", -3, -1.5, 6, 9, y0, 2, 3, M)
        door("front", 3, -3, 6, 6, 0.0 + 1.5, M, P["door"])
        balcony("front", -3, -1.5, 6, 9, 0, y0 + 3.4, 4.0, M)
        chimney(-5.2, -4.6, y0 + 5.0)
        box("path", (1.6, 4, 0.12), (4.5, 3.5, 0.26), mat("path", 0xd9d3c4, 0.9))
        fence(-5.8, 5.7, 1.2, 5.7); fence(4.8, 5.7, 5.8, 5.7)
        tree(-5, 4.3, 1.1); tree(5, -5, 1.0); bush(0.6, 1.8); bush(5.2, 0.4, 0.9, 0xe36c9a)
    elif lv == 4:
        W, D, h = 9, 9, 9.6
        BM = wall_m(P["brick"])
        box("body", (W, D, h), (0, -1, y0 + h / 2), BM, bevel=0.05)
        flat_roof(0, -1, W, D, y0 + h, M, rng)
        box("cornice", (W + 0.8, D + 0.8, 0.35), (0, -1, y0 + h - 0.1), M["trim"], bevel=0.05)
        windows("front", 0, -1, W, D, y0, 3, 3, M, skip=((0, 1),))
        windows("left", 0, -1, W, D, y0, 3, 3, M); windows("right", 0, -1, W, D, y0, 3, 3, M)
        door("front", 0, -1, W, D, 0, M, P["door"])
        box("stoop", (W, 1.2, 0.4), (0, -5.7, y0 + 0.2), mat("path", 0xd9d3c4, 0.9))
        balcony("front", 0, -1, W, D, 0, y0 + 3.6, 3.0, M)
        tree(-5, 5); tree(5, 5, 0.9); tree(5.2, -5); bush(-3, 5)
    elif lv == 5:
        W, D, h = 12, 9, 12.8
        BM = wall_m(P["brick"])
        box("body", (W, D, h), (0, -1.5, y0 + h / 2), BM, bevel=0.05)
        flat_roof(0, -1.5, W, D, y0 + h, M, rng, True)
        windows("front", 0, -1.5, W, D, y0, 4, 4, M, skip=((0, 2),))
        windows("left", 0, -1.5, W, D, y0, 4, 3, M); windows("right", 0, -1.5, W, D, y0, 4, 3, M)
        door("front", 0, -1.5, W, D, 1.5, M, P["door"])
        for f in range(1, 4):
            for bx in (-4.5, 4.5):
                balcony("front", 0, -1.5, W, D, bx, y0 + f * 3.2 + 0.1, 2.4, M)
        for i in range(6):
            on_face("awn", "front", 0, -1.5, W, D, -4.5, y0 + 2.9, (3.0, 1.3, 0.12), mat("awn", 0xd24a3a, 0.7), 0.7)
            break
        tree(-5.4, 5.2); tree(5.4, 5.2)
    elif lv == 6:
        box("podium", (12, 11, 3.2), (0, 0, y0 + 1.6), mat("podium", 0xd9d4c8, 0.7), bevel=0.06)
        on_face("shop", "front", 0, 0, 12, 11, 0, y0 + 0.4, (11, 0.12, 2.4), M["glass"], 0.04)
        W, D, h = 9, 9, 19.2
        box("tower", (W, D, h), (0, -0.5, y0 + 3.2 + h / 2), wall_m(0xdfe3e6), bevel=0.05)
        windows("front", 0, -0.5, W, D, y0 + 3.2, 6, 3, M)
        windows("left", 0, -0.5, W, D, y0 + 3.2, 6, 3, M); windows("right", 0, -0.5, W, D, y0 + 3.2, 6, 3, M)
        flat_roof(0, -0.5, W, D, y0 + 3.2 + h, M, rng, True)
        door("front", 0, 0, 12, 11, 0, M, 0x2f5d7a)
        tree(-5.4, 5.5, 1.0); tree(5.4, 5.5, 1.0)
    else:  # 7: glass tower
        box("podium", (12, 12, 3.2), (0, 0, y0 + 1.6), mat("podium2", 0xcfd3d8, 0.6), bevel=0.06)
        on_face("shop", "front", 0, 0, 12, 12, 0, y0 + 0.4, (11, 0.12, 2.4), M["glass"], 0.04)
        box("t1", (9, 9, 28.8), (0, 0, y0 + 3.2 + 14.4), mat("offwall", 0xc9ced4, 0.4, 0.2), bevel=0.04)
        for f in ("front", "back", "left", "right"):
            ribbon(f, 0, 0, 9, 9, y0 + 3.2, 9, M)
        box("t1cap", (9.4, 9.4, 0.4), (0, 0, y0 + 32.2), mat("capgrey", 0x6c7782, 0.5, 0.4))
        box("t2", (6, 6, 6.4), (0, 0, y0 + 32.4 + 3.2), mat("offwall", 0xc9ced4, 0.4, 0.2), bevel=0.04)
        for f in ("front", "back", "left", "right"):
            ribbon(f, 0, 0, 6, 6, y0 + 32.4, 2, M)
        cyl("mast", 0.1, 7.0, (0, 0, y0 + 38.8), M["steel"], 8, r2=0.06)
        sphere("beacon", 0.25, (0, 0, y0 + 45.9), mat("beacon", 0xff3b3b, 0.3, emit=0xff3b3b, emit_strength=6.0))
        door("front", 0, 0, 12, 12, 0, M, 0x333b45)
        tree(-5.5, 5.6, 0.9); tree(5.5, 5.6, 0.9)
    finalize(os.path.join(OUT, f"house{lv}{'ab'[var]}.glb"))


# ------------------------------------------------------------------ stores (18x12 lot)
STORE = {
    "bsup": (0xe8a23c, 0xd97a1a, "BUILDING SUPPLIES"), "hard": (0xc9503f, 0xb53a2a, "HARDWARE"),
    "farm": (0x7cc267, 0x3e8f2c, "FARMER'S MARKET"), "fash": (0xf0a6c8, 0xd6528e, "FASHION"),
    "furn": (0xc89870, 0x8a5a33, "FURNITURE"), "appl": (0x8fbfe8, 0x2f6fb5, "HOME APPLIANCES"),
    "donu": (0xf6c9d8, 0xe0489a, "DONUT SHOP"),
    "gard": (0xc8e6a0, 0x3e8f2c, "GARDENING"), "fast": (0xffe08a, 0xe8452a, "FAST FOOD"),
}


def store(key):
    reset()
    M = base_mats()
    c, s, label = STORE[key]
    rng = random.Random(7)
    lot(18, 12, 0xc2bfb6)
    WM = wall_m(c)
    box("body", (14, 7, 7.0), (0, -2, 0.2 + 3.5), WM, bevel=0.06)
    flat_roof(0, -2, 14, 7, 7.2, M, rng)
    # storefront glass + door + upper windows
    on_face("shopglass", "front", 0, -2, 14, 7, 2.2, 0.55, (8.5, 0.12, 2.5), M["glass"], 0.04)
    for t in (-0.7, 0.7):
        pass
    on_face("shopframe", "front", 0, -2, 14, 7, 2.2, 3.1, (8.8, 0.2, 0.25), M["trim"], 0.02)
    door("front", 0, -2, 14, 7, -4.2, M, s and 0x2f343c)
    windows("front", 0, -2, 14, 7, 3.9, 1, 4, M, sill=0.6, wh=1.8)
    windows("left", 0, -2, 14, 7, 0.2, 2, 2, M); windows("right", 0, -2, 14, 7, 0.2, 2, 2, M)
    # striped awning
    for i in range(9):
        x = -6.2 + i * 1.55
        am = mat("awn_w", 0xffffff, 0.7) if i % 2 else mat("awn_c_%x" % s, s, 0.7)
        bpy.ops.mesh.primitive_cube_add(size=1, location=(x + 0.4, -6.4, 3.45), rotation=(math.radians(18), 0, 0))
        o = bpy.context.object
        o.scale = (1.55, 2.0, 0.1)
        o.data.materials.append(am)
    box("signbd", (11, 0.35, 1.7), (0, -5.85, 5.4), mat("sign_%x" % s, s, 0.6), bevel=0.06)
    text("sign", label, (0, -6.1, 5.4), 0.75 if len(label) > 11 else 1.0, M["trim"])
    # signature props
    if key == "donu":
        bpy.ops.mesh.primitive_torus_add(major_radius=1.6, minor_radius=0.7, location=(5.5, -2, 9.3), rotation=(math.pi / 2, 0, 0))
        t = bpy.context.object; t.name = "bigdonut"; t.data.materials.append(mat("dough", 0xe8b06a, 0.7))
        bpy.ops.mesh.primitive_torus_add(major_radius=1.6, minor_radius=0.45, location=(5.5, -2.15, 9.5), rotation=(math.pi / 2, 0, 0))
        t = bpy.context.object; t.name = "icing"; t.data.materials.append(mat("icing", 0xff6ab0, 0.5))
    if key == "bsup":
        for i in range(6):
            box("plank", (3.4, 0.5, 0.2), (6.0, -4.0 + (i % 2) * 0.2, 0.3 + i * 0.22), mat("planks", 0xd8b078, 0.8))
        for i in range(4):
            cyl("pipe", 0.2, 3.0, (-7.6 + i * 0.5, -4.5, 0.2), M["steel"], 10)
    if key == "hard":
        for i in range(3):
            box("ladder", (0.1, 0.1, 3.0), (7.4 + i * 0.35, -2, 1.7), M["steel"], rot=(0, 0.18, 0))
    if key == "farm":
        for i in range(4):
            box("crate", (1.4, 1.0, 0.8), (-6.8 + i * 1.5, -5.2, 0.6), mat("crate", 0xb8864f, 0.8))
            sphere("veg", 0.45, (-6.8 + i * 1.5, -5.2, 1.3), mat("veg%d" % (i % 3), (0xd8392b, 0x6aa84f, 0xf2a31a)[i % 3], 0.6))
    if key == "fash":
        for i in range(3):
            cyl("manikin", 0.3, 1.4, (-7 + i * 1.2, -4.6, 0.3), mat("mani", 0xe9e4d8, 0.6), 12, r2=0.2)
            sphere("mhead", 0.22, (-7 + i * 1.2, -4.6, 1.95), mat("mani", 0xe9e4d8, 0.6))
    if key == "furn":
        for i in range(2):
            box("sofa", (1.8, 0.8, 0.5), (-7 + i * 2.2, -4.7, 0.5), mat("sofa", 0x8a5a33, 0.9), bevel=0.1)
            box("sofab", (1.8, 0.2, 0.6), (-7 + i * 2.2, -5.0, 0.95), mat("sofa", 0x8a5a33, 0.9), bevel=0.05)
    if key == "gard":
        for i in range(3):
            cyl("pot", 0.45, 0.6, (-7 + i * 1.3, -4.8, 0.2), mat("pot", 0xb8603a, 0.8), 12, r2=0.55)
            sphere("shrub", 0.55, (-7 + i * 1.3, -4.8, 1.2), mat("shrubg", 0x4f9d3d, 0.9))
        cyl("gnome", 0.25, 0.6, (5.8, -4.9, 0.2), mat("gnomeb", 0x2f6fb5, 0.7), 10, r2=0.2)
        cyl("gnomehat", 0.22, 0.5, (5.8, -4.9, 1.0), mat("gnomer", 0xd8332a, 0.6), 10, r2=0.0)
    if key == "fast":
        cyl("sodacup", 1.1, 2.6, (5.5, -2, 7.4), mat("cup", 0xe8452a, 0.5), 20, r2=1.3)
        cyl("lid", 1.35, 0.25, (5.5, -2, 10.0), M["white"], 20)
        cyl("straw", 0.12, 1.8, (5.9, -2, 10.2), mat("strawc", 0xffd25a, 0.5), 8, rot=(0, 0.3, 0))
        for i in range(2):
            box("ftable", (1.2, 1.2, 0.08), (-7 + i * 1.8, -4.8, 1.0), M["white"])
            cyl("fleg", 0.06, 0.8, (-7 + i * 1.8, -4.8, 0.2), M["steel"], 8)
            cyl("umb", 1.2, 0.4, (-7 + i * 1.8, -4.8, 2.4), mat("umbr", 0xe8452a, 0.6), 12, r2=0.05)
    if key == "appl":
        for i in range(3):
            box("fridge", (0.8, 0.8, 1.9), (-7 + i * 1.0, -4.6, 1.2), M["steel"], bevel=0.05)
    box("bench", (1.6, 0.5, 0.1), (6.5, -5.4, 0.7), M["wood"])
    tree(-8.2, 4.6, 0.8); tree(8.2, 4.8, 0.9)
    for sx in (7.8,):
        cyl("lamp", 0.07, 4.8, (sx, -5.4, 0.2), M["steel"], 8)
    finalize(os.path.join(OUT, f"store_{key}.glb"))


# ------------------------------------------------------------------ factories (18x18 lot)
def smoke(name, x, y, z):
    empty("smoke_" + name, (x, y, z))


def chimney_stack(x, y, h=12, M=None):
    cyl("stack", 0.95, h, (x, y, 0.2), mat("stack", 0xb2552f, 0.85), 14, r2=0.75)
    cyl("band", 0.97, 0.7, (x, y, h - 2), mat("white", 0xf0f0f0, 0.7), 14, r2=0.85)
    cyl("band", 0.9, 0.7, (x, y, h - 5), mat("white", 0xf0f0f0, 0.7), 14, r2=0.8)
    smoke("c%d" % int(x * 10), x, y, h + 0.5)


def factory(key, label, rc, extra):
    reset()
    M = base_mats()
    lot(18, 18, 0x9c9b95)
    rawm = mat("raw_%x" % rc, rc, 0.55)
    box("shed", (13, 8, 5.4), (-1.8, 4.5, 0.2 + 2.7), mat("shedwall", 0xdcdfe2, 0.7), bevel=0.05)
    box("band", (13.06, 8.06, 0.9), (-1.8, 4.5, 4.4), rawm)
    for i in range(3):
        bpy.ops.mesh.primitive_cube_add(size=1, location=(-1.8, 4.5 - 2.67 + i * 2.67, 5.9))
        o = bpy.context.object
        o.scale = (13, 2.67, 0.12)
        o.data.materials.append(mat("saw", 0x707880, 0.6, 0.4))
        # sawtooth: slanted slab
        o.rotation_euler = (math.radians(-18), 0, 0)
    for i in range(3):
        box("rolldoor", (2.8, 0.2, 3.2), (-5.4 + i * 3.7, 0.45, 0.2 + 1.6), mat("roll", 0x6c7480, 0.5, 0.4))
        for k in range(5):
            box("rline", (2.8, 0.05, 0.05), (-5.4 + i * 3.7, 0.33, 0.7 + k * 0.6), M["steel"])
    for i in range(5):
        box("hglass", (1.8, 0.12, 0.7), (-6.6 + i * 2.8, 0.45, 3.4), M["glass"])
    on_face("signbd", "front", 0, 0, 0, 0, 0, 0, (0.1, 0.1, 0.1), M["trim"]) if False else None
    box("signbd", (8.0, 0.3, 1.8), (-1.8, 0.2, 7.4), mat("signdark", 0x2b3340, 0.6), bevel=0.05)
    text("sign", label, (-1.8, 0.0, 7.4), 0.9, M["trim"])
    for i in range(4):
        box("crate", (1.4, 1.4, 1.1), (5.5 + (i % 2) * 1.6, -5.5 + (i % 2) * 0.4, 0.2 + 0.55 + (i // 2) * 1.1), rawm, bevel=0.04)
    box("pallet", (3, 5, 0.16), (-6.5, -5, 0.28), mat("pallet", 0xb7b4ac, 0.9))
    extra(M, rawm)
    finalize(os.path.join(OUT, f"fac_{key}.glb"))


def ex_metal(M, rawm):
    chimney_stack(6, 6.5, 13)
    for sx in (-7.5, -1.5):
        box("gpost", (0.5, 0.5, 8), (sx, -3, 4.2), mat("gantry", 0xf2b23a, 0.6))
    box("gbeam", (6.6, 0.6, 0.6), (-4.5, -3, 8.2), mat("gantry", 0xf2b23a, 0.6))
    cyl("hook", 0.05, 3.5, (-4.5, -3, 4.7), M["steel"], 6)
    box("hookb", (0.7, 0.5, 0.7), (-4.5, -3, 4.2), M["steel"])
    for i in range(4):
        box("ingot", (0.8, 3.5, 0.6), (3 + i * 0.9, -5.5, 0.6), M["steel"], bevel=0.08)
    box("furnace", (1.4, 0.15, 0.8), (4, 0.4, 1.8), mat("fire", 0xff7a2a, 0.5, emit=0xff7a2a, emit_strength=2.0))


def ex_wood(M, rawm):
    chimney_stack(6.5, 7, 11)
    lm = mat("log", 0x9a6a3a, 0.9)
    for i in range(12):
        cyl("log", 0.55, 6, (-7.5 + (i % 4) * 1.15, -5.5 + 0 * i, 0.9 + (i // 4) * 0.95), lm, 12, rot=(0, math.pi / 2, 0))
    for i in range(6):
        box("plank", (3.6, 1.4, 0.25), (4.5, -5.5, 0.35 + i * 0.27), mat("planks", 0xd8b078, 0.8))
    cyl("saw", 1.2, 0.15, (-0.5, 0.6, 5.0), M["steel"], 24, rot=(math.pi / 2, 0, 0))


def ex_minerals(M, rawm):
    chimney_stack(7, 7, 10)
    rng = random.Random(3)
    for i in range(7):
        bpy.ops.mesh.primitive_cone_add(vertices=6, radius1=1.1 + rng.random() * 0.8, radius2=0, depth=2 + rng.random() * 3, location=(-6 + rng.random() * 6, -5.5 + rng.random() * 2, 1.7))
        bpy.context.object.data.materials.append(mat("rock", 0x9a8f80, 0.95))
    for i in range(7):
        bpy.ops.mesh.primitive_cone_add(vertices=5, radius1=0.35, radius2=0, depth=1.6 + rng.random() * 1.2, location=(3 + rng.random() * 4, -6 + rng.random() * 2, 1.3))
        bpy.context.object.data.materials.append(mat("crystal", 0xb28be8, 0.2, 0.2, emit=0xb28be8, emit_strength=0.3))
    box("belt", (1.6, 9, 0.4), (5.8, -1, 3.5), mat("belt", 0x3a3a3a, 0.8), rot=(math.radians(25), 0, 0))
    cyl("hopper", 1.4, 1.5, (5.8, -4.5, 0.2), M["steel"], 6, r2=0.6)


def ex_plastic(M, rawm):
    chimney_stack(6.5, 7, 12)
    for i in range(3):
        cyl("tank", 1.9, 5, (-6 + i * 4.2, -5.5, 0.2), mat("tank_w", 0xf2f2f2, 0.5) if i != 1 else rawm, 20)
        cyl("tankcap", 1.9, 0.9, (-6 + i * 4.2, -5.5, 5.2), M["steel"], 20, r2=0.2)
    box("pipe", (14, 0.35, 0.35), (-2, -2.8, 3), M["steel"])
    for i in range(4):
        box("vpipe", (0.3, 0.3, 3), (-8 + i * 4.5, -2.8, 1.7), M["steel"])


def ex_seeds(M, rawm):
    box("barn", (8, 7, 4.4), (-4.2, 4.5, 2.4), mat("barnred", 0xb84a38, 0.85), bevel=0.05)
    gable(-4.2, 4.5, 4.6, 8, 7, 3.2, 0.5, True, mat("barnroof", 0x5a4a44, 0.8), mat("barnred", 0xb84a38, 0.85))
    box("barndoor", (3, 0.2, 3.2), (-4.2, 0.95, 1.8), M["white"])
    cyl("silo", 1.5, 9, (5.5, 5, 0.2), mat("siloc", 0xe9e4d4, 0.6, 0.2), 20)
    sphere("silodome", 1.5, (5.5, 5, 9.2), M["steel"], (1, 1, 0.7))
    for r in range(5):
        box("crop", (9, 0.4, 0.35), (-3.5, -3.0 - r * 1.15, 0.45), mat("crop", 0x58b24a, 0.9))
    box("shed", (0.1, 0.1, 0.1), (0, 0, -5), M["trim"])


def ex_textiles(M, rawm):
    chimney_stack(7, 7.5, 11)
    cols = [0xe58bc4, 0x6aa8e5, 0xf2c230, 0x8bd16a]
    for i in range(8):
        cyl("bolt", 0.65, 2.4, (-7 + (i % 4) * 1.5, -5.5, 0.9 + (i // 4) * 1.3), mat("bolt%d" % (i % 4), cols[i % 4], 0.8), 14, rot=(math.pi / 2, 0, 0))
    for i in range(3):
        cyl("vat", 1.0, 1.2, (4 + i * 2.2, -5.5, 0.2), mat("vat%d" % i, cols[i], 0.4), 14)


def ex_sugar(M, rawm):
    chimney_stack(7, 7.5, 10)
    for i in range(2):
        cyl("silo", 1.6, 10, (-6 + i * 4, -5, 0.2), M["white"], 20)
        cyl("silostripe", 1.62, 1.4, (-6 + i * 4, -5, 6.2), rawm, 20)
        sphere("silodome", 1.6, (-6 + i * 4, -5, 10.2), rawm, (1, 1, 0.7))
    for i in range(5):
        cyl("cane", 0.15, 3.0, (4 + i * 0.4, -5, 0.4), mat("cane", 0x9acd5a, 0.7), 8, rot=(0, math.radians(75), 0))


def ex_glass(M, rawm):
    chimney_stack(-7.5, 7.5, 12)
    box("glassbld", (7, 4, 5.2), (5.3, -2, 2.8), mat("glassw", 0xbfeaff, 0.1, 0.3), bevel=0.05)
    cyl("furnace", 1.2, 6, (-6, -5, 0.2), mat("kiln", 0xd8d3c8, 0.8), 16)
    sphere("glow", 0.9, (-6, -6.1, 4), mat("kilnglow", 0xff9a3a, 0.4, emit=0xff9a3a, emit_strength=2.5), (1, 0.3, 1))
    for i in range(4):
        box("sheet", (2, 0.15, 2.6), (2 + i * 1.5, -5, 1.5), M["glass"], rot=(0, math.radians(8), 0))


def ex_chemicals(M, rawm):
    chimney_stack(7, 7.5, 13)
    for i in range(3):
        bpy.ops.mesh.primitive_uv_sphere_add(radius=1.8, location=(-5.5 + i * 3.6, -5.5, 3.4), segments=24, ring_count=16)
        o = bpy.context.object; o.name = "tank"; o.data.materials.append(M["steel"]); bpy.ops.object.shade_smooth()
        for s in (-1, 1):
            box("leg", (0.25, 0.25, 2.2), (-5.5 + i * 3.6 + s * 1.1, -5.5, 1.3), mat("leg", 0x777f88, 0.6))
    box("rack", (14, 0.3, 0.3), (-2, -2.8, 5.5), mat("leg", 0x777f88, 0.6))
    cyl("flare", 0.2, 9, (5.5, -5.5, 0.2), M["steel"], 8)
    sphere("flame", 0.5, (5.5, -5.5, 9.5), mat("flame", 0xff7a1a, 0.4, emit=0xff7a1a, emit_strength=4.0), (0.7, 0.7, 1.3))
    box("hazard", (3, 0.1, 0.6), (4, 0.4, 1.4), mat("hazard", 0xf2c230, 0.6))


def ex_feed(M, rawm):
    for i in range(3):
        cyl("silo", 1.3, 8, (-6 + i * 3.4, -5.5, 0.2), mat("feedsilo", 0xd8c58a, 0.6), 18)
        cyl("silocap", 1.4, 1.1, (-6 + i * 3.4, -5.5, 8.2), mat("feedcap", 0x8d8272, 0.6), 18, r2=0.1)
    for i in range(5):
        cyl("hay", 0.8, 1.2, (4 + (i % 3) * 1.8, -5.5, 0.9 + (i // 3) * 1.4), rawm, 14, rot=(math.pi / 2, 0, 0))


FACTORIES = [
    ("metal", "METAL FACTORY", 0x9aa8b8, ex_metal), ("wood", "WOOD FACTORY", 0xa9743f, ex_wood),
    ("minerals", "MINERAL QUARRY", 0xb79be0, ex_minerals), ("plastic", "PLASTICS", 0xe8584b, ex_plastic),
    ("seeds", "SEED FARM", 0x6dbb4c, ex_seeds), ("textiles", "TEXTILE MILL", 0xe58bc4, ex_textiles),
    ("sugar", "SUGAR MILL", 0xf4a3c7, ex_sugar), ("glass", "GLASS WORKS", 0x7cd0e8, ex_glass),
    ("chemicals", "CHEMICAL PLANT", 0x59d27a, ex_chemicals), ("feed", "FEED MILL", 0xe5c14a, ex_feed),
]


# ------------------------------------------------------------------ utilities
def wind():
    reset(); M = base_mats()
    lot(6, 6, 0x86cf5a)
    cyl("pole", 0.5, 21, (0, 0, 0.2), mat("towerw", 0xf0f2f4, 0.4), 16, r2=0.28)
    box("nacelle", (1.2, 2.6, 1.2), (0, -0.1, 21.4), mat("nacelle", 0xe8ebee, 0.4), bevel=0.15)
    hub = empty("spin_rotor", (0, -1.5, 21.4))
    sphere("hub", 0.55, (0, -1.5, 21.4), mat("blade", 0xf8f8f8, 0.35), (1, 1, 1)).parent = hub
    bm = mat("blade", 0xf8f8f8, 0.35)
    for k in range(3):
        a = k * math.tau / 3
        bpy.ops.mesh.primitive_cone_add(vertices=4, radius1=0.35, radius2=0.08, depth=9.0, location=(math.sin(a) * 4.6 * -1, -1.6, 21.4 + math.cos(a) * 4.6), rotation=(0, a, 0))
        o = bpy.context.object; o.name = "blade"; o.scale = (1, 0.25, 1); o.data.materials.append(bm); o.parent = hub
        o.matrix_parent_inverse = hub.matrix_world.inverted()
    bush(2, 2)
    finalize(os.path.join(OUT, "util_wind.glb"))


def coal():
    reset(); M = base_mats()
    lot(18, 18, 0xa9a8a2)
    box("boiler", (8, 7, 6), (-3, 4, 3.2), mat("boilerw", 0xb6b0a4, 0.8), bevel=0.06)
    box("boilerroof", (8.4, 7.4, 0.4), (-3, 4, 6.4), mat("boilerr", 0x6c6a64, 0.8))
    for x in (4, 7.5):
        cyl("cool", 3.2, 6, (x, 5.5, 0.2), mat("coolw", 0xd9d6cf, 0.85), 28, r2=2.3)
        cyl("cool2", 2.3, 6, (x, 5.5, 6.2), mat("coolw", 0xd9d6cf, 0.85), 28, r2=2.9)
        smoke("cool%d" % int(x), x, 5.5, 12.4)
    cyl("stack", 1.0, 15, (-6.5, 6, 0.2), mat("stackc", 0x8a4a38, 0.85), 14, r2=0.8)
    cyl("stackband", 1.0, 0.8, (-6.5, 6, 12), M["white"], 14, r2=0.95)
    smoke("stack", -6.5, 6, 15.5)
    for i in range(4):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=1.7, location=(-5 + i * 2.6, -5.5, 0.8))
        o = bpy.context.object; o.scale = (1.3, 1.0, 0.7); o.data.materials.append(mat("coal", 0x2b2b2e, 0.6))
    box("conv", (10, 0.5, 0.4), (-1, -2.5, 3.5), M["steel"])
    finalize(os.path.join(OUT, "util_coal.glb"))


def solar():
    reset(); M = base_mats()
    lot(18, 12, 0xa9a8a2)
    pm = mat("panel", 0x1f3e6b, 0.15, 0.5)
    for r in range(3):
        for c in range(5):
            bpy.ops.mesh.primitive_cube_add(size=1, location=(-7 + c * 3.5, -3.5 + r * 4.4, 1.9), rotation=(math.radians(-32), 0, 0))
            o = bpy.context.object; o.scale = (2.8, 3.2, 0.1); o.data.materials.append(pm)
            for k in range(3):
                box("cell", (0.04, 3.0, 0.12), (-7 + c * 3.5 - 0.9 + k * 0.9, -3.5 + r * 4.4, 1.92), M["steel"], rot=(math.radians(-32), 0, 0))
            box("post", (0.18, 0.18, 1.7), (-7 + c * 3.5, -3.5 + r * 4.4 + 0.6, 0.9), M["steel"])
    box("inverter", (3, 2.4, 2.4), (7.5, 4.5, 1.4), M["white"], bevel=0.08)
    finalize(os.path.join(OUT, "util_solar.glb"))


def wtower():
    reset(); M = base_mats()
    lot(12, 12, 0xa9a8a2)
    for sx in (-1, 1):
        for sy in (-1, 1):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.18, depth=11.5, location=(sx * 1.7, sy * 1.7, 6), vertices=8)
            bpy.context.object.data.materials.append(M["steel"])
    for z in (3.5, 7):
        box("brace", (3.6, 0.15, 0.15), (0, 1.7, z), M["steel"]); box("brace", (3.6, 0.15, 0.15), (0, -1.7, z), M["steel"])
        box("brace", (0.15, 3.6, 0.15), (1.7, 0, z), M["steel"]); box("brace", (0.15, 3.6, 0.15), (-1.7, 0, z), M["steel"])
    cyl("tank", 3.4, 4.2, (0, 0, 11.8), mat("watertank", 0x5aa9e6, 0.4, 0.2), 28)
    cyl("tankb", 3.45, 0.3, (0, 0, 13.4), M["steel"], 28); cyl("tankb", 3.45, 0.3, (0, 0, 14.4), M["steel"], 28)
    cyl("tankroof", 3.6, 1.8, (0, 0, 16.0), mat("tankcap", 0x3a6f9e, 0.5), 28, r2=0.2)
    box("pump", (3, 2.4, 2.4), (-4, 3, 1.4), M["white"], bevel=0.08)
    finalize(os.path.join(OUT, "util_wtower.glb"))


def wplant():
    reset(); M = base_mats()
    lot(18, 18, 0xa9a8a2)
    for i in range(2):
        cyl("basin", 4, 2.6, (-4.5 + i * 8.5, 4.5, 0.2), mat("basinw", 0xd8dde2, 0.7), 32)
        cyl("water", 3.7, 0.1, (-4.5 + i * 8.5, 4.5, 2.7), mat("pool", 0x3aa6e0, 0.1, 0.1), 32)
    box("plant", (8, 5, 4.2), (-2, -5, 2.3), mat("plantw", 0xe6e9ec, 0.7), bevel=0.06)
    box("plantr", (8.3, 5.3, 0.3), (-2, -5, 4.5), mat("plantr", 0x607a92, 0.6))
    windows("front", -2, -5, 8, 5, 0.2, 1, 3, M)
    cyl("tower", 1.3, 9, (6, -5.5, 0.2), mat("watertank", 0x5aa9e6, 0.4, 0.2), 20)
    sphere("towerdome", 1.3, (6, -5.5, 9.2), mat("watertank", 0x5aa9e6, 0.4, 0.2), (1, 1, 0.6))
    cyl("pipe", 0.35, 9, (-2, -0.5, 1.5), M["steel"], 12, rot=(0, math.pi / 2, 0))
    finalize(os.path.join(OUT, "util_wplant.glb"))


def sewage(big):
    reset(); M = base_mats()
    W = 18 if big else 12
    lot(W, W, 0xa9a8a2)
    R = 4.4 if big else 3.4
    n = 2 if big else 1
    for i in range(n):
        x = -4.6 + i * 9.2 if big else -2
        cyl("tank", R, 1.5, (x, 3, 0.2), mat("tankc", 0xb9c0b2, 0.8), 32)
        cyl("liquid", R - 0.3, 0.1, (x, 3, 1.55), mat("sludge", 0x6b8b4a, 0.2), 32)
        arm = empty("spin_arm_%d" % i, (x, 3, 2.0))
        b = box("arm", (R * 1.9, 0.3, 0.12), (x, 3, 2.0), M["steel"]); b.parent = arm
        b.matrix_parent_inverse = arm.matrix_world.inverted()
        box("bridge", (0.3, 0.3, 0.4), (x, 3, 1.8), M["steel"])
    bx, by = (-3, -5.5) if big else (1, -3)
    box("bld", (5, 3.5, 3), (bx, by, 1.7), mat("sewbld", 0xdbd5c8, 0.8), bevel=0.05)
    box("bldr", (5.3, 3.8, 0.3), (bx, by, 3.35), mat("sewroof", 0x6b7c5a, 0.8))
    finalize(os.path.join(OUT, "util_sewplant.glb" if big else "util_sewage.glb"))


def dump():
    reset(); M = base_mats()
    lot(12, 12, 0xa38f6b)
    rng = random.Random(4)
    for i in range(5):
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=2.2 + rng.random() * 1.2, location=(-3 + rng.random() * 6, -3 + rng.random() * 5, 0.6))
        o = bpy.context.object; o.scale = (1.2, 1.2, 0.7); o.data.materials.append(mat("junk%d" % (i % 3), (0x6a5a48, 0x5a5a50, 0x74664f)[i % 3], 0.95))
    for i in range(10):
        box("trash", (0.6, 0.6, 0.5), (-4 + rng.random() * 8, -3 + rng.random() * 6, 1.5 + rng.random() * 1.5), mat("t%d" % (i % 4), (0xd33333, 0x3399dd, 0xdddd33, 0x33aa33)[i % 4], 0.8), rot=(0, 0, rng.random()))
    fence(-5.5, 5.5, 5.5, 5.5, 1.4, 0x8a8f94)
    box("truck", (2.2, 3.5, 2), (3.5, 3.6, 1.2), mat("trashtruck", 0x3a8f4a, 0.6), bevel=0.1)
    finalize(os.path.join(OUT, "util_dump.glb"))


def recycle():
    reset(); M = base_mats()
    lot(18, 18, 0xa9a8a2)
    box("hall", (10, 6, 4.5), (-2, 4, 2.45), mat("recw", 0xcfe6c8, 0.7), bevel=0.06)
    box("hallroof", (10.4, 6.4, 0.5), (-2, 4, 4.9), mat("recr", 0x3a8f4a, 0.7))
    for i in range(4):
        box("bin", (2.4, 2.2, 1.8), (-6.5 + i * 3, -5, 1.1), mat("bin%d" % i, (0x3a8f4a, 0x2f6fb5, 0xe8a23c, 0xcfd3d8)[i], 0.7), bevel=0.06)
    cyl("silo", 1.2, 7, (6.5, 3, 0.2), mat("silog", 0x3a8f4a, 0.6), 16)
    text("sign", "RECYCLE", (-2, 0.9, 3.6), 0.9, M["trim"])
    finalize(os.path.join(OUT, "util_recycle.glb"))


# ------------------------------------------------------------------ services
def police():
    reset(); M = base_mats(); lot(12, 12, 0xc2bfb6)
    box("body", (10, 7, 7), (0, 1.5, 0.2 + 3.5), mat("polw", 0xe3ebf6, 0.7), bevel=0.06)
    box("stripe", (10.06, 7.06, 0.9), (0, 1.5, 3.3), mat("polblue", 0x2a4f9e, 0.6))
    flat_roof(0, 1.5, 10, 7, 7.2, M, random.Random(2))
    windows("front", 0, 1.5, 10, 7, 4.0, 1, 4, M, sill=0.5); windows("front", 0, 1.5, 10, 7, 0.2, 1, 4, M, skip=((0, 1), (0, 2)))
    windows("left", 0, 1.5, 10, 7, 0.2, 2, 2, M); windows("right", 0, 1.5, 10, 7, 0.2, 2, 2, M)
    door("front", 0, 1.5, 10, 7, 0, M, 0x2a4f9e)
    box("signbd", (5.5, 0.3, 1.2), (0, -2.1, 8.4), mat("polblue", 0x2a4f9e, 0.6), bevel=0.05)
    text("sign", "POLICE", (0, -2.3, 8.4), 0.8, M["trim"])
    box("sirenr", (0.7, 0.4, 0.5), (-0.6, 1.5, 8.4), mat("sirenr", 0xff3030, 0.3, emit=0xff3030, emit_strength=2.0))
    box("sirenb", (0.7, 0.4, 0.5), (0.6, 1.5, 8.4), mat("sirenb", 0x3060ff, 0.3, emit=0x3060ff, emit_strength=2.0))
    cyl("pole", 0.08, 5, (5.3, -4.8, 0.2), M["steel"], 8); box("flag", (1.3, 0.04, 0.9), (6.0, -4.8, 4.5), mat("flagb", 0x2a4f9e, 0.8))
    tree(-5.2, -5.0, 0.8)
    finalize(os.path.join(OUT, "svc_police.glb"))


def clinic():
    reset(); M = base_mats(); lot(12, 12, 0xc2bfb6)
    box("body", (10, 7, 10.4), (0, 1.5, 0.2 + 5.2), mat("clinicw", 0xf4f7f8, 0.7), bevel=0.06)
    flat_roof(0, 1.5, 10, 7, 10.6, M, random.Random(5))
    windows("front", 0, 1.5, 10, 7, 0.2, 3, 4, M, skip=((0, 1), (0, 2)))
    windows("left", 0, 1.5, 10, 7, 0.2, 3, 2, M); windows("right", 0, 1.5, 10, 7, 0.2, 3, 2, M)
    door("front", 0, 1.5, 10, 7, 0, M, 0x3a8fd0)
    cm = mat("cross", 0xd8332a, 0.5)
    on_face("crossv", "front", 0, 1.5, 10, 7, 0, 7.2, (0.8, 0.2, 2.8), cm, 0.1)
    on_face("crossh", "front", 0, 1.5, 10, 7, 0, 8.2, (2.8, 0.2, 0.8), cm, 0.1)
    cyl("helipad", 2.4, 0.2, (0, 1.5, 11.0), mat("pad", 0x555d66, 0.7), 28)
    box("h1", (0.3, 1.6, 0.05), (-0.5, 1.5, 11.25), M["white"]); box("h2", (0.3, 1.6, 0.05), (0.5, 1.5, 11.25), M["white"]); box("h3", (1.3, 0.3, 0.05), (0, 1.5, 11.25), M["white"])
    box("amb", (2.0, 4.6, 2.0), (-3.5, -4.0, 1.3), M["white"], bevel=0.15)
    box("ambstripe", (2.02, 4.62, 0.4), (-3.5, -4.0, 1.4), cm)
    tree(5.0, -5.0, 0.8)
    finalize(os.path.join(OUT, "svc_clinic.glb"))


def school():
    reset(); M = base_mats(); lot(18, 12, 0xc2bfb6)
    ym = wall_m(0xf0c75a)
    box("body", (14, 6, 7), (0, 1.5, 0.2 + 3.5), ym, bevel=0.06)
    flat_roof(0, 1.5, 14, 6, 7.2, M, random.Random(9))
    windows("front", 0, 1.5, 14, 6, 0.2, 2, 5, M, skip=((0, 2),)); windows("front", 0, 1.5, 14, 6, 3.4, 1, 5, M, sill=0.1) if False else None
    windows("left", 0, 1.5, 14, 6, 0.2, 2, 2, M); windows("right", 0, 1.5, 14, 6, 0.2, 2, 2, M)
    box("entry", (3.8, 3.4, 10.4), (0, -1.0, 5.4), mat("entryw", 0xe8bd48, 0.7), bevel=0.06)
    gable(0, -1.0, 10.6, 3.8, 3.4, 2.4, 0.4, False, mat("schr", 0x8a3f4a, 0.7), mat("entryw", 0xe8bd48, 0.7))
    door("front", 0, -1.0, 3.8, 3.4, 0, M, 0x2f5d7a)
    cyl("clock", 1.0, 0.2, (0, -2.75, 8.0), M["clock"], 24, rot=(math.pi / 2, 0, 0))
    box("signbd", (5, 0.3, 1.1), (0, -2.9, 5.6), mat("schblue", 0x2f6fb5, 0.6), bevel=0.05)
    text("sign", "SCHOOL", (0, -3.1, 5.6), 0.7, M["trim"])
    cyl("pole", 0.07, 5, (7.3, -4.5, 0.2), M["steel"], 8); box("flag", (1.3, 0.04, 0.9), (8.0, -4.5, 4.5), mat("flagr", 0xe0483a, 0.8))
    box("bus", (2.4, 5, 2.4), (-5.5, -4.2, 1.5), mat("busy", 0xf5c518, 0.5), bevel=0.15)
    box("swing", (2.4, 0.15, 0.15), (5.5, -4.5, 3.0), mat("swingr", 0xd8332a, 0.6))
    for sx in (-1.2, 1.2):
        box("swpost", (0.15, 0.15, 2.8), (5.5 + sx, -4.5, 1.6), mat("swingr", 0xd8332a, 0.6))
    tree(-8, 4.5, 0.9)
    finalize(os.path.join(OUT, "svc_school.glb"))


# ------------------------------------------------------------------ parks
def park1():
    reset(); M = base_mats(); lot(6, 6, 0x7fd05a)
    box("path", (1.2, 4.6, 0.1), (0, 0, 0.25), mat("path", 0xe0d6bd, 0.9))
    tree(-1.4, -1.2, 0.9); tree(1.5, 1.4, 0.8); bush(-1.4, 1.5, 0.9, 0xe36c9a)
    box("bench", (1.6, 0.5, 0.1), (1.2, -1.2, 0.65), M["wood"]); box("benchb", (1.6, 0.08, 0.45), (1.2, -1.42, 0.9), M["wood"])
    finalize(os.path.join(OUT, "park_pocket.glb"))


def park2():
    reset(); M = base_mats(); lot(12, 12, 0x7fd05a)
    cyl("pondrim", 3.4, 0.35, (0, 0, 0.2), mat("pondrim", 0xcfc9b8, 0.9), 28)
    cyl("pond", 3.0, 0.1, (0, 0, 0.5), mat("pondw", 0x4aa6d9, 0.1, 0.1), 28)
    box("pathx", (1.4, 11, 0.1), (0, 0, 0.25), mat("path", 0xe0d6bd, 0.9)); box("pathy", (11, 1.4, 0.1), (0, 0, 0.25), mat("path", 0xe0d6bd, 0.9))
    for x, y in ((-4.5, -4.5), (4.5, -4.5), (-4.5, 4.5), (4.8, 4.2)):
        tree(x, y, 1.1)
    for y, r in ((4.4, 0), (-4.4, math.pi)):
        box("bench", (1.6, 0.5, 0.1), (0, y, 0.65), M["wood"], rot=(0, 0, r)); box("benchb", (1.6, 0.08, 0.45), (0, y + (0.22 if r == 0 else -0.22), 0.9), M["wood"])
    cyl("lamp", 0.07, 4.2, (4.5, 0, 0.2), M["steel"], 8); sphere("lampb", 0.25, (4.5, 0, 4.4), mat("lampg", 0xfff0c0, 0.3, emit=0xfff0c0, emit_strength=1.0))
    for i in range(5):
        bush(-3 + i * 1.5, 5.3, 0.7, (0xe36c9a, 0xf2c230, 0xd8392b)[i % 3])
    finalize(os.path.join(OUT, "park_city.glb"))


def playground():
    reset(); M = base_mats(); lot(12, 12, 0x7fd05a)
    box("sand", (10, 10, 0.12), (0, 0, 0.26), mat("sand", 0xe8c27a, 0.95))
    rm, bm, ym = mat("pr", 0xd8332a, 0.5), mat("pb", 0x2f6fb5, 0.5), mat("py", 0xf2c230, 0.5)
    box("tower", (2.6, 2.6, 0.2), (-3, -2, 2.6), ym);
    for sx in (-1, 1):
        for sy in (-1, 1):
            box("tp", (0.2, 0.2, 2.6), (-3 + sx * 1.2, -2 + sy * 1.2, 1.5), rm)
    pyramid("towerroof", 3.4, 3.4, 1.4, (-3, -2, 3.0), rm)
    bpy.ops.mesh.primitive_cube_add(size=1, location=(-3, 1.0, 1.7), rotation=(math.radians(-38), 0, 0)); o = bpy.context.object; o.scale = (1.2, 3.8, 0.12); o.data.materials.append(bm)
    for sx in (-1, 1):
        box("swp", (0.15, 0.15, 3.4), (3 + sx * 1.3, -2.5, 1.9), bm, rot=(0, sx * 0.2, 0))
    box("swb", (3.0, 0.12, 0.12), (3, -2.5, 3.5), bm)
    for sx in (-0.6, 0.6):
        box("swseat", (0.5, 0.3, 0.08), (3 + sx, -2.5, 1.0), rm); box("chain", (0.03, 0.03, 2.5), (3 + sx, -2.5, 2.3), M["steel"])
    cyl("carousel", 1.6, 0.4, (3.2, 2.8, 0.4), mat("pg", 0x6aa84f, 0.6), 16)
    box("rail", (0.15, 0.15, 1.2), (3.2, 2.8, 1.0), rm)
    tree(-4.8, 4.5); tree(5.2, 5); box("bench", (1.6, 0.5, 0.1), (-1, 5, 0.65), M["wood"])
    finalize(os.path.join(OUT, "park_play.glb"))


def plaza():
    reset(); M = base_mats(); lot(18, 18, 0xe8dfc9)
    cyl("outer", 5.4, 1.0, (0, 0, 0.2), mat("stonef", 0xd8d2c0, 0.8), 36)
    cyl("water", 4.9, 0.1, (0, 0, 1.15), mat("fw", 0x4ab4e6, 0.05, 0.1), 36)
    cyl("col", 1.2, 2.4, (0, 0, 1.2), mat("stonef2", 0xe6e1d2, 0.8), 16, r2=0.9)
    cyl("bowl", 2.3, 0.5, (0, 0, 3.4), mat("stonef2", 0xe6e1d2, 0.8), 24, r2=1.2)
    cyl("jet", 0.3, 3.4, (0, 0, 3.9), mat("jet", 0x9fd8f2, 0.1, emit=0x9fd8f2, emit_strength=0.3), 10, r2=0.05)
    for i in range(8):
        a = i * math.tau / 8
        cyl("jet2", 0.12, 1.8, (math.cos(a) * 3.2, math.sin(a) * 3.2, 1.2), mat("jet", 0x9fd8f2, 0.1), 8, r2=0.03)
    for i in range(4):
        a = i * math.pi / 2 + 0.78
        tree(math.cos(a) * 7.4, math.sin(a) * 7.4, 1.1)
        box("bench", (1.6, 0.5, 0.1), (math.cos(a + 0.78) * 6.8, math.sin(a + 0.78) * 6.8, 0.65), M["wood"], rot=(0, 0, a + 0.78 + math.pi / 2))
    finalize(os.path.join(OUT, "park_plaza.glb"))


# ------------------------------------------------------------------ cars
def trap(name, z0, z1, yc0, l0, w0, yc1, l1, w1, m):
    """Hexahedron: bottom rect (centre yc0, length l0, width w0), top rect (yc1, l1, w1). y is length axis, +y = rear."""
    v = []
    for z, yc, l, w in ((z0, yc0, l0, w0), (z1, yc1, l1, w1)):
        v += [(-w / 2, yc - l / 2, z), (w / 2, yc - l / 2, z), (w / 2, yc + l / 2, z), (-w / 2, yc + l / 2, z)]
    f = [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    me = bpy.data.meshes.new(name)
    me.from_pydata(v, [], f)
    me.update()
    o = bpy.data.objects.new(name, me)
    bpy.context.collection.objects.link(o)
    o.data.materials.append(m)
    return o


def wheels(zs, W, r=0.36, wd=0.28):
    tire, rim = mat("tire", 0x15171a, 0.9), mat("rim", 0xc9ced4, 0.3, 0.9)
    for y in zs:
        for s in (-1, 1):
            cyl("tire", r, wd, (s * (W / 2 - 0.05), y, r - wd / 2 * 0 - 0.0 + 0.0 - r + r), tire, 20, rot=(0, math.pi / 2, 0)) if False else None
            bpy.ops.mesh.primitive_cylinder_add(radius=r, depth=wd, location=(s * (W / 2 - 0.12), y, r), rotation=(0, math.pi / 2, 0), vertices=20)
            o = bpy.context.object; o.name = "tire"; o.data.materials.append(tire); bpy.ops.object.shade_smooth()
            bpy.ops.mesh.primitive_cylinder_add(radius=r * 0.6, depth=wd + 0.04, location=(s * (W / 2 - 0.12), y, r), rotation=(0, math.pi / 2, 0), vertices=12)
            o = bpy.context.object; o.name = "rim"; o.data.materials.append(rim)


def car_lights(front_y, rear_y, w, z):
    hl = mat("headlight", 0xfff2c0, 0.2, emit=0xfff2c0, emit_strength=0.0)
    tl = mat("taillight", 0xff2020, 0.3, emit=0xff2020, emit_strength=0.4)
    for s in (-1, 1):
        box("hl", (0.42, 0.1, 0.2), (s * w, front_y, z), hl, bevel=0.03)
        box("tl", (0.42, 0.1, 0.2), (s * w, rear_y, z), tl, bevel=0.03)


def car(kind):
    reset(); M = base_mats()
    paint = mat("paint", 0xffffff, 0.3, 0.35)
    dark = mat("trimdark", 0x1d2229, 0.6)
    glass = mat("carglass", 0x1f3345, 0.05, 0.4)
    if kind in ("sedan", "taxi", "police", "hatch"):
        L, W = (3.8, 1.8) if kind == "hatch" else (4.4, 1.9)
        box("body", (W, L, 0.68), (0, 0, 0.3 + 0.34), paint, bevel=0.14)
        # bumpers + grille
        box("fbump", (W + 0.04, 0.3, 0.32), (0, -L / 2 + 0.05, 0.42), dark, bevel=0.08)
        box("rbump", (W + 0.04, 0.3, 0.32), (0, L / 2 - 0.05, 0.42), dark, bevel=0.08)
        box("grille", (0.9, 0.08, 0.2), (0, -L / 2 - 0.03, 0.7), dark, bevel=0.02)
        cl = 2.0 if kind == "hatch" else 2.2
        off = 0.35 if kind != "hatch" else 0.45
        trap("glass", 0.95, 1.52, off, cl + 0.9, W - 0.2, off, cl - 0.6 + (0.4 if kind == "hatch" else 0), W - 0.5, glass)
        trap("roof", 1.5, 1.58, off, cl - 0.55 + (0.4 if kind == "hatch" else 0), W - 0.5, off, cl - 0.55 + (0.4 if kind == "hatch" else 0), W - 0.5, paint)
        for s in (-1, 1):
            box("pillar", (0.06, 0.08, 0.55), (s * (W / 2 - 0.2), off + 0.1, 1.22), paint)
            box("mirror", (0.22, 0.12, 0.14), (s * (W / 2 + 0.08), -0.55, 1.0), paint, bevel=0.03)
            box("doorline", (0.02, 0.03, 0.5), (s * (W / 2 + 0.01), -0.4, 0.75), dark)
            box("doorline", (0.02, 0.03, 0.5), (s * (W / 2 + 0.01), 0.55, 0.75), dark)
        wheels((-L / 2 + 0.95, L / 2 - 0.95), W, 0.36)
        car_lights(-L / 2 - 0.02, L / 2 + 0.02, W / 2 - 0.35, 0.78)
        box("plate", (0.5, 0.04, 0.14), (0, L / 2 + 0.07, 0.5), M["white"])
        if kind == "taxi":
            box("taxisign", (0.7, 0.3, 0.22), (0, off, 1.7), mat("taxisign", 0xffe27a, 0.4, emit=0xffe27a, emit_strength=0.8), bevel=0.04)
            for i in range(9):
                box("chk", (0.02, 0.14, 0.14), (-(W / 2 + 0.015), -1.8 + i * 0.45, 0.62), M["white"] if i % 2 else dark)
                box("chk", (0.02, 0.14, 0.14), ((W / 2 + 0.015), -1.8 + i * 0.45, 0.62), M["white"] if i % 2 else dark)
        if kind == "police":
            wm = mat("polwhite", 0xf4f4f4, 0.4)
            box("doorw", (W + 0.03, 1.9, 0.42), (0, 0.15, 0.62), wm, bevel=0.03)
            box("bar", (1.1, 0.3, 0.12), (0, off, 1.68), dark)
            box("lr", (0.5, 0.28, 0.16), (-0.3, off, 1.76), mat("sirenr", 0xff3030, 0.3, emit=0xff3030, emit_strength=2.0), bevel=0.03)
            box("lb", (0.5, 0.28, 0.16), (0.3, off, 1.76), mat("sirenb", 0x3060ff, 0.3, emit=0x3060ff, emit_strength=2.0), bevel=0.03)
    elif kind == "van":
        L, W = 4.8, 2.0
        box("body", (W, L, 1.5), (0, 0, 0.3 + 0.75), paint, bevel=0.18)
        trap("glass", 1.2, 1.7, -L / 2 + 0.7, 1.3, W - 0.08, -L / 2 + 0.95, 0.9, W - 0.3, glass)
        box("stripe", (W + 0.03, L - 0.3, 0.14), (0, 0.1, 1.0), M["white"])
        for s in (-1, 1):
            box("slide", (0.02, 0.03, 1.2), (s * (W / 2 + 0.01), 0.3, 1.0), dark)
            box("mirror", (0.22, 0.12, 0.16), (s * (W / 2 + 0.1), -1.5, 1.35), paint, bevel=0.03)
        box("fbump", (W + 0.04, 0.3, 0.32), (0, -L / 2 + 0.05, 0.42), dark, bevel=0.08)
        box("rbump", (W + 0.04, 0.3, 0.32), (0, L / 2 - 0.05, 0.42), dark, bevel=0.08)
        wheels((-L / 2 + 1.1, L / 2 - 1.1), W, 0.38)
        car_lights(-L / 2 - 0.02, L / 2 + 0.02, W / 2 - 0.35, 0.85)
    elif kind == "truck":
        L, W = 6.8, 2.1
        box("chassis", (W - 0.3, L, 0.3), (0, 0, 0.6), dark)
        box("cab", (W, 1.9, 1.5), (0, -2.45, 0.3 + 0.9), paint, bevel=0.15)
        trap("glass", 1.2, 1.9, -2.7, 1.0, W - 0.1, -2.5, 0.6, W - 0.35, glass)
        box("cargo", (W + 0.1, 4.8, 2.1), (0, 0.9, 0.95 + 1.05), mat("cargo", 0xeeeeee, 0.6), bevel=0.05)
        for i in range(5):
            box("rib", (W + 0.14, 0.06, 2.1), (0, -1.3 + i * 0.95, 2.0), M["steel"])
        box("fbump", (W + 0.04, 0.3, 0.3), (0, -L / 2 + 0.02, 0.5), dark, bevel=0.08)
        wheels((-2.6, 0.1, 2.5), W, 0.45)
        car_lights(-L / 2 - 0.02, L / 2 + 0.02, W / 2 - 0.35, 0.9)
    else:  # bus
        L, W = 10.0, 2.5
        box("body", (W, L, 2.6), (0, 0, 0.4 + 1.3), paint, bevel=0.2)
        for s in (-1, 1):
            box("winband", (0.06, L - 2.2, 0.95), (s * (W / 2 + 0.02), 0.3, 1.9), glass, bevel=0.03)
            box("door", (0.06, 1.2, 1.9), (s * (W / 2 + 0.02), -3.7, 1.35), glass)
        box("windshield", (W - 0.3, 0.08, 1.2), (0, -L / 2 - 0.02, 1.9), glass, bevel=0.03)
        box("dest", (1.6, 0.06, 0.3), (0, -L / 2 - 0.03, 2.75), mat("dest", 0xffb300, 0.4, emit=0xffb300, emit_strength=1.0))
        box("stripe", (W + 0.03, L, 0.18), (0, 0, 1.2), M["white"])
        box("ac", (1.6, 2.4, 0.4), (0, 0.5, 3.1), M["steel"], bevel=0.05)
        box("fbump", (W + 0.04, 0.3, 0.4), (0, -L / 2 + 0.05, 0.55), dark, bevel=0.08)
        box("rbump", (W + 0.04, 0.3, 0.4), (0, L / 2 - 0.05, 0.55), dark, bevel=0.08)
        wheels((-L / 2 + 1.6, L / 2 - 1.6), W, 0.5, 0.3)
        car_lights(-L / 2 - 0.02, L / 2 + 0.02, W / 2 - 0.4, 0.9)
    finalize(os.path.join(OUT, f"car_{kind}.glb"))


if __name__ == "__main__":
    only = [a for a in sys.argv[sys.argv.index("--") + 1:]] if "--" in sys.argv else []
    want = lambda g: not only or g in only
    if want("cars"):
        for k in ("sedan", "hatch", "taxi", "police", "van", "truck", "bus"):
            car(k)
    if want("houses"):
        for lv in range(1, 8):
            for v in (0, 1):
                house(lv, v)
    if want("stores"):
        for k in STORE:
            store(k)
    if want("factories"):
        for key, label, rc, ex in FACTORIES:
            factory(key, label, rc, ex)
    if want("utils"):
        wind(); coal(); solar(); wtower(); wplant(); sewage(False); sewage(True); dump(); recycle()
    if want("services"):
        police(); clinic(); school()
    if want("parks"):
        park1(); park2(); playground(); plaza()
