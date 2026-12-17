# Elven village: pieces, connector standard, pools, toolkit

How the jigsaw village is built and how to change it. The village itself was accepted by the owner [in game] ("I think it is finally working!").
Generator: `node tools/build_village.mjs` (deletes and rewrites `structures/tel_lothlorien/village/*`, the pools and the structure; byte-stable), then `.\mods verify lothlorien`. Modules, adding a piece type, previews: `village_toolkit.md`.
Engine facts: `bedrock-worldgen` `10-jigsaw-pieces.md`. What the scripts do afterwards (planner, repairs, population): `../VILLAGES.md`. Where it generates: `../WORLDGEN.md`. Look: `village_style.md`.

## 1. Design

- **Jigsaw grows a tree, a runtime planner adds loops.** Worldgen (`max_depth` 2) builds the central tree (`central_mallorn_01`: rope to the ground, the only ground access) -> `combo_<node>_<face>_bridge_<L>` pieces
  (ONE piece = a slab-arched straight bridge 7..15 + the tree it leads to, so a bridge never ends in the air) -> exits ending in `railing_end`, `balcony_braced` (on its own log pillar) or `lookout_01`.
  Trees are a platform piece plus a rollable crown piece (`crown_*`), two-level towers with a slab spiral stair, giant-Mallorn style trunks.
- **Standing rules** for every walk surface: light >= 8 (lanterns), headroom >= 1.9 (also over the NEXT stair tread), a free ring round the trunk on stair decks, continuous rails (stepped on arches) that win over leaves,
  a bridge body never one slab thin, everything supported (pillars or braces, no floating balcony), half-block steps only.
- `elven_warden` (village group) and `rail_mender` markers are template entities of the pieces; `loop_marker` and `elf_post` entities too (below).
- Generated villages are rigid: one height, terrain adaptation none; slopes are handled by runtime repairs (`../VILLAGES.md`, `../WORLDGEN.md`).

## 2. Owner decisions

| Decision | Quote |
|---|---|
| Ground access is the Elven rope on the central tree only | |
| Slab arches preferred; no ramps; height changes are stairs winding round a trunk (lower + upper platform, +8) | |
| Bridges leading nowhere and hanging balconies are rejected | |
| Combos use straight bridges only | dog-legs "ugly and unnecessary, it could have been straight" |
| A lit, vivid city; monsters must not spawn on decks; loops | |
| A runtime loop planner, triggered at the first tree discovered; "just jigsaw + planner", no hybrid | up to 3 extra links per village |
| No big L shapes (cap 16 total / leg 10) | the first run's delay was "tolerable" but long |
| Houses: deferred until the jigsaw was polished; done as pavilions (`../VILLAGE_HOMES.md`) | |

## 3. Connector standard

Checked by the generator (`checkConnectors`) and `tests/village_structures.mjs`.

- One `minecraft:jigsaw` per connection in the deck layer on the outer face of the piece box, in the middle of a 3-wide walk opening, facing outward. `name` `tel_lothlorien:village_deck` (tower upper-level connectors `village_deck_hi`, parent only), `target` `village_deck`, joint `aligned`, `final_state` planks.
- Cross-section: deck under 5 cells, walk cells -1..+1 with 3 air above, rails (`tel_lothlorien:mallorn_fence`) at +-2; `writeRails` stores `minecraft:connection_*` states. Heights: `FLOOR_H` 16, `LEVEL_H` 8, `ROOTS` 18. Pieces are `rigid`. The box is the collision shape: nothing sticks out.
- A tree is a platform piece plus a crown piece: the platform has an upward jigsaw (joint `rollable`, name = target `tel_lothlorien:village_crown`, final state plain mallorn log) on its trunk axis 5 above the highest deck; the crown box starts 6 above the deck.
- Only vanilla-namespace states (`minecraft:block_face`, `minecraft:connection_*`) turn with a rotated piece; `tel_lothlorien:*` states do not (the rope uses the structure-only twin `elven_rope_hanging`).
  Bedrock may drop a fence link toward the later-placed neighbour: `rail_mender` repairs it once on load (own fences only).

## 4. Pieces (`tel_lothlorien:village/<name>`, 34 files)

| Piece | Box x * y * z | Connectors |
|---|---|---|
| `central_mallorn_01` (start: 23 x 23 octagon court, round trunk, rope, anchor) | 23 x 48 x 23 | 4, points at combos; crown pool `crowns_central` |
| `combo_<node a..f>_<face>_bridge_<L>` (17) and `combo_tower_<a..c>_...` (6) | 11-17 x 40 (tower 48) x 18-32 | 1 entry + 1-4 exits |
| `crown_small / medium / large` | 15x16x15 / 17x20x17 / 21x24x21 | down jigsaw |
| `crown_central_a / b` | 33x34x33 / 27x30x27 | down jigsaw |
| `crown_tiny`, `crown_nub` (last resorts) | 7x8x7, 5x8x5 | down jigsaw |
| `balcony_braced` (rim balcony on a log pillar with 8 braces), `lookout_01`, `railing_end` plug | 7x44x7; 11x38x11; 5x2x1 | 1 |

- **Trees:** `flet_mallorn.mjs` shapes (`roundFoot`, `bentBranch`, `trimFarLeaves`); trunk 3 x 3 (central round), root flare at nominal ground, logs down to `ROOTS`, woven struts under each deck. Crowns keep the trunk up to 40 % and taper, 7-14 bent branches with blobs.
- **Bridges:** surface in half blocks `k(z) = min(z, L-1-z, top)` (top 2 for L <= 7, 4 for L >= 9), even k planks, odd k bottom `mallorn_slab`, every step 0.5 block. `scripts/village_bridge.js` `bridgeShape(length, offset, rise)` is shared by generator and runtime planner.
- **Spiral stair** (towers): the 16 ring cells round the 3 x 3 trunk, one half-step per cell; walkability rules (owner) are enforced by `.claude/skills/bedrock-worldgen/scripts/structure_walk.mjs` inside `build_village.mjs` and a shipped-piece sweep in `tests/village_structures.mjs`.
- **Pillars** (`decoratePillar`: ivy, canopy, thin branches; wood is never a mass, the generator throws when an added log has more than 2 wood neighbours). `buildCrown(..., fit)` scales branch-tip blobs 1.0 to 0.5 until nothing lies in the outermost layer.
  `bareBranchEnds` (a horizontal log with at most one log neighbour needs >= 6 leaves within Chebyshev 2) is checked for every piece.

## 5. Pools and structure

| Pool | Content (weight) | Fallback |
|---|---|---|
| `start` | `central_mallorn_01` | none |
| `combos` | node combos 3 each, tower combos 5 each; early ends `railing_end` 10, `balcony_braced` 6, `lookout_01` 2 | `exits` |
| `exits` | `railing_end` 4, `balcony_braced` 2, `lookout_01` 1 (`EXIT_WEIGHTS`, `EARLY_END`) | `plugs` (`railing_end`) |
| `crowns` | large 3, medium 2 | `crowns_fallback` |
| `crowns_fallback` | large 48, medium 32, small 4, tiny 1, nub 1 | none |
| `crowns_small` | small 24, tiny 1, nub 1 | none |
| `crowns_central` | central a 2, b 1 | `crowns_small` |

- **Structure** `tel_lothlorien:elven_village`: `max_depth` 2, `start_height` -17 (Bedrock's `world_surface` is the top solid block, so -17 puts tree y 0 on the first air cell), `terrain_adaptation` none, `max_distance_from_center` 116, start anchor `tel_lothlorien:village_anchor`.
- Wardens per piece (`WARDENS`): central 2, nodes b, c, f and towers a, c 1 each.

### Crown stars and the end of stub trees

- **Stars** (`addCrownStars`, `village_mallorn.mjs`; style guide section 5): lanterns (gold `elven_lantern_heartwood`, silver `elven_lantern`) hang on 1-2 links of `minecraft:waxed_oxidized_copper_chain` under the leaf blobs, preferring the outer, lower leaves (where they are seen); box margin |x|,|z| <= h - 1, y <= H - 2.
  Lanterns per crown: small 2, medium 3, large 4, central a 10, central b 8, tiny 1, nub 1. Froglights (verdant and pearlescent alternating) replace a leaf cell **inside** a blob: at most one open face, never the top one (owner rejected bare white cubes on the Hall roof), only where no leaf loses its path to wood.
  Fruit per crown: small 1, medium 2, large 3, central 3 each. `supportCheck` accepts a froglight held by >= 5 leaf or wood neighbours ("glowing fruit"). Central crowns also get 2 `spore_blossom` under the lowest boughs.
- **Why a crown is refused:** a crown piece is a box starting at the jigsaw cell, 6 above the deck; every refusal was a box-box overlap with a neighbour (another tree's crown box, a tower combo box, a railing end or node box). `crown_small` (15 wide) is too big for these gaps; a 7 x 8 x 7 box fits almost always.
- **Fallbacks:** the two last-resort crowns `crown_tiny` (tapering trunk, leaf cap, gold lantern on a chain) and `crown_nub` (hand-built cap) sit in the fallback pools, the other crowns weighted so they are picked first nearly always. The jigsaw fallback is one level only.
  When the refused cell lies inside a neighbour's crown box no piece can start at all, so every tree piece ends in a **leaf cap** (layer deck + 4 ring, deck + 5 section and ring, persistent leaves; only the jigsaw cell stays a log): a refused crown leaves a rounded cap, not a bare trunk. Nothing above deck + 5.
  The simulator fails a refused crown jigsaw without a leaf cap beside it ("stub tree").
- Known limits: a crown beside an upper-level balcony or bridge, or a tower combo box 6-7 blocks from the trunk, may find no room (a small fallback crown, about 0.6 per village in the simulator); stacked towers climb 8 per step (the sim peaks at 3 levels);
  the walk checker treats a rail post above a half-high surface as a barrier cell.
