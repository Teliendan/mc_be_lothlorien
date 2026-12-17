# Mallorn trees and leaves

Saplings, tree shapes, leaf decay and the leaf render fix. Natural trees (worldgen): `WORLDGEN.md`. Leaf and ordinary harvest, loot generators: `HARVEST.md`. The other blocks and items: `TECHNICAL_NOTES.md`.

## Saplings and growth

Files: `scripts/mallorn_tree.js` (pure generator), `trees.js` (growth, bone meal, decay wiring), `leaf_decay.js`, `blocks/mallorn_acorn.json`, `items/mallorn_acorn.json`.

- **Loop:** leaves drop acorns (2 % per leaf, `loot_tables/tel/lothlorien/blocks/mallorn_leaves.json`); the acorn places the sapling block, which shares the acorn's id (`replace_block_item`, so pot, break and pick-block give the acorn); the sapling grows a tree. Soil: the approved list including mycelium (`placement_filter` plus native neighbour change).
- **Growth:** random growth needs light >= 9 above (ordinary bone meal works in darkness); stage 0 -> 1 -> tree, each step 1/7 per random tick; bone meal advances a step with 45 %. The trunk needs room (air, leaves, soft plants). A small tree returns about 4 acorns if every leaf is cleared, so it replaces itself (`node tools/tree_stats.mjs [n] [chance]`).
- **Shapes:** each tree draws an archetype (slender, round, spreading, tiered, tall): trunk 6-13, 3-5 level branches just under the crown (a base for a platform), 0-3 low and 1-5 rising branches, leaf blobs; about 32 logs and 200 leaves. **Big Mallorn:** four saplings in a 2x2 square grow one tree with a 2x2 trunk (15-24 high, about 140 logs, about 1500 leaves), placed over ticks with `system.runJob`.

## Leaf decay

Event-driven by owner decision: ordinary leaves have no random tick (a random-tick design froze tablets, `SCRIPT_PERFORMANCE.md`).

- **Rule:** leaves a player placed are persistent (state `tel_lothlorien:persistent`). Grown and worldgen leaves break with drops when no supported vanilla or Mallorn log/wood is within **10** steps through leaves; an unloaded neighbour counts as connected. Bedrock's own reach is 4; reach 6 stripped live big trees, because crown leaves sit 8+ steps from a log [in game].
- **Trigger:** breaking a Mallorn log, wood or leaf (`onBreak` of `tel_lothlorien:leaves` and `tel_lothlorien:tree_part`, which sits on the four wood forms and golden leaves; fire and TNT too) or a vanilla log (player-break and explosion events) starts one search over the leaves within 19 steps, which decides exactly the leaves within 10 steps of it. Reports within 6 blocks share one search; a search over 30,000 leaves changes nothing.
- **Marking:** the cut-off leaves get state `tel_lothlorien:decay` 1 (2 = frontier). Only that permutation carries `tel_lothlorien:leaf_decaying`, whose native random tick breaks the leaf with drops at vanilla pace (owner: the first version broke them within seconds); `randomTickSpeed` applies (0 = no decay) and the mark survives a reload. A frontier leaf searches again when it breaks, so a crown that was already cut off still clears; a DECAY 1 leaf breaking starts nothing. A player placing tree wood or leaves clears the mark of every marked leaf that reaches wood again within 10 steps, through marked leaves too (owner: over the whole reach).
- **Limit:** wood moved by a piston, `/setblock` or `/fill` without `destroy`, and a tree grown from a sapling into marked leaves start no search; those leaves wait until a log or leaf next to them is broken (a wiki limitation).

## Leaf flicker

Touching leaf blocks flickered (z-fighting between coplanar faces); vanilla leaves do not. Not the art, not the MERS maps, not binary alpha (a vanilla leaf texture still flickered); the saplings stopped when their model changed from zero-thickness box-UV cubes to the single-face `plant_cross`. `alpha_test_to_opaque` stays, with a dark colour under transparent texels (`shade_hidden` in `make_mallorn_leaves.py`): it stopped leaves vanishing at distance.

- **Fix [in game, accepted]:** double-sided `alpha_test_to_opaque` on a full-size cube `geometry.tel_lothlorien.mallorn_leaf_cube` with `block_culling/mallorn_leaves.culling.json` and the shared layer `tel_lothlorien:culling_layer.leaves` on both leaf blocks. The rules cull `up`, `east` and `south` against a block of the same layer and leave `down`, `west`, `north` drawn, so two touching leaves share exactly one double-sided face: nothing coplanar to fight, no hollow canopy, about a third fewer faces; all six faces still cull against full opaque blocks. Where green and golden leaves touch, the shared face shows one texture or the other by side (accepted). Works with all experimental toggles off.
- **Rejected:** culling all six directions (hollow canopy, needs an experimental toggle); an inset cube (0.1 shows a gap, 0.05 with `isotropic` flickers again); `alpha_test_single_sided_to_opaque` (stops the flicker, but a leaf seen through its holes shows no far inner faces: see-through, unlike vanilla).
- **Versus vanilla leaves:** same render method, sound `grass`, hardness and blast resistance 0.2, flammability 30/60, light dampening 1, no redstone conduction. Deliberate differences: ambient occlusion 0 (faces next to logs went black); colours baked, never biome-tinted; hoe-only tool tag (vanilla drops only with shears or Silk Touch, `HARVEST.md`); persistence state plus script decay.
