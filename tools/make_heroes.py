"""Build hero models in Blender and export them as GLB for the game.

Run:  blender -b -P tools/make_heroes.py
Conventions: 1 unit = 1 metre. Origin = footprint centre on the ground.
Building front faces Blender -Y (becomes +Z in the game).
Animated parts are empties named spin_* (rotate about their local Y axis in Blender);
wheel gondolas are children named gond_*.
"""
import bpy, bmesh, math, os, sys
from mathutils import Vector

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "public", "models")
os.makedirs(OUT, exist_ok=True)


def hexc(h, a=1.0):
    r, g, b = ((h >> 16) & 255) / 255, ((h >> 8) & 255) / 255, (h & 255) / 255
    f = lambda c: c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
    return (f(r), f(g), f(b), a)


MATS = {}


def mat(name, color, rough=0.7, metal=0.0, emit=None, emit_strength=0.0):
    if name in MATS:
        return MATS[name]
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = hexc(color)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if emit is not None:
        b.inputs["Emission Color"].default_value = hexc(emit)
        b.inputs["Emission Strength"].default_value = emit_strength
    MATS[name] = m
    return m


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    MATS.clear()


def link(o, parent=None):
    if parent:
        o.parent = parent
    return o


def box(name, size, loc, m, bevel=0.0, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cube_add(size=1, location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.scale = size
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m)
    if bevel:
        mod = o.modifiers.new("b", "BEVEL")
        mod.width = bevel
        mod.segments = 2
        mod.limit_method = "ANGLE"
    return link(o, parent)


def cyl(name, r, h, loc, m, verts=24, r2=None, parent=None, rot=(0, 0, 0)):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=r, radius2=(r if r2 is None else r2), depth=h,
                                    location=(loc[0], loc[1], loc[2] + h / 2), rotation=rot)
    o = bpy.context.object
    o.name = name
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return link(o, parent)


def sphere(name, r, loc, m, scale=(1, 1, 1), parent=None):
    bpy.ops.mesh.primitive_uv_sphere_add(radius=r, location=loc, segments=20, ring_count=12)
    o = bpy.context.object
    o.name = name
    o.scale = scale
    o.data.materials.append(m)
    bpy.ops.object.shade_smooth()
    return link(o, parent)


def pyramid(name, w, d, h, loc, m, verts=4, rotz=math.pi / 4, parent=None):
    bpy.ops.mesh.primitive_cone_add(vertices=verts, radius1=1, radius2=0, depth=h, location=(loc[0], loc[1], loc[2] + h / 2),
                                    rotation=(0, 0, rotz))
    o = bpy.context.object
    o.name = name
    o.scale = (w / math.sqrt(2), d / math.sqrt(2), 1)
    bpy.ops.object.transform_apply(scale=True)
    o.data.materials.append(m)
    return link(o, parent)


def empty(name, loc=(0, 0, 0), parent=None):
    o = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(o)
    o.location = loc
    return link(o, parent)


def text(name, s, loc, size, m, rot=(math.pi / 2, 0, 0), depth=0.08):
    bpy.ops.object.text_add(location=loc, rotation=rot)
    o = bpy.context.object
    o.name = name
    o.data.body = s
    o.data.size = size
    o.data.extrude = depth
    o.data.align_x = "CENTER"
    o.data.align_y = "CENTER"
    bpy.ops.object.convert(target="MESH")
    o = bpy.context.object
    o.data.materials.append(m)
    return o


def finalize(path, merge=True):
    """Apply modifiers, merge static meshes per material, export GLB."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in list(bpy.data.objects):
        if o.type == "MESH":
            bpy.context.view_layer.objects.active = o
            for mod in list(o.modifiers):
                try:
                    bpy.ops.object.modifier_apply(modifier=mod.name)
                except Exception as e:
                    print("modifier fail", o.name, e)
    if merge:
        groups = {}
        for o in bpy.data.objects:
            if o.type != "MESH" or o.parent is not None:
                continue
            key = o.data.materials[0].name if o.data.materials else "none"
            groups.setdefault(key, []).append(o)
        for key, objs in groups.items():
            if len(objs) < 2:
                continue
            bpy.ops.object.select_all(action="DESELECT")
            for o in objs:
                o.select_set(True)
            bpy.context.view_layer.objects.active = objs[0]
            bpy.ops.object.join()
            bpy.context.object.name = "static_" + key
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(filepath=path, export_format="GLB", export_apply=True, export_yup=True,
                              export_cameras=False, export_lights=False, export_extras=True)
    print("exported", path)


# ------------------------------------------------------------------ shared materials
def base_mats():
    return dict(
        stone=mat("stone", 0xd8cfb8, 0.85),
        stone_d=mat("stone_dark", 0xa89c82, 0.9),
        roof_green=mat("copper", 0x4f9a87, 0.45, 0.5),
        gold=mat("gold", 0xe3b84a, 0.3, 0.9),
        clock=mat("clockface", 0xf7f1dc, 0.5),
        black=mat("black", 0x1d1d1f, 0.6),
        wood=mat("wood", 0x8a5a33, 0.8),
        white=mat("white", 0xf6f4ee, 0.6),
        red=mat("red", 0xd8392b, 0.5),
        grass=mat("grass", 0x86cf5a, 0.9),
        pave=mat("pave", 0xc2bfb6, 0.9),
        steel=mat("steel", 0xcfd5dc, 0.35, 0.8),
        glass=mat("glass_lit", 0x3d6f9c, 0.08, 0.3, emit=0xffd98a, emit_strength=0.0),
        brick=mat("brick", 0xc86f55, 0.9),
        trim=mat("trim", 0xfbfaf5, 0.6),
    )


# ------------------------------------------------------------------ clock tower (2x2 tiles = 12x12)
def clock_tower():
    reset()
    M = base_mats()
    box("plinth", (11, 11, 0.5), (0, 0, 0.25), M["pave"])
    for i, s in enumerate((9.5, 8.4, 7.4)):
        box(f"step{i}", (s, s, 0.4), (0, 0, 0.7 + i * 0.4), M["stone_d"], bevel=0.06)
    base = 1.9
    # main shaft with corner pilasters
    box("shaft", (5.2, 5.2, 14), (0, 0, base + 7), M["stone"], bevel=0.05)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box("pilaster", (0.9, 0.9, 14.4), (sx * 2.55, sy * 2.55, base + 7.2), M["stone_d"], bevel=0.08)
    # arched windows on the shaft (dark inset + arch top)
    for z in (base + 4.5, base + 10):
        for side in range(4):
            a = side * math.pi / 2
            dx, dy = math.sin(a), -math.cos(a)
            loc = (dx * 2.62, dy * 2.62, z)
            box("win", (1.1, 0.25, 2.2) if side % 2 == 0 else (0.25, 1.1, 2.2), loc, M["black"])
            cyl("winarch", 0.55, 0.25, (loc[0], loc[1], z + 1.1), M["black"], 16, rot=(math.pi / 2, 0, 0) if side % 2 == 0 else (0, math.pi / 2, 0))
    # entrance
    box("door", (1.8, 0.3, 2.8), (0, -2.65, base + 1.4), M["wood"], bevel=0.05)
    box("doorframe", (2.4, 0.2, 3.3), (0, -2.62, base + 1.65), M["trim"])
    # cornice bands
    box("cornice1", (6.2, 6.2, 0.5), (0, 0, base + 14.2), M["stone_d"], bevel=0.08)
    box("cornice2", (5.8, 5.8, 0.35), (0, 0, base + 5.2), M["stone_d"], bevel=0.05)
    # clock stage
    cz = base + 14.45
    box("clockbox", (5.6, 5.6, 5.6), (0, 0, cz + 2.8), M["stone"], bevel=0.08)
    for side in range(4):
        a = side * math.pi / 2
        dx, dy = math.sin(a), -math.cos(a)
        rot = (math.pi / 2, 0, a)
        cyl("face_rim", 2.15, 0.2, (dx * 2.85, dy * 2.85, cz + 2.9), M["gold"], 40, rot=(math.pi / 2, 0, a))
        cyl("face", 1.95, 0.24, (dx * 2.88, dy * 2.88, cz + 2.9), M["clock"], 40, rot=(math.pi / 2, 0, a))
        for h in range(12):
            ha = h / 12 * math.tau
            lx = 1.62 * math.sin(ha)
            lz = 1.62 * math.cos(ha)
            px = dx * 3.02 + (lx * math.cos(a))
            py = dy * 3.02 + (lx * math.sin(a))
            big = h % 3 == 0
            box("tick", (0.16 if big else 0.09, 0.05, 0.34 if big else 0.2), (px, py, cz + 2.9 + lz), M["black"], rot=(0, ha * 0 + 0, a))
        # hands
        hand_loc = (dx * 3.05, dy * 3.05, cz + 2.9)
        box("hand_h", (0.14, 0.05, 1.0), (hand_loc[0] + 0.25 * math.cos(a), hand_loc[1] + 0.25 * math.sin(a), hand_loc[2] + 0.25), M["black"], rot=(0, 0.0, a))
        box("hand_m", (0.1, 0.05, 1.5), (hand_loc[0], hand_loc[1], hand_loc[2] + 0.6), M["black"], rot=(0, 0.0, a))
    # belfry: pillars + bell
    bz = cz + 5.8
    box("belfloor", (6.0, 6.0, 0.4), (0, 0, bz + 0.2), M["stone_d"], bevel=0.05)
    for sx in (-1, 1):
        for sy in (-1, 1):
            box("pillar", (0.6, 0.6, 2.6), (sx * 2.2, sy * 2.2, bz + 1.7), M["stone"], bevel=0.05)
    sphere("bell", 0.9, (0, 0, bz + 1.6), M["gold"], (1, 1, 1.15))
    box("belroof", (6.4, 6.4, 0.4), (0, 0, bz + 3.2), M["stone_d"], bevel=0.06)
    # spire roof + dormers + finial
    pyramid("spire", 6.2, 6.2, 8.5, (0, 0, bz + 3.4), M["roof_green"])
    for side in range(4):
        a = side * math.pi / 2
        dx, dy = math.sin(a), -math.cos(a)
        box("dormer", (1.0, 1.0, 1.3), (dx * 1.6, dy * 1.6, bz + 4.6), M["stone"], bevel=0.04)
        pyramid("dormer_roof", 1.5, 1.5, 0.9, (dx * 1.6, dy * 1.6, bz + 5.25), M["roof_green"])
    cyl("finial", 0.07, 3.0, (0, 0, bz + 11.8), M["gold"], 8)
    sphere("finial_ball", 0.3, (0, 0, bz + 11.9), M["gold"])
    # little garden corners
    for sx in (-1, 1):
        for sy in (-1, 1):
            box("planter", (1.6, 1.6, 0.5), (sx * 4.2, sy * 4.2, 0.75), M["stone_d"], bevel=0.06)
            sphere("shrub", 0.85, (sx * 4.2, sy * 4.2, 1.35), mat("shrub", 0x4f9d3d, 0.9))
    finalize(os.path.join(OUT, "clock.glb"))


# ------------------------------------------------------------------ ferris wheel (4x4 = 24x24)
def ferris_wheel():
    reset()
    M = base_mats()
    box("plaza", (22, 14, 0.5), (0, 0, 0.25), M["pave"])
    hub_z, R = 17.0, 13.0
    # A-frame supports at both sides (x = +-2.6)
    for sx in (-1, 1):
        for sy in (-1, 1):
            top = Vector((sx * 2.6, 0, hub_z))
            foot = Vector((sx * 2.6, sy * 6.5, 0.5))
            mid = (top + foot) / 2
            d = top - foot
            L = d.length
            bpy.ops.mesh.primitive_cylinder_add(radius=0.28, depth=L, location=mid, vertices=10)
            o = bpy.context.object
            o.name = "leg"
            o.rotation_mode = "QUATERNION"
            o.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
            o.data.materials.append(M["red"])
            bpy.ops.object.shade_smooth()
        box("footing", (0.9, 3.0, 0.5), (sx * 2.6, 0, 0.5), M["stone_d"], bevel=0.05)
        box("crossbar", (0.3, 8, 0.3), (sx * 2.6, 0, 5.5), M["red"])
    cyl("axle", 0.5, 6.4, (0, -3.2, hub_z), M["steel"], 16, rot=(math.pi / 2, 0, 0))
    # rotating wheel group
    wheel = empty("spin_wheel", (0, 0, hub_z))
    wm = mat("wheelwhite", 0xf4f4f4, 0.4, 0.3)
    glow = mat("lights", 0xfff3c2, 0.3, emit=0xfff3c2, emit_strength=0.0)
    for y in (-1.5, 1.5):
        bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=0.22, major_segments=64, minor_segments=8,
                                         location=(0, y, hub_z), rotation=(math.pi / 2, 0, 0))
        t = bpy.context.object
        t.name = "rim"
        t.data.materials.append(wm)
        t.parent = wheel
        t.matrix_parent_inverse = wheel.matrix_world.inverted()
        bpy.ops.object.shade_smooth()
        bpy.ops.mesh.primitive_torus_add(major_radius=R * 0.55, minor_radius=0.15, major_segments=48, minor_segments=8,
                                         location=(0, y, hub_z), rotation=(math.pi / 2, 0, 0))
        t2 = bpy.context.object
        t2.name = "rim_in"
        t2.data.materials.append(wm)
        t2.parent = wheel
        t2.matrix_parent_inverse = wheel.matrix_world.inverted()
    n = 16
    for i in range(n):
        a = i / n * math.tau
        for y in (-1.5, 1.5):
            L = R
            end = Vector((math.sin(a) * R, y, hub_z + math.cos(a) * R))
            ctr = Vector((0, y, hub_z))
            mid = (end + ctr) / 2
            d = end - ctr
            bpy.ops.mesh.primitive_cylinder_add(radius=0.07, depth=d.length, location=mid, vertices=6)
            s = bpy.context.object
            s.name = "spoke"
            s.rotation_mode = "QUATERNION"
            s.rotation_quaternion = Vector((0, 0, 1)).rotation_difference(d.normalized())
            s.data.materials.append(wm)
            s.parent = wheel
            s.matrix_parent_inverse = wheel.matrix_world.inverted()
        # little lights on the rim
        sphere("bulb", 0.16, (math.sin(a) * R, -1.75, hub_z + math.cos(a) * R), glow).parent = wheel
    cols = [0xe84a5f, 0xf2c230, 0x2f9edc, 0x6aa84f]
    for i in range(n):
        a = (i + 0.5) / n * math.tau
        px, pz = math.sin(a) * R, hub_z + math.cos(a) * R
        g = empty(f"gond_{i}", (px, 0, pz), wheel)
        g.matrix_parent_inverse = wheel.matrix_world.inverted()
        gm = mat(f"gond{i % 4}", cols[i % 4], 0.45)
        # hanger bar and cabin below the pivot
        for y in (-1.5, 1.5):
            bpy.ops.mesh.primitive_cylinder_add(radius=0.05, depth=1.0, location=(px, y, pz - 0.5), vertices=6)
            h = bpy.context.object
            h.name = "hanger"
            h.data.materials.append(wm)
            h.parent = g
            h.matrix_parent_inverse = g.matrix_world.inverted()
        cab = box("cabin", (2.2, 3.0, 1.7), (px, 0, pz - 1.85), gm, bevel=0.12, parent=g)
        cab.matrix_parent_inverse = g.matrix_world.inverted()
        roof = box("cabroof", (2.5, 3.3, 0.18), (px, 0, pz - 0.95), M["white"], bevel=0.05, parent=g)
        roof.matrix_parent_inverse = g.matrix_world.inverted()
        win = box("cabglass", (2.25, 2.4, 0.7), (px, 0, pz - 1.6), M["glass"], parent=g)
        win.matrix_parent_inverse = g.matrix_world.inverted()
    # ticket booth
    box("booth", (3.2, 2.6, 2.6), (7, -4.5, 1.8), M["white"], bevel=0.1)
    box("boothroof", (3.8, 3.2, 0.3), (7, -4.5, 3.25), M["red"], bevel=0.06)
    for i in range(6):
        box("stripe", (0.5, 0.05, 0.9), (5.9 + i * 0.44, -5.82, 2.0), M["red"] if i % 2 else M["white"])
    finalize(os.path.join(OUT, "wheel.glb"), merge=True)


# ------------------------------------------------------------------ windmill (3x3 = 18x18)
def windmill():
    reset()
    M = base_mats()
    box("lawn", (16.5, 16.5, 0.3), (0, 0, 0.15), M["grass"])
    cyl("base", 4.6, 1.4, (0, 0, 0.3), M["stone_d"], 8)
    # tapered octagonal tower
    cyl("tower", 3.8, 9.5, (0, 0, 1.6), mat("plaster", 0xf1ead6, 0.85), 8, r2=2.5)
    for z in (4.0, 8.0):
        cyl("band", 3.2 - (z - 1.6) * 0.14, 0.35, (0, 0, z), M["wood"], 8)
    # door and windows (front = -Y)
    box("door", (1.4, 0.3, 2.4), (0, -3.7, 2.8), M["wood"], bevel=0.06)
    box("doorframe", (1.9, 0.2, 2.8), (0, -3.66, 3.0), M["trim"])
    for z, s in ((6.0, 1.0), (8.4, 0.8)):
        box("win", (s, 0.25, s * 1.3), (0, -3.0 + (z - 6) * 0.15, z), M["glass"])
        box("winframe", (s + 0.3, 0.18, s * 1.3 + 0.3), (0, -3.05 + (z - 6) * 0.15, z), M["trim"])
    # cap
    cyl("cap_rim", 2.8, 0.5, (0, 0, 10.9), M["wood"], 8, r2=2.8)
    pyramid("cap", 5.6, 5.6, 3.2, (0, 0, 11.4), mat("thatch", 0x8a3f4a, 0.7), verts=8, rotz=math.pi / 8)
    sphere("cap_ball", 0.3, (0, 0, 14.7), M["gold"])
    # rotating blades (axis along Y toward the viewer)
    hub = empty("spin_blades", (0, -3.6, 11.2))
    sphere("hub", 0.6, (0, -3.6, 11.2), M["wood"]).parent = hub
    for k in range(4):
        a = k * math.pi / 2
        arm = empty(f"arm{k}", (0, -3.6, 11.2), hub)
        arm.rotation_euler = (0, a, 0)
        L = 9.0
        # spar
        s = box("spar", (0.22, 0.22, L), (0, -3.6, 11.2 + L / 2 + 0.5), M["wood"], parent=arm)
        s.matrix_parent_inverse = arm.matrix_world.inverted()
        # lattice sail
        sail = box("sail", (1.8, 0.1, L * 0.75), (0.95, -3.75, 11.2 + L * 0.5 + 0.9), mat("sail", 0xf4efe0, 0.9), parent=arm)
        sail.matrix_parent_inverse = arm.matrix_world.inverted()
        for j in range(6):
            rb = box("rib", (1.9, 0.14, 0.1), (0.95, -3.8, 11.2 + 1.8 + j * 1.15), M["wood"], parent=arm)
            rb.matrix_parent_inverse = arm.matrix_world.inverted()
    # wheat field + sacks + fence
    for i in range(7):
        box("furrow", (6.5, 0.45, 0.35), (-3.0, -6.2 + i * 0.9, 0.5), mat("wheat", 0xe5c14a, 0.9))
    for i in range(3):
        sphere("sack", 0.55, (4.8 + i * 0.7, -5.2 + (i % 2) * 0.4, 0.8), mat("sack", 0xcdb98a, 0.95), (1, 0.8, 1.1))
    for i in range(10):
        box("post", (0.14, 0.14, 1.0), (-7.6 + i * 1.6, -7.7, 0.8), M["wood"])
    box("rail", (16, 0.1, 0.1), (0, -7.7, 1.1), M["wood"])
    finalize(os.path.join(OUT, "mill.glb"))


# ------------------------------------------------------------------ skyscraper (level 8 house, lot 12x12)
def skyscraper():
    reset()
    M = base_mats()
    box("lot", (11.5, 11.5, 0.2), (0, 0, 0.1), mat("conc", 0xa9a8a2, 0.9))
    # podium with glass entrance
    box("podium", (11, 11, 4.4), (0, 0, 2.4), mat("podium", 0xcfd3d8, 0.6), bevel=0.1)
    box("lobby", (8.4, 0.4, 3.0), (0, -5.55, 2.1), M["glass"])
    box("canopy", (9.5, 2.2, 0.28), (0, -6.2, 3.8), M["steel"], bevel=0.05)
    for sx in (-4.2, 4.2):
        cyl("column", 0.18, 3.6, (sx, -7.1, 0.2), M["steel"], 10)
    # tower stages
    stages = [(9.0, 42, 4.6), (7.4, 14, 4.6 + 42), (5.6, 8, 4.6 + 56)]
    for i, (w, h, z) in enumerate(stages):
        box(f"core{i}", (w, w, h), (0, 0, z + h / 2), M["glass"], bevel=0.05)
        # floor slabs every 3.5 m as thin white bands
        n = int(h / 3.5)
        for f in range(n + 1):
            box("slab", (w + 0.18, w + 0.18, 0.22), (0, 0, z + f * 3.5), M["trim"])
        # vertical mullions
        step = 1.5
        k = int(w / step)
        for m in range(k + 1):
            off = -w / 2 + m * (w / k)
            for side in (-1, 1):
                box("mull", (0.1, 0.1, h), (off, side * (w / 2 + 0.05), z + h / 2), M["steel"])
                box("mull", (0.1, 0.1, h), (side * (w / 2 + 0.05), off, z + h / 2), M["steel"])
        box(f"cap{i}", (w + 0.4, w + 0.4, 0.5), (0, 0, z + h + 0.25), mat("capgrey", 0x6c7782, 0.5, 0.4), bevel=0.05)
    top = 4.6 + 56 + 8 + 0.5
    pyramid("crown", 5.4, 5.4, 6.0, (0, 0, top), M["steel"], rotz=math.pi / 4)
    cyl("mast", 0.12, 10.0, (0, 0, top + 6.0), M["steel"], 8, r2=0.05)
    sphere("beacon", 0.35, (0, 0, top + 16.0), mat("beacon", 0xff3b3b, 0.3, emit=0xff3b3b, emit_strength=6.0))
    # rooftop plant on the first setback
    box("plant", (2.4, 2.4, 1.6), (2.0, 2.0, 4.6 + 42 + 0.7), mat("plant", 0xb7c0c8, 0.5, 0.5))
    # street trees
    for sx in (-4.8, 4.8):
        cyl("trunk", 0.18, 1.8, (sx, -5.4, 0.2), M["wood"], 8)
        sphere("crown_t", 1.1, (sx, -5.4, 2.6), mat("treeleaf", 0x5fae45, 0.9))
    finalize(os.path.join(OUT, "skyscraper.glb"))


# ------------------------------------------------------------------ fire station (2x2 = 12x12)
def fire_station():
    reset()
    M = base_mats()
    box("lot", (11.5, 11.5, 0.2), (0, 0, 0.1), M["pave"])
    redbrick = mat("redbrick", 0xb53a2c, 0.9)
    box("body", (10, 7, 7.2), (-0.5, 1.5, 3.8), redbrick, bevel=0.08)
    box("base_band", (10.2, 7.2, 0.6), (-0.5, 1.5, 0.5), M["stone_d"])
    box("roofline", (10.6, 7.6, 0.5), (-0.5, 1.5, 7.55), M["trim"], bevel=0.05)
    box("roof", (10, 7, 0.4), (-0.5, 1.5, 7.9), mat("flatroof", 0x6c7782, 0.8))
    # three arched garage doors on the front (-Y)
    for i in range(3):
        x = -3.5 + i * 3.1
        box("bay", (2.7, 0.3, 3.4), (x, -2.1, 2.1), M["white"], bevel=0.05)
        cyl("bayarch", 1.35, 0.12, (x, -2.2, 3.8), M["white"], 24, rot=(math.pi / 2, 0, 0))
        for k in range(6):
            box("slat", (2.5, 0.08, 0.06), (x, -2.28, 0.9 + k * 0.5), M["steel"])
        box("frame", (3.0, 0.2, 3.7), (x, -2.05, 2.25), M["trim"])
    # upper windows
    for i in range(4):
        box("uwin", (1.2, 0.25, 1.5), (-3.9 + i * 2.6, -2.05, 5.7), M["glass"])
        box("uwinf", (1.5, 0.2, 1.8), (-3.9 + i * 2.6, -2.0, 5.7), M["trim"])
    # hose tower
    box("tower", (3.0, 3.0, 12.5), (5.0, 0.0, 6.4), redbrick, bevel=0.08)
    box("towercap", (3.6, 3.6, 0.5), (5.0, 0.0, 12.9), M["trim"], bevel=0.05)
    pyramid("towerroof", 3.8, 3.8, 2.6, (5.0, 0.0, 13.15), mat("darkroof", 0x444a52, 0.6))
    box("twin", (1.2, 0.25, 1.8), (5.0, -1.55, 10.2), M["glass"])
    box("twinf", (1.5, 0.2, 2.1), (5.0, -1.5, 10.2), M["trim"])
    # sign
    box("signbd", (6.0, 0.3, 1.3), (-0.5, -2.2, 7.4), mat("signred", 0x8f241a, 0.6), bevel=0.05)
    text("sign", "FIRE DEPT", (-0.5, -2.4, 7.4), 0.85, M["trim"])
    # emblem and bell light
    cyl("emblem", 0.7, 0.15, (-5.4, -2.15, 5.2), M["gold"], 20, rot=(math.pi / 2, 0, 0))
    sphere("siren", 0.35, (0.0, 1.5, 8.5), mat("siren", 0xff2a2a, 0.3, emit=0xff2a2a, emit_strength=3.0))
    # hydrant + cones + lamp
    cyl("hyd", 0.28, 0.9, (-5.2, -4.8, 0.2), M["red"], 12)
    sphere("hydtop", 0.3, (-5.2, -4.8, 1.1), M["red"])
    for sx in (-1, 1):
        cyl("cone", 0.2, 0.7, (sx * 2.0 + 4.5, -4.6, 0.2), mat("cone", 0xff7a1a, 0.7), 12, r2=0.05)
    finalize(os.path.join(OUT, "fire.glb"))


if __name__ == "__main__":
    clock_tower()
    ferris_wheel()
    windmill()
    skyscraper()
    fire_station()
