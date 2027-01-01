# Giant Mallorn builds

The saved giant trees of the tree grid (`WORLDGEN.md`): two lookout trees, four plain giants and the root shrine. Owner-accepted [in game].
Furnishing of the lookouts and loot: `PLACES.md` "Watch camps". Planted Great Mallorn nuts grow only the plain giants (`PLAIN_TREES` in `great_mallorn_rules.js`).

## Shipped set

- Lookouts (`platform` kind, flet, rope, loot chest): `mallorn_round_05`, `mallorn_round_07`.
- Plain giants (`plain` kind, `flet: false`): `mallorn_roundplain_02`, `_03`, `_06`, `_08`. The shrine is `root_shrine_01` (`PLACES.md`).
- `CHOSEN` in `tools/build_structures.mjs` is the list; curation candidates never enter worldgen. Tree NN of every variant uses the same seed.

## Shape (`tools/flet_mallorn.mjs`, pure)

- **Trunk** (owner design): round, the 4 x 4 without its corner cells (12 cells), 30-38 high (the tip narrows to 2 x 2), sunk 5 blocks (`ROOT_DEPTH`). Older square-trunk variants are gone.
- **Foot** (`roundFoot`): a skirt 2 high plus 5-7 buttress ridges of `mallorn_wood` above ground and logs down to -5.
- **Platform** (flet): planks, radius 5.5-7, fence rim, on 6-8 level branches 9-12 blocks below the top. An Elven rope runs up the north face through a floor hole (old worlds keep their ladders); no roots grow under it or in front of it, and `rail_mender.js` fits its foot to the real ground (`PLACES.md` "Watch camps"). A chest sits against the east face (`loot_tables/tel/lothlorien/chests/mallorn_flet.json`).
  No leaves from the floor to 3 above it within radius + 4.
- **Options:** `round` (lookout) and `roundplain` (`flet: false`); `woven` (support branches through the platform) and `lush` (whorls of leafy branches). Plain giants have 3-6 tilted ring branches (`bentBranch`) with leaves along their tops.
- Leaves further than 8 steps (`LEAF_KEEP`) from a log are dropped at generation, because leaf decay breaks a leaf more than 10 steps from Mallorn wood.

## Pipeline

- `node tools/build_structures.mjs` writes `structures/tel_lothlorien/mallorn_<variant>_NN.mcstructure` for `CHOSEN` plus the shrine (other variants are removed) and rebuilds the loot table.
  `node tools/build_structures.mjs <variant|all> [count] [firstSeed]` makes curation candidates for the dev-only `tools/dev_scripts/showcase.js`; run the plain command again before committing, so the pack keeps only `CHOSEN`.
- Box 40 x 54 x 40, trunk NW cell at x/z 18 (`TRUNK_AT`), ground at y 5 (`ROOT_DEPTH`); unused cells are structure void, so terrain and plants around survive. Keep `TRUNK_AT`, `ROOT_DEPTH` and `start_height` (-5 in `GIANT_JIGSAW`, `build_tree_grid.mjs`) in step.
- **Trunk anchor:** the bottom trunk cell is a `minecraft:jigsaw` (name `tel_lothlorien:giant_trunk`, empty target and pool, final state `mallorn_log`) named by `start_jigsaw_name`, so the trunk sits on the start point however the piece rotates.
- The saved structures are jigsaw because a 40-wide `structure_template_feature` is cut at chunk borders; jigsaw spans chunks. Format traps: `bedrock-worldgen` `09-structures.md`.
- `build_tree_grid.mjs` then splits the element list into the natural set (`WORLDGEN.md`). Chest `LootTable` fills when first opened (owner-verified), so unopened chests pick up table changes.
- Test `tests/giant_trees.mjs` checks over 30 seeds that the rope is unbroken, the exit floor exists, the chest has room, leaves are within reach and everything fits the box.
