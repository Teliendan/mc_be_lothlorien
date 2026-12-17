# Natural world generation

What generates in a new world and why it is set the way it is. **Worldgen changes need a new world.**
Engine facts: workspace skill `bedrock-worldgen` (`06-biomes.md`, `09-structures.md`, `21-jigsaw-worldgen-policy.md`, `24-structure-placement-survey.md`).
Giant tree shapes and builders: `GIANT_MALLORN.md`. Villages: `VILLAGES.md`. Shrine, garden, memorial, watch camps: `PLACES.md`.

| Content | How | Where |
|---|---|---|
| Lothlorien biome | custom biome replacing forests, tags | "The biome" below |
| Ordinary Mallorn trees, ground flora | feature rules (native, no script) | "Ordinary Mallorn trees" below, `FLORA_DENSITY.md` |
| Village, platform Mallorn, plain Great Mallorn, root shrine | **one jigsaw structure set, the tree grid** | "The tree grid" below |
| Flower garden, leaf memorial | constrained `structure_template_feature`s on one shared site lattice | `PLACES.md` |

## The biome

| File | Role |
|---|---|
| `lothlorien_bp/biomes/lothlorien.biome.json` | server biome: climate, surface, replacement, tags, map tints |
| `lothlorien_rp/biomes/lothlorien.client_biome.json` | grass/foliage/dry-foliage/water/sky colours, fog, music, ambient sounds |
| `lothlorien_rp/fogs/lothlorien_fog_setting.json` | fog `tel_lothlorien:fog_lothlorien` (values: `ATMOSPHERE.md`) |

- **Shipped replacement:** `minecraft:replace_biomes` targets `minecraft:forest`, `birch_forest`, `birch_forest_mutated`, `flower_forest`; `amount` 0.4, `noise_frequency_scale` 1.25.
  It re-labels part of vanilla forests and **cannot change terrain**: forest terrain is why it replaces forests. Tuning result (several seeds, owner in game):
  `amount` is the dial for coverage and connectivity (near 0.5 the replaced side is one connected web); frequency only sets scale, and at 1 or below blobs exceed any forest.
  The outline follows vanilla forest shapes; a forest cannot be converted whole from JSON. Append new entries at the end of the array (inserting earlier shifts the noise).
- Rejected targets: `roofed_forest` (dark forest would likely lose woodland mansions); `plains` would widen regions most but is very common (undecided). Rivers inside the region are liked. Final region size is for testers to judge.
- **Plant colours (owner):** grass and foliage `#6fd14a`, leaf litter (`dry_foliage_color`) `#c99a3a`; `map_tints` repeats the green for maps, as vanilla does in the Cherry Grove.
  Foliage was gold `#e0b43a` before, which only turned vines and vanilla leaves brown-gold (Mallorn colours are baked in). We place no vines; they come from jungle trees at the border.
- Water surface `#2c8cf0`; music `forest`; ambient sounds: `AUDIO.md`.
- `/locate biome` returns the nearest point, often the edge: walk to the centre. The biome is 3D, so caves under a replaced forest are Lothlorien too.

### Tags decide almost everything (no `monster` tag)

Spawn and feature rules find biomes only by tag. The biome has `overworld` (vanilla ores, caves, structures, spawns), `bee_habitat` and `tel_lothlorien` (our rules).

- No `monster` tag, so vanilla hostile surface spawn rules do not match. Not covered: phantoms, patrols and raids, spawners, mobs walking in, other add-ons' mobs.
- The `forest` tag was removed once Mallorns existed (vanilla forest trees stopped). Ferns, forest flowers and forest grass belong to other tags and do not apply.
- Vanilla plants still matching: tall grass and grass, the dandelion/poppy scatter (1 chunk in 32), pumpkins (1 in 300), reeds near water, extra mushrooms. They are rare and deliberately not fought:
  excluding them needs a tag such as `plains` that also switches on villages or mooshroom spawns.

### Depth estimate (script) and the heart

Worldgen cannot see depth. `scripts/depth.js` (pure; the sampler is `depthAt` in `main.js`) probes rings at 8/16/24/32/40 blocks at the surface under each point (at most 10 blocks apart, 83 probes);
the first ring with a foreign biome bounds the border distance.

- Levels: edge (border <= 16), inner (<= 40), heart (farther); `minecraft:river` counts as inside. "Heart" means far from any border, not a designed centre.
- Runs every 3 s per player (`DEPTH_INTERVAL_TICKS` 60), never per tick. It can read as lag when crossing a border; accepted.
- `getBiome` throws in unloaded chunks: an unreadable probe stops the search and the level is the lowest one still certain (`?` in the debug bar). Probes sample at the surface.
- The cost per estimate was never recorded; it matters for natural warden and white deer spawns (`/scriptevent tel_lothlorien:depth`).
- "Deeper is richer" in flora is approximated by world-position noise zones in the feature rules (`FLORA_DENSITY.md`), independent of the border. A scripted pass keyed to `estimateDepth` is the fallback that was never needed.

## Ordinary Mallorn trees

`feature_rules/mallorn_trees_feature_rules.json`: surface pass, tag `tel_lothlorien`, 5 tries per chunk, y = heightmap. It places `select_mallorn_tree_with_litter_feature`, an aggregate:

- Tree: weighted 25 simple, 60 fancy (fancy trunk with branches), 15 mega (2 x 2 trunk), vanilla `minecraft:tree_feature` shapes with our blocks.
- Then scatters: leaf carpet (90 tries, gaussian +-5), blossoms (5), nectar blooms (8, y 2..18 above). Each cover feature is one weighted `places_block` list (amounts 4:3:2:1 and 6:3:1:1 in four directions).
- Worldgen leaves have `persistent` false and decay. Test: `/place feature tel_lothlorien:select_mallorn_tree_feature ~ ~ ~`.
- Feature rules cannot call script, so generator archetypes and platform branches exist only for saplings (`MALLORN_TREES.md`); large builds are structures.

## The tree grid

`worldgen/structure_sets/giant_mallorn.json`: `random_spread`, spacing 6, separation 2, salt 518204731 (the original giant-tree grid), linear. Each candidate picks one structure by weight:

| Kind | Structure | Weight | Chance |
|---|---|---|---|
| Village | `tel_lothlorien:elven_village` | 10 | 12.5 % |
| Platform Mallorn (watch camp) | `tel_lothlorien:tree_grid_platform` | 19 | 23.75 % |
| Plain Great Mallorn | `tel_lothlorien:tree_grid_plain` | 33 | 41.25 % |
| Root shrine | `tel_lothlorien:tree_grid_shrine` | 18 | 22.5 % |

Per village expect 1.9 platform : 3.3 plain : 1.8 shrines. These are ratios over many attempts, not a quota per biome patch; no village-per-biome guarantee.

- `tools/build_tree_grid.mjs` writes the set and the three tree structures and pools from the element list of `giantMallornPool()` (`build_structures.mjs`, kept in memory only): platform 2 variants (weight 6 each), plain 4 (9 each), shrine 1.
  `tests/tree_grid.mjs` checks weights, placement, the exact partition of the assets, per-category anchors and heights, and that no other set duplicates a kind. The set file name `giant_mallorn.json` is historical and stays.
- **Giants** (`tree_grid_*`): start height -5, `heightmap_projection ocean_floor`, `max_depth` 1, terrain adaptation `none`, biome tag `tel_lothlorien`, reach 116.
  `ocean_floor` measures from the lake bed: on land it equals `world_surface` (structures run before trees exist), on water the trunk stands on the bed (owner, after a tester found a giant hovering over a river).
  A lone giant in a small all-water patch still happens, and a deep lake can submerge the lower crown (wiki limitation `tel_lothlorien:great_mallorn/lake-sites`).
- **Village**: start height -17, `world_surface`, `max_depth` 2, horizontal and vertical limit 116, one rigid build at one height. A runtime script repairs what the rigid jigsaw cannot (`VILLAGES.md`).
- Gardens and memorials are not in this set: `SITES` in `tools/site_feature.mjs`.

### Limit: independent starts can overlap

Owner decision: after the fixes were tested in a new world, the tree grid is accepted as "as good as we can make it", overlaps included. Where starts overlap, a build can be cut (`TODO.md`).
Bedrock has no native way to reject a start near another structure (`biome_filters` is the only start filter; no exclusion list as in Java mods). Alternatives and why not:

- One shared set spaced for the village's reach (116 + finishing margin): 17 to 47 times fewer candidates than the grid. Owner: too rare.
- Coordinated multi-build groups look artificial; scripted placement on approach (builds popping in) is rejected too. Native generation only.
- `minecraft:protected_blocks` processors only preserve blocks, leaving later builds partial; owner: "every build should be complete".
- A constrained `structure_template_feature` rejects a whole template at an obstacle, but a feature is cut at chunk borders, so only builds that fit one chunk qualify (garden, memorial). Big saved trees stay jigsaw.
- Pool list elements are rejected by the loader; only empty, single and feature elements parse. Direct single-template jigsaw children generate complete (8 of 8 natural sites checked by the owner).

## Terrain and water decisions

- Terrain adaptation is `none` everywhere; every build is rigid. Slopes are handled by deep roots and buried foundations, not by bending the build.
  Terrain-matching links did not solve slopes; the engine's mixed-projection handling already fixes the one-block sink (no compensating offset).
  Not used (owner, after the survey of other add-ons): deep piles in templates, "Beard" adaptation (conflicts with deep roots), village streets at individual heights.
- Village supports reach the ground whatever the height: root down, root flare and loop piers search the whole overworld height (`WORLD_HEIGHT` 384 in `village_repair.js`, `LOOP.pierMaxDepth` in `village_loop.js`).
  In water (owner): roots start on the bed, never at the surface, whatever the depth; trunks and pillars are bare under water. The central tree gets a harbour, or its pond is filled (`VILLAGES.md` "Harbour").
- **Trunks on lower ground** (owner): only the trunk section goes down, and the baked root flare moves from its nominal height to the real ground (`planFlareDownGen`; from 2 blocks of drop on), column by column along a slope, onto the bed in water.
  Before, the flare stayed as a thick ring halfway up, its whole footprint was filled to the ground, and the braces under the lowest decks were mistaken for trunk and carried down as log walls.
  The bare part of a stretched trunk (more than 8 blocks) gets short bent branches with leaf tufts every 6-8 blocks on changing sides (`planBareTrunkGen`, `BARE`; owner chose this over ivy, which stays the look of small supports):
  never under water or within 5 blocks of water or ground, never on the rope side. Checked in the simulator and renders; not yet seen in game.
- **Light-block shield:** explicit air up to three blocks above anything solid in village pieces is `minecraft:light_block_0` (`shieldHeadroom`, `tools/build_village.mjs`); tree-feature leaves may replace air, never a light block.
  It protects only during worldgen: the runtime builder clears every `light_block_0` of the village after building and furnishing (`village_clear.js`, last step of `loop_marker.js`), so beds work. Trees from chunks generated later can still put leaves at the rim (owner-accepted). `light_block_1..15` (spawn lights) are never cleared.
- Gardens and memorials: `tools/ground_skirt.mjs` and the feature templates put soil under the footprint; the grass or deck row is level with the terrain top. Water sites are refused by the feature allowlist; jigsaw builds cannot exclude water, so villages may stand at lakes.
- A structure does not set a biome. `inBiome` (Harmony, Renown) accepts village territory through `village_area.js`: the first loop marker records a search box, and only Mallorn planks, heartwood, slabs or stairs within two blocks horizontally of a 5 x 5 column query count (natural logs, leaves and empty margins do not). Biome colours and fog are unchanged; the API has no biome setter.
