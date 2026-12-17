"""Off-centre standing places for the four plants (Elanor, Niphredil, Athelas, Golden Fern), like vanilla flowers.

Vanilla moves each flower up to +-4 px in x/z by position (native `minecraft:random_offset`). That component moves the
whole block, so it would also slide the grass top these plants draw over the ground (state `tel_lothlorien:on_grass`,
MCPE-184249 workaround) off its cell. Here state `tel_lothlorien:spot` picks a geometry in which only the plant planes move.
Spot 0 is the centred plant: the default of placed blocks, /setblock, flower pots and the designed beds in structures.

Writes the geometry twins, the state and permutations of the four blocks, and the weighted worldgen features.
Scripts give placed and grown plants a spot from their position (`spotAt`, scripts/flora_table.js, same count).
When Mojang fixes MCPE-184249, replace all of this with `minecraft:random_offset` and remove the grass top.

  python -B tools/make_flower_spots.py
"""
import importlib.util
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BP, RP = ROOT / "lothlorien_bp", ROOT / "lothlorien_rp"
OVERLAY = ROOT.parents[1] / ".claude/skills/bedrock-block-families/scripts/add_grass_overlay.py"
_spec = importlib.util.spec_from_file_location("add_grass_overlay", OVERLAY)
_overlay = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(_overlay)

PLANTS = ["elanor", "niphredil", "athelas", "golden_fern"]
STATE, ON_GRASS = "tel_lothlorien:spot", "tel_lothlorien:on_grass"
# (x, z) shift in model pixels: a jittered 3 x 3 grid inside vanilla's +-4, mean zero. Index = state value.
SPOTS = [(0, 0), (-4, -3), (1, -4), (3, -3), (-3, 1), (4, -1), (-3, 4), (-1, 3), (3, 3)]
GEO = "geometry.tel_lothlorien.plant_cross"


def write_json(path, data):
    path.write_text(json.dumps(data, indent=2) + "\n", encoding="utf8", newline="\n")


def geo_name(spot, grass):
    return GEO + (f"_spot{spot}" if spot else "") + ("_grass" if grass else "")


def geometry(spot, grass):
    """The plant_cross pair with the planes moved; the grass top stays on its cell."""
    doc = _overlay.cross_geo(geo_name(spot, grass), grass)
    dx, dz = SPOTS[spot]
    cross = next(b for b in doc["minecraft:geometry"][0]["bones"] if b["name"] == "cross")
    for part in [cross, *cross["cubes"]]:
        for key in ("pivot", "origin"):
            if key in part:
                x, y, z = part[key]
                part[key] = [x + dx, y, z + dz]
    return doc


def selection(base, spot):
    """The centred box moved with the plant and cut at the cell edge. No `transformation`, so it uses the geometry's x."""
    origin, size = list(base["origin"]), list(base["size"])
    for axis, shift in zip((0, 2), SPOTS[spot]):
        low = max(-8, base["origin"][axis] + shift)
        high = min(8, base["origin"][axis] + base["size"][axis] + shift)
        origin[axis], size[axis] = low, high - low
    return {"origin": origin, "size": size}


def patch_block(name):
    path = BP / f"blocks/{name}.json"
    doc = json.loads(path.read_text(encoding="utf8"))
    block = doc["minecraft:block"]
    block["description"]["states"][STATE] = list(range(len(SPOTS)))
    box = block["components"]["minecraft:selection_box"]
    keep = [p for p in block["permutations"] if STATE not in p["condition"]]
    for spot in range(1, len(SPOTS)):
        here = f"q.block_state('{STATE}') == {spot}"
        keep.append({"condition": here, "components": {
            "minecraft:geometry": geo_name(spot, False), "minecraft:selection_box": selection(box, spot)}})
        keep.append({"condition": f"{here} && q.block_state('{ON_GRASS}')", "components": {
            "minecraft:geometry": geo_name(spot, True)}})
    block["permutations"] = keep
    write_json(path, doc)


def patch_feature(name):
    """One placement as before; only the look of the placed plant is drawn from the equally weighted spots."""
    path = BP / f"features/{name}_feature.json"
    doc = json.loads(path.read_text(encoding="utf8"))
    doc["minecraft:single_block_feature"]["places_block"] = [
        {"block": {"name": f"tel_lothlorien:{name}", "states": {ON_GRASS: True, STATE: spot}}, "weight": 1}
        for spot in range(len(SPOTS))]
    write_json(path, doc)


def main():
    for spot in range(1, len(SPOTS)):
        for grass in (False, True):
            file = geo_name(spot, grass).removeprefix("geometry.tel_lothlorien.")
            write_json(RP / f"models/blocks/{file}.geo.json", geometry(spot, grass))
    for name in PLANTS:
        patch_block(name)
        patch_feature(name)
    print(f"{len(PLANTS)} plants, {len(SPOTS)} spots")


if __name__ == "__main__":
    main()
