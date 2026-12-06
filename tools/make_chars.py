"""Blender character models for Roam mode.
Run:  blender -b -P tools/make_chars.py [-- id ...]
Z up, facing -Y (becomes +Z in three.js), feet at z=0, about 1.85 m tall.
Rig contract (read by src/hero.js): nodes named body, leg_0, leg_1, arm_0, arm_1, head.
Pivots rotate around X: hips z=0.9, shoulders z=1.46, neck z=1.52.
"""
import bpy, math, os, sys
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from make_heroes import box, cyl, sphere, empty, mat, reset, finalize, OUT

DATA = {
    "mayor":   dict(skin=0xf0c4a0, hair=0x3a2418, top=0x2f6fb5, bottom=0x2b2f3a, hat="sash",   style="bob"),
    "chef":    dict(skin=0xe8b88a, hair=0x15110f, top=0xf6f6f2, bottom=0x4a4a52, hat="chef",   style="short"),
    "builder": dict(skin=0xd9a073, hair=0x5a3a1e, top=0xf2a01c, bottom=0x3a4a6a, hat="hard",   style="short"),
    "pilot":   dict(skin=0xb27a54, hair=0x120d0c, top=0x23324d, bottom=0x23324d, hat="cap",    style="bun"),
    "cop":     dict(skin=0xe2ae86, hair=0x2a1b12, top=0x2a4f9e, bottom=0x1f2a45, hat="police", style="short"),
    "rock":    dict(skin=0xf0c4a0, hair=0xd32f6a, top=0x1b1b1f, bottom=0x6a1f9e, hat="shades", style="spiky"),
    "farmer":  dict(skin=0xd6a37a, hair=0xb06a2a, top=0x6aa84f, bottom=0x6b4b2a, hat="straw",  style="braid"),
    "astro":   dict(skin=0xcf9a74, hair=0x20202a, top=0xe9edf2, bottom=0xe9edf2, hat="helmet", style="short"),
}
# Pedestrian bodies: white base colours so the game can tint skin, hair, top and bottom per person.
for _k, _hat, _style in (("ped_a", "none", "short"), ("ped_b", "none", "bob"), ("ped_c", "beanie", "short"), ("ped_d", "pack", "bun")):
    DATA[_k] = dict(skin=0xffffff, hair=0xffffff, top=0xffffff, bottom=0xffffff, hat=_hat, style=_style)

state = {}


def adopt(o, pivot):
    if pivot.name == "head":  # head parts are authored in head-local coordinates
        o.location.z += pivot.location.z
    bpy.context.view_layer.update()
    o.parent = pivot
    o.matrix_parent_inverse = pivot.matrix_world.inverted()
    return o


def B(name, size, loc, m, pivot, bevel=0.0, rot=(0, 0, 0)):
    return adopt(box(name, size, loc, m, bevel, rot=rot), pivot)


def C(name, r, h, loc, m, pivot, r2=None, verts=16, rot=(0, 0, 0), scale=None):
    o = cyl(name, r, h, loc, m, verts, r2, rot=rot)
    if scale:
        o.scale = scale
    return adopt(o, pivot)


def S(name, r, loc, m, pivot, scale=(1, 1, 1)):
    return adopt(sphere(name, r, loc, m, scale), pivot)


def build(cid):
    d = DATA[cid]
    reset()
    skin = mat("skin", d["skin"], 0.65)
    hair = mat("hair", d["hair"], 0.55)
    top = mat("top", d["top"], 0.75)
    bot = mat("bottom", d["bottom"], 0.8)
    shoe = mat("shoe", 0x2a2420, 0.6)
    sole = mat("sole", 0xe8e4dc, 0.7)
    white = mat("white", 0xf4f4f2, 0.6)
    dark = mat("dark", 0x15151a, 0.5)
    gold = mat("gold", 0xe8c24a, 0.35, 0.8)
    mouth = mat("mouth", 0xb4584c, 0.6)
    hat = d["hat"]

    body = empty("body", (0, 0, 0))
    head = empty("head", (0, 0, 1.52), body)
    legs = [empty("leg_0", (-0.12, 0, 0.9), body), empty("leg_1", (0.12, 0, 0.9), body)]
    arms = [empty("arm_0", (-0.31, 0, 1.46), body), empty("arm_1", (0.31, 0, 1.46), body)]

    # ---- legs
    pants = bot
    for i, s in enumerate((-1, 1)):
        p = legs[i]
        C("thigh", 0.088, 0.82, (s * 0.12, 0, 0.1), pants, p, r2=0.1)
        if hat == "chef":
            B("check", (0.2, 0.01, 0.01), (s * 0.12, -0.09, 0.5), mat("checks", 0x2c2c30, 0.8), p)
        B("shoe", (0.13, 0.3, 0.1), (s * 0.12, -0.05, 0.07), shoe, p, 0.03)
        B("sole", (0.135, 0.31, 0.03), (s * 0.12, -0.05, 0.015), sole, p)
        if cid in ("builder", "farmer"):
            C("bootcuff", 0.092, 0.1, (s * 0.12, 0, 0.14), mat("boot", 0x4a3320, 0.7), p)
        if cid == "astro":
            C("kneepad", 0.1, 0.12, (s * 0.12, -0.02, 0.45), mat("suitgrey", 0xaab2bd, 0.6), p, scale=(1, 1, 1))

    # ---- torso
    C("torso", 0.2, 0.6, (0, 0, 0.88), top, body, r2=0.235, verts=20, scale=(1, 0.62, 1))
    C("hips", 0.205, 0.14, (0, 0, 0.84), bot, body, r2=0.2, verts=20, scale=(1, 0.65, 1))
    C("neck", 0.06, 0.1, (0, 0, 1.46), skin, body, verts=12)
    for s in (-1, 1):
        S("shoulder", 0.095, (s * 0.255, 0, 1.43), top, body)

    # ---- arms
    for i, s in enumerate((-1, 1)):
        p = arms[i]
        sleeve_top = top
        C("sleeve", 0.075, 0.36, (s * 0.31, 0, 1.1), sleeve_top, p, r2=0.088)
        C("forearm", 0.052, 0.22, (s * 0.31, 0, 0.9), skin if cid not in ("astro", "builder", "farmer") else sleeve_top, p, r2=0.07)
        hand = skin
        if cid in ("builder", "astro", "cop"):
            hand = mat("glove", 0xe8e4dc if cid != "builder" else 0x6b4b2a, 0.7)
        S("hand", 0.068, (s * 0.31, 0, 0.86), hand, p)
        if cid in ("chef", "pilot", "cop", "mayor", "astro"):
            C("cuff", 0.058, 0.04, (s * 0.31, 0, 0.93), white if cid in ("chef", "mayor") else gold, p, r2=0.058)

    # ---- head
    S("skull", 0.21, (0, 0, 0.23), skin, head, (1, 0.96, 1.1))
    for s in (-1, 1):
        S("ear", 0.04, (s * 0.205, 0, 0.22), skin, head, (0.5, 1, 1))
        S("eyew", 0.048, (s * 0.08, -0.185, 0.26), white, head, (1, 0.5, 1.1))
        S("pupil", 0.026, (s * 0.08, -0.205, 0.26), dark, head, (1, 0.4, 1.1))
        B("brow", (0.075, 0.02, 0.016), (s * 0.08, -0.19, 0.325), hair if hat != "helmet" else dark, head, rot=(0, s * 0.12, 0))
    S("nose", 0.03, (0, -0.205, 0.2), skin, head, (1, 0.9, 1))
    B("mouth", (0.08, 0.012, 0.02), (0, -0.2, 0.12), mouth, head, 0.006)

    # ---- hair
    style = d["style"]
    if hat in ("chef", "hard", "cap", "police", "straw", "shades", "sash", "helmet") or True:
        if style == "bob":
            S("hairtop", 0.22, (0, 0.015, 0.29), hair, head, (1.02, 1.0, 0.82))
            S("hairback", 0.22, (0, 0.07, 0.15), hair, head, (1.0, 0.85, 1.1))
            for s in (-1, 1):
                S("hairside", 0.07, (s * 0.2, 0.0, 0.17), hair, head, (0.8, 1.2, 2.2))
        elif style == "short":
            S("hairtop", 0.22, (0, 0.015, 0.285), hair, head, (1.02, 1.0, 0.8))
            S("hairback", 0.2, (0, 0.06, 0.2), hair, head, (1.0, 0.8, 0.9))
        elif style == "bun":
            S("hairtop", 0.22, (0, 0.02, 0.28), hair, head, (1.02, 1.0, 0.78))
            S("hairback", 0.2, (0, 0.08, 0.2), hair, head, (1.0, 0.8, 1.0))
            S("bun", 0.09, (0, 0.2, 0.2), hair, head)
        elif style == "spiky":
            S("hairtop", 0.22, (0, 0.0, 0.3), hair, head, (1.0, 1.0, 0.8))
            for k in range(7):
                a = k * math.tau / 7
                C("spike", 0.065, 0.26, (math.sin(a) * 0.11, math.cos(a) * 0.09, 0.4), hair, head, r2=0.0, verts=8,
                  rot=(math.cos(a) * 0.45, math.sin(a) * 0.45, 0))
            C("spike", 0.07, 0.3, (0, 0, 0.44), hair, head, r2=0.0, verts=8)
        elif style == "braid":
            S("hairtop", 0.22, (0, 0.015, 0.285), hair, head, (1.02, 1.0, 0.8))
            S("hairback", 0.21, (0, 0.07, 0.17), hair, head, (1.0, 0.85, 1.1))
            for k in range(5):
                S("braid", 0.062 - k * 0.004, (0.0, 0.21 + k * 0.01, 0.12 - k * 0.12), hair, head)

    # ---- hats and role gear
    if hat == "chef":
        C("toqueband", 0.2, 0.1, (0, 0, 0.4), white, head, r2=0.21, verts=24)
        for k in range(6):
            a = k * math.tau / 6
            S("puff", 0.1, (math.sin(a) * 0.11, math.cos(a) * 0.11, 0.54), white, head)
        S("puff", 0.13, (0, 0, 0.6), white, head)
        B("apron", (0.44, 0.012, 0.5), (0, -0.155, 0.62), mat("apron", 0x3d6a8a, 0.8), body, 0.01)
        B("apronbib", (0.28, 0.012, 0.3), (0, -0.14, 1.1), mat("apron", 0x3d6a8a, 0.8), body, 0.01)
        B("neckerchief", (0.17, 0.2, 0.05), (0, -0.07, 1.46), mat("kerchief", 0xd8392b, 0.7), body, 0.01)
        for k in range(4):
            S("button", 0.014, (-0.05 + (k % 2) * 0.1, -0.15, 1.3 - (k // 2) * 0.12), dark, body)
    elif hat == "hard":
        S("hardhat", 0.235, (0, 0, 0.3), mat("hardhat", 0xffc21a, 0.4), head, (1, 1, 0.8))
        C("hhbrim", 0.25, 0.025, (0, -0.03, 0.3), mat("hardhat", 0xffc21a, 0.4), head, verts=24, scale=(1, 1.05, 1))
        B("hhridge", (0.05, 0.4, 0.04), (0, 0, 0.495), mat("hardhat", 0xffc21a, 0.4), head, 0.01)
        refl = mat("reflect", 0xe9f0c0, 0.4, 0.2)
        for z in (1.0, 1.2):
            B("hivis", (0.5, 0.31, 0.04), (0, 0, z), refl, body, 0.0)
        for s in (-1, 1):
            B("strap", (0.07, 0.3, 0.6), (s * 0.12, 0, 1.2), refl, body)
        B("toolbelt", (0.5, 0.32, 0.08), (0, 0, 0.86), mat("leather", 0x6b4b2a, 0.7), body, 0.02)
        B("hammer", (0.05, 0.05, 0.3), (0.26, -0.05, 0.76), mat("wood", 0x8a5a33, 0.8), body)
        B("hammerhead", (0.05, 0.14, 0.07), (0.26, -0.05, 0.92), mat("steel", 0x9aa3ad, 0.4, 0.8), body)
    elif hat in ("cap", "police"):
        navy = mat("capc", 0x1c2f66 if hat == "police" else 0x1c2a4a, 0.7)
        C("capband", 0.225, 0.12, (0, 0, 0.35), navy, head, r2=0.235, verts=24, scale=(1, 0.98, 1))
        C("captop", 0.255, 0.05, (0, -0.01, 0.46), navy, head, verts=24, scale=(1, 1, 1))
        B("visor", (0.3, 0.17, 0.02), (0, -0.25, 0.37), dark, head, 0.01, rot=(0.15, 0, 0))
        S("badge", 0.035, (0, -0.225, 0.43), gold, head, (1, 0.3, 1))
        B("epl", (0.12, 0.06, 0.02), (-0.27, 0, 1.52), gold, body)
        B("epr", (0.12, 0.06, 0.02), (0.27, 0, 1.52), gold, body)
        if hat == "cap":
            B("tie", (0.05, 0.015, 0.3), (0, -0.15, 1.2), mat("tie", 0xd8392b, 0.6), body)
            B("wings", (0.16, 0.01, 0.04), (-0.1, -0.15, 1.38), gold, body, rot=(0, -0.3, 0))
            B("wings", (0.16, 0.01, 0.04), (0.1, -0.15, 1.38), gold, body, rot=(0, 0.3, 0))
        else:
            S("pbadge", 0.045, (0.12, -0.15, 1.3), gold, body, (1, 0.3, 1.2))
            B("radio", (0.07, 0.04, 0.12), (-0.18, -0.12, 1.3), dark, body, 0.01)
            B("beltp", (0.52, 0.32, 0.06), (0, 0, 0.9), dark, body, 0.01)
            B("holster", (0.07, 0.06, 0.2), (0.2, -0.12, 0.8), dark, body, 0.01)
            B("cuffs", (0.1, 0.03, 0.08), (-0.1, -0.16, 0.9), mat("steel", 0x9aa3ad, 0.4, 0.8), body)
    elif hat == "shades":
        B("shades", (0.3, 0.04, 0.075), (0, -0.2, 0.26), dark, head, 0.02)
        for s in (-1, 1):
            B("arm", (0.02, 0.2, 0.02), (s * 0.2, -0.1, 0.27), dark, head)
        B("jacketl", (0.09, 0.3, 0.62), (-0.2, 0.0, 1.17), mat("leather", 0x2a2a30, 0.45), body, 0.02)
        B("jacketr", (0.09, 0.3, 0.62), (0.2, 0.0, 1.17), mat("leather", 0x2a2a30, 0.45), body, 0.02)
        B("tee", (0.2, 0.02, 0.5), (0, -0.14, 1.17), mat("tee", 0xe8e8ee, 0.7), body, 0.01)
        B("belt", (0.5, 0.31, 0.07), (0, 0, 0.9), mat("beltc", 0xe8c24a, 0.4, 0.7), body, 0.02)
        # guitar on the back
        gm = mat("guitar", 0xff4a2a, 0.35)
        S("gbody", 0.2, (0.0, 0.2, 0.95), gm, body, (1, 0.25, 1.15))
        S("gbody2", 0.15, (0.0, 0.2, 1.17), gm, body, (1, 0.25, 1))
        B("gneck", (0.045, 0.04, 0.55), (0.0, 0.2, 1.52), mat("wood", 0x6b4b2a, 0.7), body)
        B("gstrap", (0.06, 0.34, 0.01), (0.0, -0.01, 1.28), dark, body, rot=(0, 0.7, 0))
    elif hat == "straw":
        straw = mat("straw", 0xe3c36a, 0.9)
        C("brim", 0.4, 0.025, (0, 0, 0.36), straw, head, verts=28)
        C("crown", 0.2, 0.14, (0, 0, 0.38), straw, head, r2=0.18, verts=24)
        C("hband", 0.205, 0.035, (0, 0, 0.4), mat("hband", 0xc0482f, 0.7), head, verts=24)
        for s in (-1, 1):
            B("strap", (0.07, 0.3, 0.7), (s * 0.12, -0.0, 1.17), mat("denim", 0x3a5a8a, 0.8), body, 0.01)
            S("overbutton", 0.02, (s * 0.12, -0.155, 1.3), gold, body)
        B("bib", (0.3, 0.012, 0.22), (0, -0.15, 1.1), mat("denim", 0x3a5a8a, 0.8), body, 0.01)
        B("pocket", (0.12, 0.012, 0.1), (0, -0.16, 1.08), mat("denim2", 0x2f4a73, 0.8), body)
        S("wheat", 0.02, (0.0, -0.1, 0.36), gold, head)
    elif hat == "helmet":
        glass = mat("helmetglass", 0xbfe3ff, 0.05, 0.3)
        try:
            glass.surface_render_method = "BLENDED"
        except Exception:
            pass
        glass.node_tree.nodes["Principled BSDF"].inputs["Alpha"].default_value = 0.28
        S("helmetg", 0.31, (0, 0, 0.23), glass, head, (1, 1, 1.02))
        C("collar", 0.21, 0.08, (0, 0, -0.02), mat("suitgrey", 0xaab2bd, 0.6), head, r2=0.22, verts=20)
        B("pack", (0.4, 0.2, 0.55), (0, 0.22, 1.17), white, body, 0.04)
        B("packdetail", (0.3, 0.02, 0.3), (0, 0.325, 1.2), mat("suitgrey", 0xaab2bd, 0.6), body)
        B("chestpanel", (0.28, 0.02, 0.2), (0, -0.14, 1.22), mat("suitgrey", 0xaab2bd, 0.6), body, 0.01)
        for k, c in enumerate((0xe84a3a, 0x3a9ae8, 0x4ae85a)):
            S("led", 0.018, (-0.07 + k * 0.07, -0.155, 1.22), mat("led%d" % k, c, 0.3, emit=c, emit_strength=1.5), body)
        B("flag", (0.09, 0.01, 0.06), (-0.31, 0, 1.2), mat("flagc", 0xd8332a, 0.6), body)
        for s in (-1, 1):
            C("bootcuff", 0.1, 0.12, (s * 0.12, 0, 0.12), mat("suitgrey", 0xaab2bd, 0.6), legs[0 if s < 0 else 1])
    elif hat == "sash":
        r = mat("sash", 0xe84a5f, 0.6)
        B("sashf", (0.09, 0.02, 0.78), (0, -0.155, 1.17), r, body, rot=(0, 0.75, 0))
        B("sashb", (0.09, 0.02, 0.78), (0, 0.155, 1.17), r, body, rot=(0, -0.75, 0))
        S("medal", 0.04, (-0.1, -0.165, 1.0), gold, body, (1, 0.35, 1))
        B("shirt", (0.14, 0.02, 0.4), (0, -0.14, 1.28), white, body, 0.005)
        B("lapel", (0.05, 0.02, 0.3), (-0.09, -0.15, 1.28), mat("lapel", 0x255a98, 0.7), body, rot=(0, 0.2, 0))
        B("lapel", (0.05, 0.02, 0.3), (0.09, -0.15, 1.28), mat("lapel", 0x255a98, 0.7), body, rot=(0, -0.2, 0))
        S("brooch", 0.025, (0.1, -0.165, 1.38), gold, body, (1, 0.3, 1))

    elif hat == "beanie":
        S("beanie", 0.225, (0, 0, 0.3), top, head, (1, 1, 0.8))
        S("pom", 0.05, (0, 0, 0.5), white, head)
    elif hat == "pack":
        B("backpack", (0.3, 0.16, 0.38), (0, 0.2, 1.2), top, body, 0.04)

    finalize(os.path.join(OUT, f"char_{cid}.glb"), merge=False)


if __name__ == "__main__":
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for cid in DATA:
        if not only or cid in only:
            build(cid)
