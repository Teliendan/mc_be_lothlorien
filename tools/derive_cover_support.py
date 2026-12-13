"""Derive the vanilla leaf litter / blossom cover support data from a Support Sweep log.

  python -B tools/derive_cover_support.py <sweep log> --game 1.26.70 --date 2026-12-13

Truth = the engine's own answer (beta Block.canPlace) for minecraft:leaf_litter on the Up face of every block permutation
(oracle bit 3 of a `[Sweep] R` line). Writes tools/data/vanilla_cover_support.json, read by cover_surfaces.py and written
to scripts/cover_support_data.js by configure_support.py. The raw log stays out of the mod. Re-run after a game update
with a fresh sweep (the sweep pack: workspace .claude/skills/bedrock-blocks/scripts/support_sweep/).

Per minecraft: type:
  - every swept permutation allows -> `allow` (plain id list)
  - some do -> `rules`: a list of alternatives, each a {state: value} dict; the type allows a permutation when every key
    of one alternative matches. Built from the allowed permutations restricted to the varied states (VARIED), then reduced:
      a) a rotation state (ROTATION) that the data shows has no effect (no two permutations that differ only in it
         disagree) is dropped (trapdoor direction);
      b) any state is dropped when the allowed set covers all its swept values with the others equal (stairs
         weirdo_direction); states that matter stay (trapdoor: upside_down_bit true AND open_bit false).
Types where no swept permutation allows are not listed (refused).
"""
import argparse
import itertools
import json
import sys
from pathlib import Path

MARK = "[Sweep] "
LEAF_LITTER = 3  # oracle order: torch, lantern, stone_button, leaf_litter, rail
FACE = "U"
VARIED = ("minecraft:vertical_half", "top_slot_bit", "upside_down_bit", "minecraft:block_face", "minecraft:cardinal_direction",
          "weirdo_direction", "facing_direction", "minecraft:facing_direction", "direction", "open_bit", "attachment",
          "hanging", "pillar_axis")
ROTATION = {"minecraft:cardinal_direction", "weirdo_direction", "facing_direction", "minecraft:facing_direction", "direction",
            "minecraft:block_face"}
OUT = Path(__file__).resolve().parent / "data/vanilla_cover_support.json"


def parse_rows(lines):
    """[(type, restricted state dict, truth bool)] for every `R` line of minecraft: types with a clean oracle bit."""
    rows = []
    for line in lines:
        i = line.find(MARK)
        if i < 0:
            continue
        parts = line[i + len(MARK):].strip().split(" ")
        if len(parts) < 3 or parts[0] != "R" or not parts[1].startswith("minecraft:"):
            continue
        face = next((t for t in parts[3:] if t.startswith(FACE + ":")), None)
        if face is None:
            continue
        bit = face[2:].split("/")[0][LEAF_LITTER:LEAF_LITTER + 1]
        if bit not in ("0", "1"):
            continue
        states = json.loads(parts[2])
        rows.append((parts[1], {k: v for k, v in states.items() if k in VARIED}, bit == "1"))
    return rows


def freeze(d):
    return tuple(sorted(d.items()))


def project(rows, key):
    """Drop `key` from every row; a conflict (same remaining states, different truth) is the caller's check."""
    return [({k: v for k, v in d.items() if k != key}, t) for d, t in rows]


def dedupe(rows, what):
    seen = {}
    for d, t in rows:
        f = freeze(d)
        if f in seen and seen[f] != t:
            raise ValueError(f"{what}: conflicting answers for {dict(f)}")
        seen[f] = t
    return [(dict(f), t) for f, t in sorted(seen.items(), key=lambda kv: json.dumps(kv[0]))]


def has_effect(rows, key):
    """True when two rows that differ only in `key` disagree."""
    groups = {}
    for d, t in rows:
        groups.setdefault(freeze({k: v for k, v in d.items() if k != key}), set()).add(t)
    return any(len(v) > 1 for v in groups.values())


def reduce_rules(rows, what="type"):
    """rows: [(states dict, truth)] of one partially allowed type -> list of alternative dicts (see module doc)."""
    rows = dedupe(rows, what)
    for key in sorted({k for d, _ in rows for k in d}):
        if key in ROTATION and not has_effect(rows, key):
            rows = dedupe(project(rows, key), what)
    allowed = {freeze(d) for d, t in rows if t}
    domains = {}
    for d, _ in rows:
        for k, v in d.items():
            domains.setdefault(k, set()).add(json.dumps(v))
    changed = True
    while changed:
        changed = False
        for key in sorted({k for f in allowed for k, _ in f}):
            values = sorted(domains.get(key, ()))
            if len(values) < 2:
                continue
            full = all(freeze({**dict(f), key: json.loads(v)}) in allowed for f in allowed if key in dict(f) for v in values)
            if full:
                allowed = {freeze({k: v for k, v in f if k != key}) for f in allowed}
                changed = True
                break
    return [dict(f) for f in sorted(allowed, key=lambda f: json.dumps(f))]


def derive(lines):
    by_type = {}
    for typ, states, truth in parse_rows(lines):
        by_type.setdefault(typ, []).append((states, truth))
    allow, rules = [], {}
    for typ, rows in sorted(by_type.items()):
        truths = {t for _, t in rows}
        if truths == {True}:
            allow.append(typ)
        elif truths == {True, False}:
            alternatives = reduce_rules(rows, typ)
            if alternatives == [{}]:  # every remaining state irrelevant, yet answers differ: cannot happen without a conflict
                raise ValueError(f"{typ}: empty rule")
            rules[typ] = alternatives
    return {"allow": allow, "rules": rules, "types_swept": len(by_type)}


def matches(rule_alternatives, get_state):
    """Reference semantics of the runtime check (scripts/cover_rules.js)."""
    return any(all(get_state(k) == v for k, v in alt.items()) for alt in rule_alternatives)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n")[0])
    ap.add_argument("log")
    ap.add_argument("--game", required=True, help="game version the sweep ran on, e.g. 1.26.70")
    ap.add_argument("--date", required=True, help="date of the sweep, e.g. 2026-12-13")
    ap.add_argument("--out", default=str(OUT))
    args = ap.parse_args(argv)
    path = Path(args.log)
    data = derive(path.read_text(encoding="utf-8", errors="replace").splitlines())
    doc = {"provenance": {"game": args.game, "sweep": args.date, "source_log": path.name,
                          "truth": "beta Block.canPlace('minecraft:leaf_litter', Up) per block permutation; one state varied at a time from the default (stairs: direction x upside_down cartesian)",
                          "varied_states": list(VARIED), "types_swept": data["types_swept"],
                          "generator": "tools/derive_cover_support.py"},
           "allow": data["allow"], "rules": data["rules"]}
    out = Path(args.out)
    out.parent.mkdir(parents=True, exist_ok=True)
    out.write_text(json.dumps(doc, indent=1) + "\n", encoding="utf-8", newline="\n")
    print(f"{len(doc['allow'])} allow types, {len(doc['rules'])} rule types of {data['types_swept']} swept -> {out}")


if __name__ == "__main__":
    main()
