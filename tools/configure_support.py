"""Apply production support metadata after regenerating blocks; no art changes.

Run python -B tools/configure_support.py after any block generator.
The native placement filters remain authoritative for eligibility, except the two covers (leaf litter, blossom):
their filter is face-only and the script checks the block below (tools/cover_surfaces.py, D3).
"""
import json
import importlib.util
import runpy
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from block_fmt import FMT, mining  # noqa: E402
from cover_surfaces import COVER_SUPPORT, VANILLA_ALLOW, VANILLA_DATA, VANILLA_RULES  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
BP = ROOT / "lothlorien_bp"
STAIRS_SOURCE = ROOT.parents[1] / ".claude/skills/bedrock-block-families/scripts/gen_stairs.py"
_stairs_spec = importlib.util.spec_from_file_location("stairs_water", STAIRS_SOURCE)
_stairs = importlib.util.module_from_spec(_stairs_spec)
_stairs_spec.loader.exec_module(_stairs)
MOUNTED = {"deer_antler", "elven_lantern", "elven_lantern_heartwood", "firefly_jar", "elven_chandelier",
           "mallorn_button", "mallorn_heartwood_button", "chrysalis"}
EXTRA = {"mallorn_door", "mallorn_heartwood_door", "elven_rope", "elven_rope_hanging"}
COVERS = {"mallorn_leaf_carpet", "mallorn_blossom"}
# Owner decision 2026-11-04: "stair trick" (`support.shape` stair on a block without stair
# states gives no support; verified in game 1.26.60.5 on the supportprobe pack). Ropes too (owner
# 2026-11-22: things hung from a rope look wrong; was fence, chain-like centre support, since 2026-11-04);
# trapdoors, slabs, stairs, fences and full blocks are untouched.
ROPES = {"elven_rope", "elven_rope_hanging"}
NO_SUPPORT = {"athelas", "elanor", "niphredil", "golden_fern", "mallorn_acorn", "great_mallorn_nut",
              "western_corn", "deer_antler", "elven_lantern", "elven_lantern_heartwood", "elven_chandelier",
              "firefly_jar", "phial_light", "mallorn_button", "mallorn_heartwood_button",
              "mallorn_pressure_plate", "mallorn_heartwood_pressure_plate", "mallorn_door",
              "mallorn_heartwood_door", "mallorn_fence_gate", "mallorn_heartwood_fence_gate",
              "nectar_bloom", "chrysalis"} | COVERS | ROPES
# Owner decision 2026-12-13: Mallorn leaves give no support, like vanilla leaves (the sweep: vanilla oak leaves refuse a
# torch, lantern, button, leaf litter and rail on every face). The stair trick only changes what the ENGINE says to vanilla
# items and other add-ons; our own mounts decide by their own scripts/JSON (support_policies.js, cover_rules.js) and keep
# working. Leaves carry no placement_direction/position trait, so the trick does not leak (it does with facing_direction).
# star_canopy stays out: a full solid light block (stone sound, pickaxe), not foliage.
NO_SUPPORT |= {"mallorn_leaves", "mallorn_golden_leaves"}
SNOWLOGGABLE = {"athelas", "elanor", "golden_fern", "niphredil"}
WATER_POP = {"athelas", "elanor", "golden_fern", "nectar_bloom", "niphredil", "chrysalis",
             "western_corn", "mallorn_acorn", "great_mallorn_nut"} | COVERS
WATER_SOLID = {"mallorn_log", "mallorn_wood", "mallorn_stripped_log", "mallorn_stripped_wood",
               "mallorn_planks", "mallorn_heartwood_planks", "mallorn_double_slab",
               "mallorn_heartwood_double_slab", "star_canopy", "memorial_seed"}
WATER_LOGGABLE = {"deer_antler", "elven_chandelier", "elven_lantern", "elven_lantern_heartwood",
                 "firefly_jar", "elven_rope", "elven_rope_hanging", "mallorn_leaves", "mallorn_golden_leaves"}
WATER_LOGGABLE |= {prefix + part for prefix in ("mallorn_", "mallorn_heartwood_")
                  for part in ("slab", "stairs", "fence", "fence_gate", "trapdoor", "door", "button", "pressure_plate")}
FULL_WOOD = {"mallorn_log", "mallorn_wood", "mallorn_stripped_log", "mallorn_stripped_wood",
             "mallorn_planks", "mallorn_heartwood_planks", "mallorn_double_slab", "mallorn_heartwood_double_slab"}
SINGLE_WOOD_SHAPES = {prefix + part for prefix in ("mallorn_", "mallorn_heartwood_")
                     for part in ("slab", "stairs")}


SUPPORT = "tel_lothlorien:motion_support"
# Where each mount looks for its support (minecraft:neighbor_change). The component without this JSON would be told
# about all six directions, so every supported block declares its own. Doors: the upper half's support is two cells
# down and never matches; the engine's multiblock handles it.
NEIGHBOR_DIRECTIONS = {"floor": ["down"], "door": ["down"], "ceiling": ["up"], "face": ["all"], "rope": ["all"]}


LEGACY = "tel_lothlorien:motion_support_native"  # before 1.26.70: list-filtered plants had a component without random tick


def set_support_component(components, mount):
    """One support component per block, `minecraft:neighbor_change` right behind it (a stable key order for regen)."""
    neighbor = {"neighbor_directions": list(NEIGHBOR_DIRECTIONS[mount])}
    rebuilt, placed = [], False
    for key, value in components.items():
        if key == "minecraft:neighbor_change":
            continue
        if key in (SUPPORT, LEGACY):
            if not placed:
                rebuilt += [(SUPPORT, {}), ("minecraft:neighbor_change", neighbor)]
                placed = True
            continue
        rebuilt.append((key, value))
    if not placed:
        rebuilt += [(SUPPORT, {}), ("minecraft:neighbor_change", neighbor)]
    components.clear()
    components.update(rebuilt)


def write_json(path, data):
    """Keep unrelated formatting when a post-pass changes no JSON values."""
    previous = path.read_bytes() if path.exists() else b""
    if previous and json.loads(previous) == data:
        return
    newline = "\r\n" if b"\r\n" in previous else "\n"
    path.write_bytes((json.dumps(data, indent=2) + "\n").replace("\n", newline).encode("utf8"))


def configure_water(block):
    """Explicit approved inventory: unknown new blocks must get a water decision."""
    body = block["minecraft:block"]
    name = body["description"]["identifier"].split(":")[1]
    if name not in WATER_POP | WATER_SOLID | WATER_LOGGABLE | {"phial_light"}:
        raise ValueError(f"No water policy decided for {name}; see docs/BLOCK_POLICIES.md")
    rule = {"liquid_type": "water", "can_contain_liquid": name in WATER_LOGGABLE,
            "on_liquid_touches": "popped" if name in WATER_POP else "blocking"}
    if name == "phial_light":
        rule["on_liquid_touches"] = "broken"  # Temporary light must yield to incoming water without loot.
    if name in WATER_LOGGABLE:
        # Match current 1.26 rendering explicitly; multipart/empty colliders need game checks.
        rule.update(use_liquid_clipping=False, stops_liquid_flowing_from_direction=[])
    body["components"]["minecraft:liquid_detection"] = {"detection_rules": [rule]}
    if name in {"mallorn_stairs", "mallorn_heartwood_stairs"}:
        _stairs.configure_stair_water(body)


def keep_base_custom_components(block):
    """A permutation that lists custom components REPLACES the base list in its states (Microsoft Learn, custom
    components; seen in game on the Starstone Spike Trap, Bedrock 1.26.65, 2026-11-29). Repeat every base custom
    component there, with its parameters, so it keeps running: the growing chrysalis kept only its growth
    component (no Golden Dandelion pause, no support check), decaying leaves lost tel_lothlorien:leaves (no frontier
    re-search on break), a pressed button lost motion_support. Verifier: check_permutation_custom_components."""
    b = block["minecraft:block"]
    custom = lambda comps: [k for k in comps if ":" in k and not k.startswith(("minecraft:", "tag:"))]
    base = {k: b["components"][k] for k in custom(b.get("components", {}))}
    for permutation in b.get("permutations", []):
        comps = permutation.get("components", {})
        if custom(comps):
            for name, params in base.items():
                comps.setdefault(name, params)


def configure(block):
    policy = configure_block(block)
    keep_base_custom_components(block)
    return policy


def support_mount(name, condition):
    return ("face" if name in MOUNTED else "rope" if name.startswith("elven_rope") else
            "door" if name.endswith("_door") else "ceiling" if condition.get("allowed_faces") == ["down"] else "floor")


def configure_block(block):
    b = block["minecraft:block"]
    name = b["description"]["identifier"].split(":")[1]
    c = b["components"]
    # Bedrock small flowers/ferns; hanging nectar blooms are spore-blossom-like.
    if name in SNOWLOGGABLE:
        c["minecraft:precipitation_interactions"] = {"precipitation_behavior": "snowlogging"}
    if name in {"elanor", "niphredil", "athelas", "nectar_bloom", "mallorn_blossom", "golden_fern"}:
        tags = c.setdefault("minecraft:tags", [])
        if "tel_lothlorien:flower" not in tags:
            tags.append("tel_lothlorien:flower")
    if name == "deer_antler":
        c["minecraft:destructible_by_mining"] = mining(0, FMT)
    # Owner 2026-10-10 requests vanilla: retain custom default100/full,48/partial
    # candidates until native oak counts are measured (particle-parity.md).
    if name in FULL_WOOD | SINGLE_WOOD_SHAPES:
        c.setdefault("minecraft:destruction_particles", {})["particle_count"] = 100 if name in FULL_WOOD else 48
    if name == "golden_fern":
        c.pop("minecraft:replaceable", None)  # Owner: break it before replacement.
        c["minecraft:loot"] = "loot_tables/tel/lothlorien/blocks/golden_fern.json"
    if name == "star_canopy":
        c["minecraft:loot"] = "loot_tables/tel/lothlorien/blocks/star_canopy.json"
    if name in NO_SUPPORT:
        c["minecraft:support"] = {"shape": "stair"}
        for permutation in b.get("permutations", []):
            permutation.get("components", {}).pop("minecraft:support", None)  # an override would replace the base
    configure_water(block)
    # Counterpart parity, also for blocks without a support-survival dependency.
    # These four shapes are single slabs/stairs; double slabs remain solid cubes.
    if name in {"mallorn_slab", "mallorn_heartwood_slab", "mallorn_stairs", "mallorn_heartwood_stairs"}:
        c.setdefault("minecraft:light_dampening", 0)
        c.setdefault("minecraft:redstone_conductivity", {"redstone_conductor": False})
    if name in {"mallorn_stairs", "mallorn_heartwood_stairs"}:
        c.setdefault("minecraft:chest_obstruction", {"obstruction_rule": "never"})
    if name in {"mallorn_leaves", "mallorn_golden_leaves"}:
        c.setdefault("minecraft:movable", {"movement_type": "popped"})
    placement = c.get("minecraft:placement_filter")
    if not (placement or name in MOUNTED or name in EXTRA):
        return None
    c["minecraft:movable"] = {"movement_type": "popped"}
    mount = support_mount(name, placement["conditions"][0] if placement else {})
    set_support_component(c, mount)
    # Native placement_filter lists pop plants on soil loss; neighbor_change adds the piston departure rule and covers
    # everything the filter cannot. Pressure plates retain their separate occupancy timer.
    if name not in {"mallorn_pressure_plate", "mallorn_heartwood_pressure_plate"}:
        c.pop("minecraft:tick", None)
    if name in COVERS:
        # Native segment merging (owner 2026-11-08): replaceable like vanilla leaf litter, so a same-item click on
        # any face lands in the cover's own cell and tel_lothlorien:cover_stack raises the amount there (engine swing).
        # A cover never rests on a cover: its own id leaves the support list (the old place-above-and-fold route).
        c["minecraft:replaceable"] = {}
        c["tel_lothlorien:cover_stack"] = {}
        # D3: the filter is face-only; beforeOnPlayerPlace and neighbor_change check the block below (never a cover:
        # its id is not in the list). World generation keeps its own exact list in features/mallorn_*_feature.json.
        placement = {"conditions": [{"allowed_faces": ["up"]}]}
        c["minecraft:placement_filter"] = placement
        c["minecraft:loot"] = f"loot_tables/tel/lothlorien/blocks/{name}.json"
        permutations = b.setdefault("permutations", [])
        permutations[:] = [p for p in permutations if not p.get("components", {}).get("minecraft:loot", "").startswith(f"loot_tables/tel/lothlorien/blocks/{name}_")]
        for count in range(2, 5):
            permutations.append({"condition": f"q.block_state('tel_lothlorien:amount') == {count}",
                "components": {"minecraft:loot": f"loot_tables/tel/lothlorien/blocks/{name}_{count}.json"}})
    elif name.startswith("elven_rope"):
        c["minecraft:loot"] = "loot_tables/tel/lothlorien/blocks/elven_rope.json"
    condition = placement["conditions"][0] if placement else {}
    allowed = list(COVER_SUPPORT) if name in COVERS else condition.get("block_filter")
    policy = {"mount": mount, "allowed": allowed}
    if name in COVERS:
        policy["foreign"] = "collision"  # any other namespace than minecraft: and tel_lothlorien: needs collision below
    return policy


def main():
    policies = {}
    for name in ("elanor", "niphredil", "athelas", "nectar_bloom", "mallorn_blossom", "golden_fern"):
        path = BP / f"items/{name}.json"
        item = json.loads(path.read_text(encoding="utf8"))
        tags = item["minecraft:item"]["components"].setdefault("minecraft:tags", {"tags": []})["tags"]
        if "tel_lothlorien:flower" not in tags:
            tags.append("tel_lothlorien:flower")
            newline = "\r\n" if b"\r\n" in path.read_bytes() else "\n"
            path.write_bytes((json.dumps(item, indent=2) + "\n").replace("\n", newline).encode("utf8"))
    for path in sorted((BP / "blocks").glob("*.json")):
        block = json.loads(path.read_text(encoding="utf8"))
        policy = configure(block)
        if policy is not None:
            policies[block["minecraft:block"]["description"]["identifier"]] = policy
        write_json(path, block)
    (BP / "scripts/support_policies.js").write_text(
        "// Generated from the native block placement filters by tools/configure_support.py.\n"
        "export const SUPPORT_POLICIES = " + json.dumps(policies, indent=2) + ";\n", encoding="utf8", newline="\n")
    provenance = VANILLA_DATA["provenance"]
    (BP / "scripts/cover_support_data.js").write_text(
        "// Generated by tools/configure_support.py from tools/data/vanilla_cover_support.json (do not edit).\n"
        f"// Engine truth for vanilla leaf litter on the top face: game {provenance['game']}, sweep {provenance['sweep']},\n"
        f"// log {provenance['source_log']}. Rebuild with tools/derive_cover_support.py after a game update.\n"
        "// VANILLA_COVER_ALLOW: every permutation of these types allows. VANILLA_COVER_RULES: type -> alternatives; a\n"
        "// permutation allows when every state of one alternative matches.\n"
        "export const VANILLA_COVER_ALLOW = " + json.dumps(list(VANILLA_ALLOW), indent=1) + ";\n"
        "export const VANILLA_COVER_RULES = " + json.dumps(VANILLA_RULES, indent=1) + ";\n", encoding="utf8", newline="\n")
    for name in COVERS:
        for count in range(1, 5):
            loot = {"pools": [{"rolls": 1, "entries": [{"type": "item", "name": f"tel_lothlorien:{name}",
                "functions": [{"function": "set_count", "count": count}]}]}]}
            suffix = "" if count == 1 else f"_{count}"
            write_json(BP / f"loot_tables/tel/lothlorien/blocks/{name}{suffix}.json", loot)
    write_json(BP / "loot_tables/tel/lothlorien/blocks/elven_rope.json", {"pools": [{"rolls": 1,
        "entries": [{"type": "item", "name": "tel_lothlorien:elven_rope"}]}]})
    fern_loot = runpy.run_path(str(ROOT / "tools/golden_fern_loot.py"))["fern_loot"]
    write_json(BP / "loot_tables/tel/lothlorien/blocks/golden_fern.json", fern_loot())
    corn_loot = runpy.run_path(str(ROOT / "tools/western_corn_loot.py"))["corn_loot"]
    for mature, name in [(False, "western_corn"), (True, "western_corn_mature")]:
        write_json(BP / f"loot_tables/tel/lothlorien/blocks/{name}.json", corn_loot(mature))
    print(f"Configured piston support for {len(policies)} block definitions.")


if __name__ == "__main__":
    main()
