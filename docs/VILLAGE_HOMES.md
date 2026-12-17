# Village homes: furnishing, skirts and pots

Each tree node carries a home pavilion; when a village is populated the script furnishes it for its profession. The owner accepted the finished villages [in game]; no separate engine-state certification is claimed.
Runtime sequence and the other village rules: `VILLAGES.md`. Look and owner rules: `design/village_style.md` sections 6 and 7.2. The central Hall and reading circle serve the Loremaster: `design/village_central.md`.
Code: `scripts/home_furnish.js` (pure, shared with `tools/village_sim.mjs`, tests and `tools/build_furnish.mjs`), `scripts/village_populate.js`, `scripts/planter_panels.js`. Suites `village-furnishing`, `village-polish`.
Furnishing happens once at population; populated villages are not refurnished.

## Finding and filling a pavilion

- `findHome(at, post)` finds the pavilion from live blocks: the gold marker lantern (`elven_lantern_heartwood`) at deck +3, 2/3/4 cells from the elf post along the pavilion's depth axis, the k x k deck square and the outer corner posts.
  It returns the frame of `tools/village_dress.mjs homeFrame` in world coordinates. `siteOf` gives the assignment (`assignHomes`, room = k >= 5) the pavilion's square, else the old `homeSite`.
- **Area:** interior u 1..k-2, v 0..k-2 at +1 and +2, minus the post cell and the door lane. The whole aisle column u = cu stays free (pavilions on the deck rim are entered from the trunk side only).
  A group that would wall in a walkable cell, or meets a block, moves to the nearest free cell or is dropped; odd k also tries the mirror image. A group is placed whole or not at all (a bed's two halves, a post with its banner).
- **Sets** (`SETS`): healer, gardener, woodwright, lamplighter, each for k 4, 5, 6, 7 (k >= 8 uses 7; none below 4). Layouts are written once in frame coordinates and turned in code; every orientation state comes from the frame vectors, nothing relies on a structure rotation.
  The healer keeps its approved layout.

| Profession | Furnishing |
|---|---|
| Healer (white) | k 4: cauldron of water, brewing stand. k 5 adds athelas planter, straw bed, barrel with 3 lit white candles, white rug. k 6: white banner post, bed-side candles, two herb planters (athelas, niphredil), rugs, decorated pot. k 7: second bed, barrels with decorated pots (the bottle shelf), four planters, candle groups. Candles lit: the healer works at night. |
| Gardener (green) | composter, cauldron of water (the watering vessel), moss planters with Lothlorien flowers (about a quarter pretty vanilla ones), ferns, bushes, flowering azalea, planted flower pots on barrels, decorated pots on the floor, two green cushions; k 6/7 a post with the original watch banner. |
| Woodwright (gold) | fletching table with a heartwood slab top, stripped logs lying sideways (2 high + 1), a post with an `elven_rope` hank over a barrel, barrels, planted pots, yellow cushions; k 7 a watch banner post. |
| Lamplighter (bright) | firefly jars, standing lanterns on barrels, a lantern bough (2-4 silver and gold lanterns on `waxed_oxidized_copper_chain` at +3 from the roof over a barrel; dropped when there is no roof block at +4), lit white candles, white cushions; k 6/7 a white-bordered banner post. |

- **Owner rules:** nothing floats (support scan in tests and sim); no lantern beside a fence; nothing hanging below +3 over a walk cell (the chain at +3 is the only thing besides the marker lantern; `findHome` ignores it); decorated pots only on the floor, planted pots only on barrels, never on rails inside;
  seats are cushions; the original watch banner is the main banner.
- **Basin:** the style guide's one-block stair basin (water + four stairs) needs a plus of five free cells; the furnishing area never has one beside the free aisle column, so the vessel is a cauldron. A stair basin would need another place or giving up the aisle.
- **Pre-built structures** (`tools/build_furnish.mjs` writes 35 files into `structures/tel_lothlorien/furnish/`) because script cannot set these: banners (4 designs: healer, watch, lightblue, white; 4 facings), planted flower pots (14 plants incl. empty; the plant is block entity data) and cushions (5 colours; an actor on a structure-void cell).
  A cushion is placed only when none stands in its cell yet. Roofed view bays have two adjacent cushions; pots and firefly jars move to nearby free rail positions to leave the view clear, or are omitted.

## Moss-bed skirts (thin trapdoor borders)

- `planFurnish` returns a separate `panels` list after the furniture layout. Moss beds get open trapdoor borders on every available side (path-facing and off-deck sides supported by moss included); occupied furniture and cushion cells stay free. The skirts may extend onto the neighbouring aisle or one-cell margin; they reserve no furniture cells.
  The writer applies them after furniture and structures, skips existing cushion actors, and completes adjacent static beds.
- **Walking model:** only correctly facing open Mallorn trapdoors mounted against moss count as thin skirts in walking, lighting and bridge models: an open panel is 2.92/16 thick, two opposite leave 0.635 blocks for the 0.6-wide player. Other screens and closed trapdoors are obstacles. The skirts stand on `light_block_0` beds, intact and walkable [in game].
- **Elves jump over open panels** [in game: seen in the owner's world] and a hop needs headroom, so a skirt in a 1-wide link can box in an elf post or a deck (offline hop model; the cause of cut-off cells was never proven in game; `bedrock-mobs` `pathfinding.md`). Two generator rules, **new villages only** (existing ones untouched; the 1-2-cell nooks stay: owner):
  1. `planFurnishGen` (`keepLinks`): no runtime skirt in a home's door lane (the marker lantern hangs over it), and none that is the only link, skirts counted as obstacles, to a deck cell of the pavilion square or margin that was reachable from outside before. The structure builder reserves the whole home interior in `village_polish.mjs finishDressing`.
  2. `tools/village_dress.mjs` `bothSidesSkirted`: no rim planter (`rimDressing`, `dressBalcony`, `dressLookout`) whose skirts would fill the cells at both ends of its row with a rail or no deck beyond one end (the 3-wide trunk-rail lane of `combo_node_e_*`, `balcony_braced`, `lookout_01`). Trunk-foot L beds and garden islands are not covered.
- **Pots instead of rejected beds** (owner: "the pots fill the empty floor; a bed takes several blocks with its trapdoors, use something of one block"; `bedPots`): where `bothSidesSkirted` rejects a bed, each former bed cell gets one flower pot (a Lothlorien flower, about a quarter vanilla) with probability 0.8, on the deck floor, also against the rail.
  Elves and wardens avoid `minecraft:flower_pot` (`blocks_to_avoid`), so a pot is no step onto the rail. A cell stays empty when a pot there would cut the walkable cells apart or stand in a 1-wide lane (`potKeepsLinks`; earlier pots count as obstacles). Own random stream per bed. No skirts, rail-post items, jars or decorated pots come from this function.
- Homes at runtime get no extra pots: the designed layouts carry them, and only about one panel per village is dropped there (limit; the owner may ask again).
- Tests: `village-simulation` (30 seeds: no skirt in a door lane, every home post leads out with skirts as obstacles), `village-polish` (shipped `combo_node_e_*`, `balcony_braced`, `lookout_01`; floor pots never cut the deck or stand in a 1-wide lane).
