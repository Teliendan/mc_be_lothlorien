"""Cover support surfaces for leaf litter and blossoms (owner decision D3, 2026-12-10; vanilla part generated 2026-12-13).

Read by configure_support.py, which writes scripts/support_policies.js (Lothlorien's own blocks) and
scripts/cover_support_data.js (the vanilla data). The block JSON filter is face-only: the script checks the block below
(beforeOnPlayerPlace for placement, minecraft:neighbor_change for survival).
  - minecraft: blocks: the engine's own answer for vanilla leaf litter on the top face, derived from an in-game sweep
    (tools/data/vanilla_cover_support.json, rebuilt by tools/derive_cover_support.py): a plain allow list plus state
    rules for types where only some permutations allow (top slabs, upside-down stairs, closed upside-down trapdoors).
  - tel_lothlorien: blocks: only the full blocks named below, no slab, stair, fence, wall or thin block.
  - any other namespace (every add-on, all treated alike): allowed when the block below has collision, refused when passable.
The world generation features keep their own exact native surface list (features/mallorn_*_feature.json may_attach_to).
"""
import json
from pathlib import Path

VANILLA_DATA = json.loads((Path(__file__).resolve().parent / "data/vanilla_cover_support.json").read_text(encoding="utf8"))
VANILLA_ALLOW = tuple(VANILLA_DATA["allow"])
VANILLA_RULES = VANILLA_DATA["rules"]

LOTHLORIEN_FULL = (
    "tel_lothlorien:mallorn_log", "tel_lothlorien:mallorn_wood", "tel_lothlorien:mallorn_stripped_log",
    "tel_lothlorien:mallorn_stripped_wood", "tel_lothlorien:mallorn_planks", "tel_lothlorien:mallorn_heartwood_planks",
    "tel_lothlorien:mallorn_double_slab", "tel_lothlorien:mallorn_heartwood_double_slab",
)

COVER_SUPPORT = list(LOTHLORIEN_FULL)  # the policy lists only our own blocks; the vanilla data is one shared module
