"""Unit tests for tools/derive_cover_support.py (the reduction of sweep rows to allow lists and state rules) and a
consistency check of the committed data. Run: python -B tests/cover_support_derive.py"""
import json
import sys
from pathlib import Path

MOD = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(MOD / "tools"))
import derive_cover_support as d  # noqa: E402


def line(typ, states, bit):
    o = ["0"] * 5
    o[3] = "1" if bit else "0"
    face = "".join(o) + "/00000/00000/00000/00000"
    return f"[Sweep] R {typ} {json.dumps(states, separators=(",", ":"))} U:{face} D:{face} N:{face} S:{face} W:{face} E:{face}"


def rows(typ, table):
    return [line(typ, s, b) for s, b in table]


def derive(*groups):
    return d.derive([l for g in groups for l in g])


# stairs: direction x upside_down cartesian -> {upside_down_bit: true}
stairs = rows("minecraft:oak_stairs", [({"upside_down_bit": u, "weirdo_direction": w, "minecraft:corner": "none"}, u) for u in (False, True) for w in range(4)])
assert derive(stairs)["rules"] == {"minecraft:oak_stairs": [{"upside_down_bit": True}]}, derive(stairs)
# slab: the two coupled states stay; a slab with only vertical_half reduces to it
slab = rows("minecraft:oak_slab", [({"minecraft:vertical_half": "bottom", "top_slot_bit": False, "wood_type": "oak"}, False),
                                    ({"minecraft:vertical_half": "top", "top_slot_bit": True, "wood_type": "oak"}, True)])
assert derive(slab)["rules"] == {"minecraft:oak_slab": [{"minecraft:vertical_half": "top", "top_slot_bit": True}]}
slab2 = rows("minecraft:tuff_slab", [({"minecraft:vertical_half": "bottom"}, False), ({"minecraft:vertical_half": "top"}, True)])
assert derive(slab2)["rules"] == {"minecraft:tuff_slab": [{"minecraft:vertical_half": "top"}]}
# trapdoor (one at a time from the default): direction has no effect and goes, open_bit and upside_down_bit stay
trap = rows("minecraft:trapdoor", [({"direction": 0, "open_bit": False, "upside_down_bit": False}, False),
    ({"direction": 0, "open_bit": False, "upside_down_bit": True}, True), ({"direction": 1, "open_bit": False, "upside_down_bit": False}, False),
    ({"direction": 2, "open_bit": False, "upside_down_bit": False}, False), ({"direction": 3, "open_bit": False, "upside_down_bit": False}, False),
    ({"direction": 0, "open_bit": True, "upside_down_bit": False}, False)])
assert derive(trap)["rules"] == {"minecraft:trapdoor": [{"open_bit": False, "upside_down_bit": True}]}
# a direction that matters stays (piston arm collision: only facing up)
arm = rows("minecraft:piston_arm_collision", [({"facing_direction": f}, f == 1) for f in range(6)])
assert derive(arm)["rules"] == {"minecraft:piston_arm_collision": [{"facing_direction": 1}]}
# all allow -> list; none allow -> absent; duplicates are fine; foreign namespaces, other face bits and unclean bits are ignored
mixed = rows("minecraft:stone", [({}, True), ({}, True)]) + rows("minecraft:farmland", [({"moisturized_amount": 0}, False)]) \
    + rows("minecraft:oak_double_slab", [({"minecraft:vertical_half": "bottom"}, True), ({"minecraft:vertical_half": "top"}, True)]) \
    + rows("tel_lothlorien:mallorn_log", [({}, True)]) + ["[Sweep] R minecraft:bad {} U:000e0/0/0/0/0 D:0 N:0 S:0 W:0 E:0", "noise"]
out = derive(mixed)
assert out["allow"] == ["minecraft:oak_double_slab", "minecraft:stone"] and out["rules"] == {}, out
# a conflicting answer for the same restricted states is an error, not a guess
try:
    derive(rows("minecraft:x", [({"open_bit": False}, True), ({"open_bit": False}, False)]))
    raise SystemExit("conflict not detected")
except ValueError:
    pass
# the committed data
data = json.loads((MOD / "tools/data/vanilla_cover_support.json").read_text(encoding="utf-8"))
allow, rules = set(data["allow"]), data["rules"]
assert {"provenance", "allow", "rules"} == set(data) and data["provenance"]["game"] and data["provenance"]["source_log"]
assert not allow & set(rules), "a type is either all-allow or state-ruled"
assert "minecraft:farmland" not in allow and "minecraft:farmland" not in rules
for t in ("minecraft:oak_double_slab", "minecraft:crimson_nylium", "minecraft:grass_block", "minecraft:stone", "minecraft:glass"):
    assert t in allow, t
assert rules["minecraft:oak_stairs"] == [{"upside_down_bit": True}] and rules["minecraft:oak_slab"][0]["minecraft:vertical_half"] == "top"
assert rules["minecraft:trapdoor"] == [{"open_bit": False, "upside_down_bit": True}]
assert d.matches(rules["minecraft:oak_slab"], {"minecraft:vertical_half": "top", "top_slot_bit": True}.get)
assert not d.matches(rules["minecraft:oak_slab"], {"minecraft:vertical_half": "bottom", "top_slot_bit": False}.get)
print(f"cover support derive OK ({len(allow)} allow, {len(rules)} rule types)")
