# Elven villages at runtime

What the scripts do after the jigsaw has built a village, and the rules they keep. The owner accepted the finished villages [in game] ("villages done").
Changes are one-shot: existing structures do not regenerate.

- Pieces, connector standard, pools, generator toolkit: `design/lothlorien_jigsaw_settlement.md`. Style rules: `design/village_style.md`. Central tree: `design/village_central.md`.
- Homes, furnishing, skirts and pots: `VILLAGE_HOMES.md`. Elves and their posts: `mobs/elves.md`, `design/elven_inhabitants.md`. Where villages generate: `WORLDGEN.md`. Step budgets: `SCRIPT_PERFORMANCE.md`.
- Suites (`.\mods suites lothlorien`): `village-structures`, `-planner`, `-repair`, `-simulation`, `-clear`, `-residents`, `-checks`, `-furnishing`, `-polish`, `-budget`, `-area`, `rail-mender`, `forest-floor`; `village` runs all.

## Sequence

1. **Trigger** (`scripts/loop_marker.js`). Tree and platform pieces carry `tel_lothlorien:loop_marker` entities (one per straight rim run, a fallback on the lowest rail cell; crowns none).
   The first marker that loads or spawns (`entityLoad`/`entitySpawn`, `START_DELAY_TICKS` 5, serial queue) starts ONE run for its village. A village's first marker records its territory; later markers inside it write nothing.
2. **Ticking area** (`discoverVillage`, `village_planner.js`). Round 1 covers 48 blocks round the first marker, later rounds the chunk-aligned hull of the known markers plus a margin of 32 (28, 24 when `hasCapacity` says no), until no new marker appears (`AREA.maxRounds` 8).
   After 40 settling ticks the markers are read again (late ones: [in game] 43 found, 44 removed) and the area grows on if there are new ones. Over quota the last area that fitted is loaded again, so the plan never reads unloaded chunks.
   The previous area is removed once the next is up, always in `finally`. The quota is `maxChunkCount` 300; 2-3 rounds are typical [in game]. Over quota with nothing loaded: "over chunk limit", 3 tries per marker.
   The village list (territory and done-list `tel_lothlorien:village_plans`) keeps 256 villages (`AREA.maxDone`).
3. **Selection** (`village_planner.js`, `PLAN`). Candidates: exit-exit, exit-side, side-side, plaza, L. Eligible when a link saves at least 30 walking steps and is 2.5 times shorter.
   Value = min(steps saved, 140) - 2 x length - kind cost (exit 0, plaza 3, side 3, side-side 6, L 8) - 6 for a landing - 0.5 |offset|; minimum value 10.
   Greedy: take the best, build its real plan on an overlay world, enumerate again; spread penalty 15 within 12 blocks. **Budget 3 links** per village.
   - **Merge joins** (`findMerges`/`planMerge`): two pieces whose decks touch or sit one cell apart are opened into one deck along facing rim pairs. They run first, **cap 6**, outside the budget; skipped when an open walk under 10 steps already joins the decks.
   - **L-joins** (owner: no big L shapes): total length at most 16, each leg at most 10.
   - Builders: arched slab bridge (5..17 between rows); two bridges with a 5 x 5 landing on a log pier for spans up to 30; plaza deck over the rectangle of two facing exits at distance 1..6; L with a landing.
   - A pier never ends on another deck or its rail (`planPierGen`, `onDeck`): a long span moves its landing off the middle until the pier misses it (`landingSplits`), otherwise the join is refused. Bridges crossing above each other are wanted (owner).
   - A NEW kind of join is refused within 2 cells of another structure's deck; only air and leaves are crossed; every join keeps light >= 8 and the walk rules.
   - Constants: `PLAN`, `AREA` (`village_planner.js`), `LOOP`, `PLAZA`, `MERGE` (`village_loop.js`).
4. **Build** (`loop_marker.js`, `village_build.js`): plans (yielding between candidates), builds all picks in one `system.runJob` with 2 ms slices (`JOB_SLICE_MS`, a time check every 16 writes), then mends fence links, removes all markers in the area and writes the done list.
   Trap: `done?.(await planVillageAt(...))` skipped the call when `done` was nullish.
5. **Repairs** (`village_repair.js`, `repairGen`; plans written like links): the water under the central tree ("Harbour" below); *rope fit* (turns buried lowest pieces back into terrain and hangs more pieces to the ground, at most 24, stops at water or leaves);
   *root down* (`planRootDown`: the trunk to the real ground, its baked flare moved down with it: `WORLDGEN.md`); the pillars' *root flare* (`findPillar` from the markers, `findPillarsGen` from the logs, so a lost marker costs no pillar; `planFlare`: a plus of logs under the deck, scans four columns to the ground or the bed under water, 2-4 sides chosen by a position hash, no root cell with more than 2 wood neighbours);
   *bare pillar foot* (`planPillarClear`, `REPAIR.PILLAR_LEAF_CLEAR` 4; owner: "the leaves shouldn't start at the ground level, like trees"; in water bare from the bed to 4 above the surface; leaves shut in by a bank stay, else holes); then forest floor and rails.
   Pillar life and crown fit are generator work (`decoratePillar`, `buildCrown(..., fit)`, `bareBranchEnds`: `design/lothlorien_jigsaw_settlement.md`).
6. **Population** (`village_populate.js`, `elf_village.js` `populateVillage`), still inside the ticking areas, as a job: the posts query, then one elf spawn per step with its pavilion furnished in steps (at most 128 reads, 16 writes, one structure placement or spawn per step),
   so elves and furnishing appear over about a second after the bridges instead of in one frame. The posts go last. Professions: `elf_rules.js` `assignHomes`.
7. **Shield clear** (`village_clear.js`, last step): see "Beds".

## Harbour (central tree over water; owner)

`village_harbor.js`, pure; run by `repairGen`. A village cannot be kept off water, so the repairs look at the water under the rope:

- **Pond** (`planPond`): at most `POND.area` 150 surface cells, joined also over corners and through roots: filled with grass and dirt (`POND.fill` 8 deep) before the trunk is rooted. Owner: a few blocks of water are better filled in.
- **Lake or river** (`planHarbor`, after trunk and rope): a rounded landing of silver planks with a heartwood edge one above the water at the foot of the rope, a slab jetty half a block lower on one side, log piles to the bed, lamps, rails, seats, a boat with its bow outward.
  The table constants are the picture the owner approved. One hidden `light_block_13` over the landing keeps every walk cell at light >= 8.
- **Fit:** the jetty needs open water on its side, else it is mirrored, else there is only the landing. Roots standing up through the landing in shallow water make way; a log that goes on above the headroom (trunk, pillar) does not.
  No harbour if the way from the rope to the edge is blocked or the shore takes more than 12 of the 32 landing cells.
- **Rope:** the landing plank replaces the rope's lowest piece; `ropeRests` (`village_blocks.js`) keeps the rope above hanging, else `ropeRemainder` (`support_motion.js`) drops all of it [in game].
- **Things:** planted pots, cushions (`furnish/` structures) and the boat are placed by `placeThingsGen` (`village_populate.js`), one per step, once: a taken boat does not come back.
- Boat yaw: the bow lies 90 degrees left of the entity's yaw (yaw 0 = bow east). Landing, rope and pond fill [in game]; jetty and boat untested.

## Rules and owner decisions

- **Light** (`village_loop.js` `lightFill`; owner decision): bridges (`planLights`), plazas (`plazaLanterns`) and merges (`mergeLanterns`) share ONE rule. Start from the existing emitters, find the first walk cell below `LOOP.lightTarget` (8) in a fixed scan order, put a light on the allowed candidate nearest to it
  (bridges: the hidden `light_block_14` above the walk strip or a rail post; plazas and merges: the light on the nearest rail post top), update the light field round that one light, repeat. No candidate within reach of a dark cell is the "cannot light" error. One round per job step.
  It replaced a "light that helps most" greedy: same villages, links and repairs, but different (invisible) hidden-light cells and about 50 % more of them. The bridge safety counts the hidden lights alone (a visible lamp may be broken). Not verified in game.
- **Hidden lights have no Vibrant Visuals colour** (owner): the villages' `light_block_1..15` keep the standard light colour. A pack may colour vanilla blocks, but it would apply to every light block in the world, other builds and add-ons included.
- **Beds.** In villages generated before 0.9.0 beds can say they are obstructed, also beds a player places there: the worldgen headroom shield `light_block_0` ringed them (seen [in game] on the healer bed after clearing its ring).
  The runtime builder now replaces EVERY `light_block_0` of a newly built village with air as its last step (`village_clear.js`, after planning, writing and populating, inside the ticking areas), so any bed works there. Villages already built keep their shield (no command, no migration: owner decision).
  A few leaves from later-generated trees may appear at the rim (accepted). Spawn lights `light_block_1..15` are never cleared. (Wiki: `tel_lothlorien:elf/village-beds`.)
- **Fence links** (`rail_mender`, `rail_connections.js`): wood posts continue down to the deck. Generator and runtime share one explicit fence-target policy (incl. Mallorn slabs and moss). Repairs follow furnishing, bridges and local player edits, never poll idle, and keep unloaded directions as they were.
  Repair jobs are finite and serialized. A broken or TNT-hit link repairs essentially instantly [in game].
- **Closed mouths:** unused flat connector mouths get rails when no onward surface exists, including at the lower half-step; existing bridges and stairs stay open.
- **Merge joins** are one block wide when the cap pair is staggered ([in game]: owner "not super pretty, but works"). Widening them (fill the notch so the passage is about 3 wide, rails following, light >= 8; `planMerge`) is an open wish.
- Existing blocks suffice: no new lamp cord, basin, leaf roof or screen block. Stair basins occupy suitable decks; cramped homes use cauldrons.

## Performance

- Village foliage is persistent (it never decays; natural trees keep normal decay). Leaves have no random tick (event-driven decay); persistence alone cut a production sample of 100 leaf ticks from 6,034 mocked world reads to zero.
- Counting actual lamps, jars, berries and lit candles cut hidden lights across the 34 templates from 251 to 150. Non-debug players skip the periodic depth cache.
- Initial generation uses 2 ms cooperative slices, 16-write batches and yielding walking-distance searches (one native call may still exceed a slice). Slow initial building is acceptable; lag in an already loaded village is what matters.
- Offline, `tools/village_light.mjs` `addHiddenLights` raises the light field incrementally on a typed array (exact: the pieces come out byte-identical; a test ties `lightGrid` to the shared flood fill). `node tools/build_village.mjs` takes about 3 s.
- The write phase is one pass over every planned cell, then one fence mend of every written cell and its four neighbours.
- Loaded villages held 20 TPS in owner-run samples (p99 gap 65 ms, none above 100 ms); the owner accepted them. They show cadence, not FPS or callback CPU. Later work: `SCRIPT_PERFORMANCE.md`.

## Offline coverage

- `node tools/village_sim.mjs [seeds] [first]` assembles villages with the Java algorithm from the real structures and pools (geometry checked against a real save), runs the planner and all checks: connectors, rails across joints, crown continuity, overlaps, termination, 3D walkability, ropes, leaf decay.
  Seeds 1..40 give 40 distinct layouts with no failures; 300 seeds take about 80 s and must stay at 0 failures.
- Furnishing and skirt checks use the runtime's own free-cell tests (`isFree`, `PANEL_AIR`), so the `light_block_0` shield counts as free; real lights `light_block_1..15` never do.
- Regressions cover seats, wood supports, fence targets and edits, unload safety, planter coverage (healer and gardener in all four orientations and sizes k 4..7), cushion protection and bridge preservation.
- Inspect a saved world without the game: workspace `tools/world_scan.py "<world>" --dump X0 Y0 Z0 X1 Y1 Z1 <dump>.json` (render with `village_render.mjs dump`); `--actors tel_lothlorien:loop_marker --json <markers>.json` gives marker positions.
- Technique for the final pass and loaded-scene cost: `bedrock-worldgen` `20-structure-polish.md`.
