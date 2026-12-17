"""Generates the chrysalis: block + item JSON, three placement models and the four stage textures.

    python -B mods/lothlorien/tools/make_chrysalis.py

Output (overwritten every run): lothlorien_bp/blocks/chrysalis.json, items/chrysalis.json,
lothlorien_rp/models/blocks/chrysalis_{floor,wall,ceiling}.geo.json, textures/blocks/chrysalis_0..3.png and
textures/tel/lothlorien/items/chrysalis.png. The atlas lines (terrain_texture.json, item_texture.json) are written once by hand.

A small twig with a hanging chrysalis (a slim teardrop pod, 7 units tall and at most 3 wide: stalk, neck, gold band, body, lower, tip), standing on a block, sticking out of a wall
or hanging under a block. `tel_lothlorien:stage` 0-3 = fresh green, gold-green, bronze, ready (dark, wing veins);
`tel_lothlorien:paused` removes the growth tick (a Golden Dandelion). Behaviour: scripts/chrysalis.js.

Texture layout (16x16, one layout for all four stages; only the chrysalis colours change):
  cols 0-3, rows 0-9    twig, vertical strips (down, south/west, north/east, up), stretched along a vertical face
  cols 0-6, rows 10-13  twig, horizontal strips, one row per shade, for faces that run along x or z
  (0, 14)               twig cut end
  chrysalis, 1 texel = 1 unit, regions at cols 4-15 rows 0-8: body 3x2 sides + 3x3 top/bottom, gold band 3x1 sides +
  3x3 top/bottom, lower and neck 2x1 sides + 2x2 top/bottom, tip 1x1 faces, stalk 1 texel at (14, 8). Wing veins only on
  the body.
"""
from pathlib import Path
from PIL import Image
from json_io import write_json
from block_fmt import FMT, mining
from artkit import hexc

MOD = Path(__file__).resolve().parents[1]
BP, RP = MOD / "lothlorien_bp", MOD / "lothlorien_rp"
NS = "tel_lothlorien"
STAGES = 4

# Twig: silver-brown with a warm shadow; per face shade (down, south/west, north/east, up).
TWIG = ["#6e665a", "#8a8272", "#9a9282", "#c4bcab"]
TWIG_KNOT = "#4e473e"
TWIG_END = "#8a7656"
# Chrysalis ramps per stage: light, mid, dark, gold, and the wing veins of the ready stage.
RAMPS = [
    {"L": "#9ad27a", "M": "#5fa652", "D": "#357040", "G": "#f2d060"},
    {"L": "#b8c862", "M": "#869c42", "D": "#56682c", "G": "#e8c050"},
    {"L": "#9a8442", "M": "#6e5c30", "D": "#463a20", "G": "#c8a040"},
    {"L": "#5a4a40", "M": "#3a2e28", "D": "#221a16", "G": "#8a7038", "V": "#7a6a5e"},
]
STALK = "#2a2420"

# Painted regions: name -> (x, y, rows). Rows are top to bottom as seen from outside; light from the top-left.
def _sides(part, y, rows_lit, rows_shade, w, x0=4, step=None):
    step = step or w
    out = {}
    for k, (f, rows) in enumerate((("n", rows_lit), ("e", rows_shade), ("s", rows_shade), ("w", rows_lit))):
        out[f"{part}_{f}"] = (x0 + k * step, y, rows)
    return out


REGIONS = {}
REGIONS.update(_sides("body", 0, ["LLM", "LGD"], ["MMD", "DMD"], 3))
REGIONS.update(_sides("band", 2, ["GGG"], ["GGG"], 3))
REGIONS.update({"band_up": (4, 3, ["GGG", "GGG", "GGG"]), "band_down": (7, 3, ["GGG", "GGG", "GGG"]),
                "body_up": (10, 3, ["LLM", "LMM", "MMD"]), "body_down": (13, 3, ["MMD", "MDD", "DDD"])})
REGIONS.update(_sides("lower", 6, ["MD"], ["DD"], 2, 4))
REGIONS.update(_sides("neck", 7, ["LM"], ["MD"], 2, 4))
REGIONS.update({"neck_up": (12, 6, ["LL", "LM"]), "neck_down": (14, 6, ["MD", "DD"]),
                "lower_up": (4, 8, ["MM", "MD"]), "lower_down": (6, 8, ["DD", "DD"]),
                "tip_up": (8, 8, ["M"]), "tip_down": (9, 8, ["D"]),
                "tip_n": (10, 8, ["M"]), "tip_e": (11, 8, ["D"]), "tip_s": (12, 8, ["D"]), "tip_w": (13, 8, ["M"]),
                "stalk": (14, 8, ["S"])})
FACE_REGION = {"north": "n", "east": "e", "south": "s", "west": "w", "up": "up", "down": "down"}
VEIN_STAGE = 3


def part_of(name):
    return name.split("_")[0]


def texture(stage):
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    ramp = {k: hexc(v) for k, v in RAMPS[stage].items()}
    ramp["S"] = hexc(STALK)
    for name, (x0, y0, rows) in REGIONS.items():
        for j, row in enumerate(rows):
            for i, ch in enumerate(row):
                if ch == "M" and stage == VEIN_STAGE and (i + j) % 3 == 1 and len(row) == 3 and part_of(name) == "body":
                    ch = "V"
                img.putpixel((x0 + i, y0 + j), ramp[ch])
    for k, base in enumerate(TWIG):
        c, knot = hexc(base), hexc(TWIG_KNOT)
        for y in range(10):                       # bark: a darker knot every few rows, offset per face
            img.putpixel((k, y), tuple(round(a * 0.7 + b * 0.3) for a, b in zip(c[:3], knot[:3])) + (255,)
                         if (y * 3 + k * 2) % 7 == 0 else c)
        for x in range(7):
            img.putpixel((x, 10 + k), tuple(round(a * 0.7 + b * 0.3) for a, b in zip(c[:3], knot[:3])) + (255,)
                         if (x * 3 + k * 2) % 7 == 1 else c)
    img.putpixel((0, 14), hexc(TWIG_END))
    return img


def check_painted(img):
    """Every texel a model face samples must be painted (alpha_test shows holes)."""
    for name, (x0, y0, rows) in REGIONS.items():
        for j, row in enumerate(rows):
            for i, _ in enumerate(row):
                assert img.getpixel((x0 + i, y0 + j))[3] == 255, f"unpainted {name} {i},{j}"
    for k in range(4):
        assert all(img.getpixel((k, y))[3] == 255 for y in range(10)) and all(img.getpixel((x, 10 + k))[3] == 255 for x in range(7))
    assert img.getpixel((0, 14))[3] == 255


# ---- icon: a short twig along the top, the fresh chrysalis hanging from it ----
ICON_TWIG = [(1, 5), (2, 5), (3, 4), (4, 4), (5, 3), (6, 3), (7, 3), (8, 3), (9, 2), (10, 2), (11, 2), (12, 1), (13, 1)]
ICON_BODY = {(7, 4): "S", (7, 5): "L", (8, 5): "M",
             (6, 6): "G", (7, 6): "G", (8, 6): "G", (9, 6): "G",
             (6, 7): "L", (7, 7): "L", (8, 7): "M", (9, 7): "M",
             (6, 8): "L", (7, 8): "G", (8, 8): "M", (9, 8): "D",
             (6, 9): "L", (7, 9): "M", (8, 9): "D", (9, 9): "D",
             (6, 10): "M", (7, 10): "D", (8, 10): "D", (9, 10): "D",
             (7, 11): "M", (8, 11): "D"}


def icon():
    img = Image.new("RGBA", (16, 16), (0, 0, 0, 0))
    for n, (x, y) in enumerate(ICON_TWIG):
        img.putpixel((x, y), hexc(TWIG[3] if n % 2 == 0 else TWIG[2]))
        below = (x, y + 1)
        if below not in ICON_BODY and below not in ICON_TWIG:   # the shaded underside of the twig
            img.putpixel(below, hexc(TWIG[0]))
    ramp = {k: hexc(v) for k, v in RAMPS[0].items()}
    ramp["S"] = hexc(STALK)
    for (x, y), ch in ICON_BODY.items():
        img.putpixel((x, y), ramp[ch])
    return img


# ---- geometry: world boxes (x, y, z, sx, sy, sz, region-set), x negated for the geo (mirrored-x rule) ----
def hanging(cx, cz, ytop):
    """Slim teardrop hanging from y = ytop: stalk 1, neck 2, band 3 (gold), body 3x2, lower 2, tip 1 (7 tall, 3 wide)."""
    return [(cx - .5, ytop - 1, cz - .5, 1, 1, 1, "stalk"),
            (cx - 1, ytop - 2, cz - 1, 2, 1, 2, "neck"),
            (cx - 1.5, ytop - 3, cz - 1.5, 3, 1, 3, "band"),
            (cx - 1.5, ytop - 5, cz - 1.5, 3, 2, 3, "body"),
            (cx - 1, ytop - 6, cz - 1, 2, 1, 2, "lower"),
            (cx - .5, ytop - 7, cz - .5, 1, 1, 1, "tip")]


MODELS = {
    "ceiling": [(-3, 14, -.5, 1, 2, 1, "twig"), (-3, 13, -.5, 7, 1, 1, "twig")] + hanging(.5, 0, 13),
    "floor": [(-2.5, 0, -.5, 1, 10, 1, "twig"), (-2.5, 10, -.5, 5, 1, 1, "twig")] + hanging(.5, 0, 10),
    "wall": [(-.5, 12, 2, 1, 1, 6, "twig")] + hanging(0, 3.5, 12),
}


def twig_uv(face, sx, sy, sz):
    """A 1-wide twig box: vertical strips on vertical twigs, horizontal strips along x, z; cut ends 1x1."""
    shade = {"down": 0, "south": 1, "west": 1, "north": 2, "east": 2, "up": 3}[face]
    along = "y" if sy > 1 else "x" if sx > 1 else "z"
    end = {"y": ("up", "down"), "x": ("east", "west"), "z": ("north", "south")}[along]
    length = {"y": sy, "x": sx, "z": sz}[along]
    if face in end:
        return {"uv": [0, 14], "uv_size": [1, 1]}
    if along == "y":
        return {"uv": [shade, 0], "uv_size": [1, length]}
    if face in ("up", "down") and along == "z":
        return {"uv": [shade, 0], "uv_size": [1, length]}
    return {"uv": [0, 10 + shade], "uv_size": [length, 1]}


def part_uv(part, face):
    x0, y0, rows = REGIONS[f"{part}_{FACE_REGION[face]}"]
    return {"uv": [x0, y0], "uv_size": [len(rows[0]), len(rows)]}


def cube(c):
    x, y, z, sx, sy, sz, part = c
    assert -8 <= x and x + sx <= 8 and 0 <= y and y + sy <= 16 and -8 <= z and z + sz <= 8, c
    out = {"origin": [round(-(x + sx), 3), round(y, 3), round(z, 3)], "size": [sx, sy, sz]}
    faces = ("north", "south", "east", "west", "up", "down")
    if part == "twig":
        out["uv"] = {f: twig_uv(f, sx, sy, sz) for f in faces}
    elif part == "stalk":
        out["uv"] = {f: {"uv": [7, 8], "uv_size": [1, 1]} for f in faces}
    else:
        out["uv"] = {f: part_uv(part, f) for f in faces}
    return out


def geo(name):
    return {"format_version": "1.21.0", "minecraft:geometry": [{
        "description": {"identifier": f"geometry.{NS}.chrysalis_{name}", "texture_width": 16, "texture_height": 16,
                        "visible_bounds_width": 2, "visible_bounds_height": 2, "visible_bounds_offset": [0, 0.5, 0]},
        "bones": [{"name": "chrysalis", "pivot": [0, 0, 0], "cubes": [cube(c) for c in MODELS[name]]}]}]}


# ---- block + item ----
def material(stage):
    return {"*": {"texture": f"{NS}:chrysalis_{stage}", "render_method": "opaque"}}


ROTATION = {"north": 0, "west": 90, "south": 180, "east": 270}   # the antler mapping (support at +z for north)


def block():
    perms = [{"condition": "q.block_state('minecraft:block_face') == 'down'",
              "components": {"minecraft:geometry": f"geometry.{NS}.chrysalis_ceiling",
                             "minecraft:selection_box": {"origin": [-3, 6, -2], "size": [7, 10, 4]}}}]
    for face, rot in ROTATION.items():
        perms.append({"condition": f"q.block_state('minecraft:block_face') == '{face}'",
                      "components": {"minecraft:geometry": f"geometry.{NS}.chrysalis_wall",
                                     "minecraft:transformation": {"rotation": [0, rot, 0]},
                                     "minecraft:selection_box": {"origin": [-2, 5, 1], "size": [4, 8, 7]}}})
    for stage in range(1, STAGES):
        perms.append({"condition": f"q.block_state('{NS}:stage') == {stage}",
                      "components": {"minecraft:material_instances": material(stage)}})
    perms.append({"condition": f"!q.block_state('{NS}:paused')",
                  "components": {"minecraft:tick": {"interval_range": [3600, 8400], "looping": True},
                                 f"{NS}:chrysalis_growth": {}}})
    return {"format_version": FMT, "minecraft:block": {
        "description": {"identifier": f"{NS}:chrysalis", "menu_category": {"category": "none"},
                        "states": {f"{NS}:stage": list(range(STAGES)), f"{NS}:paused": [False, True]},
                        "traits": {"minecraft:placement_position": {"enabled_states": ["minecraft:block_face"]}}},
        "components": {
            "minecraft:collision_box": False,
            "minecraft:light_dampening": 0,
            "minecraft:selection_box": {"origin": [-3, 0, -2], "size": [6, 11, 4]},
            "minecraft:destructible_by_mining": mining(0, FMT),
            "minecraft:destructible_by_explosion": {"explosion_resistance": 0},
            "minecraft:flammable": {"catch_chance_modifier": 60, "destroy_chance_modifier": 100,
                                   "lava_flammable": "never"},
            "minecraft:sound": {"sound": "grass"},
            "minecraft:map_color": "#667f33",
            "minecraft:geometry": f"geometry.{NS}.chrysalis_floor",
            "minecraft:material_instances": material(0),
            f"{NS}:chrysalis": {}},
        "permutations": perms}}


def item():
    return {"format_version": FMT, "minecraft:item": {
        "description": {"identifier": f"{NS}:chrysalis", "menu_category": {"category": "nature"}},
        "components": {"minecraft:block_placer": {"block": f"{NS}:chrysalis", "replace_block_item": True},
                       "minecraft:icon": f"{NS}:chrysalis"}}}


def dump(path, obj):
    if "minecraft:block" in obj:
        from configure_support import configure
        configure(obj)
    write_json(path, obj)


def main():
    (RP / "textures/tel/lothlorien/blocks").mkdir(parents=True, exist_ok=True)
    for s in range(STAGES):
        img = texture(s)
        check_painted(img)
        img.save(RP / f"textures/tel/lothlorien/blocks/chrysalis_{s}.png")
    (RP / "textures/tel/lothlorien/items").mkdir(parents=True, exist_ok=True)
    icon().save(RP / "textures/tel/lothlorien/items/chrysalis.png")
    for name in MODELS:
        write_json(RP / f"models/blocks/chrysalis_{name}.geo.json", geo(name))
    dump(BP / "blocks/chrysalis.json", block())
    dump(BP / "items/chrysalis.json", item())
    print("chrysalis written")


if __name__ == "__main__":
    main()
    from configure_support import main as configure_production_support
    configure_production_support()
