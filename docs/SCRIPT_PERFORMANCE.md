# Script performance

How the mod's scripts keep their cost low and what is still unmeasured. General engine lessons (GC pauses are allocation-triggered, string keys cost, native sort, job budgets, first `sendMessage` about 130 ms is accepted):
workspace `.claude/skills/bedrock-scripting/references/performance.md`. The weakest device (a tablet) sets the target; a hitch on the owner's PC is a defect.
**Nothing here was measured in game unless it says so**: the numbers are offline (QuickJS-wasm harness, counting mocks) and call counts.

## Standing rule: no single call grows with the world

Every job step stays within: pure JS <= 3 ms (QuickJS harness), <= 128 native block reads (about 1.5-2 ms), <= 16 block writes, <= 1 `structureManager.place` / `spawnEntity` / `getEntities`, <= 8 entity removes,
`getBlocks` <= 64 x 64 x 1, `fillBlocks` <= 16 x 16 x 64. One engine job call is `JOB_SLICE_MS` (2 ms) of inner steps plus one more inner step, so every inner step must be small by construction.
A step over budget in the real world is logged and fixed as a case (owner decision), not capped. Tablet freezes were closed by the owner: they also happen with a nearly empty script add-on, so they are not this mod's.

| Work | How it is bounded |
|---|---|
| Village build, populate, shield clear | `sliced(gen, JOB_SLICE_MS)`; every yield is labelled (`yield "realize"`), the debug lines print the slowest step, most reads and steps over 3 ms by label; the DIAG wrapper appends the label to the `runJob` entry |
| Reads inside generators | `at.size()` counts fresh native reads; `pace(at)` (`village_geom.js`) says when ~48 fresh reads or 32 iterations passed; `prefetchBox` reads a box in such steps so the code after it runs on memoised cells (a deep valley costs more steps, not a longer step) |
| Full-layer scans (merges, rope, trunk, unused exits) | `Dimension.getBlocks` with `includeTypes` on one-block-high volumes in tiles of at most 64 x 64, a yield between tiles (`layerCells`, `village_geom.js`); no fallback if the query throws (the run ends in "gave up") |
| Light greedy | one `lightFill` for bridges, plazas and merges (`VILLAGES.md`), one round per step; reach found once per candidate, numeric grid indexes |
| Shield clear | one `fillBlocks` per chunk column and Y slice (<= 16 x 16 x 64) over the marker decks' Y range minus 4 / plus 16; a yield after each call; once per village inside the ticking areas |
| Sapling growth (`trees.js`) | <= 120 reads and <= 16 writes per step; `buildBigMallorn` is a generator yielding once per x slice of a blob; `growTree` first yields the trunk height for the synchronous room check (<= 104 reads) |
| Leaf decay search (`leaf_decay.js`) | marks <= 16 writes and <= 128 reads per step (`STEP_READS` 120, `PURE_STEP` 256); a yield after the search; cells within 6 blocks of the first are batched |
| White deer gift-spot search | steps yield when the next probe could pass 128 calls (a probe costs <= 3 for the biome, <= 52 = `GROUND_CALLS` for a column) |
| Rail mender | `MEND_CELLS` 16 cells per step, a job started by a 2-tick timeout |
| Elven rope | removal: 128 reads + 16 writes per step; extension: `hangRope` at most `EXTEND_PIECES` 12 pieces per step (the first step runs inline, the hand pays at the end of each step); explosion: `blockExplode` only appends to a list, one job removes the pieces |
| Support check after a blast (`support_motion.js`) | positions queued, `invalidate` stays in the callback, `resetAround` runs in a job (<= 96 reads, <= 10 removals per yield); a rope that loses its wall is removed by its own job |

Traps found while meeting this rule:
- String template keys, `[x,y,z]` arrays and a kept distance map per start in the walk BFS (`walkDist`) were the most allocation-heavy code of the build, so the allocation-triggered GC paused inside it. Use numeric keys, flat arrays, one reusable map and stop when every goal is reached.
- The remaining steps over 10 ms in the harness are GC or wasm-memory pauses in steps that do almost no work, at a different position every run (one full collection of the ~30k-object live heap costs 15-25 ms there): fewer allocations make them rarer, only a smaller live heap makes them shorter.
  A step that repeats at the same index on two runs and does real work is code; tell them apart by whether the step does work.
- The planner's block-read memo was one `Map` entry per cell (watchdog warning "High memory usage": 100 MB warning, 250 MB shutdown for all packs together); it is now a name palette plus one `Uint16Array(256)` per 16 x 16 slice and height, and the planner releases memo and overlay after the write loop.
- `sortXZ` / native `Float64Array.sort` on packed numeric keys instead of comparator sorts of object lists (forest floor, layer fence cells).
- Village debug lines are built only while the debug switch is on and logged per phase, never per tick.

**Acceptance still open (offline only so far):** a clean PC DIAG run of a fresh village (no `loop_marker` job call over 5 ms, no gap, debug lines with `slowest step <= 3 ms`); real step times and the wall time of a fresh village; whether the GC pauses seen in QuickJS appear in the game; the real cost of the shield clear (`clear` debug line) and of the depth estimate.

## What runs on timers

Callback load is light and bounded (about 20 timer callbacks per second per player). Everything else is event-driven.

| Timer | Interval | Work |
|---|---|---|
| Depth estimate (`main.js` `updateDepth`) | 60 t (3 s) | 83 biome probes per player (`WORLDGEN.md`); inside-the-forest yes/no checks use `isInside` (one biome read at the centre; only a river centre falls back to the full estimate) |
| Harmony (`harmony_game.js`) | 20 t | band, tags and the action bar only on triggers; band tags are written on change |
| Falling leaves (`main.js` `fallLeaves`) | 12 t | |
| Rope entry probe (`elven_rope.js`) | 4 t | at most 10 block reads per player per second away from rope (was 40); entry can take up to 0.2 s and brief contact between probes can be missed; climbers run every tick only while climbing |
| Pressure plates | native block tick 4 t | local occupancy query; no collider and no reliable enter/leave event exist, so no cheaper way; not worth colliders or helper entities |
| Shops (`trade.js`) | 10 t | one native elf query within 6 blocks per player; band/rank reads lazy; one property read per elf and no swap event unless the table key changes |
| Healer (`healer.js`) | 20 t, only while healers are loaded | two radius-8 patient queries per healer; Harmony cached within the pulse |
| Village music | 40 t | `inVillage` per player |
| White deer guidance / squirrel errands | 5 t / 10 t | only during active sessions; the guide beacon is `minecraft:transient`, so the engine removes it |
| Worn gifts, Phial | 5 t | |
| Bow watch (`archery.js`) | 2 t | only while a bow is drawn |
| Debug bar | 20 t | debug tag only |

- Wildlife wariness has no script timer: each animal judges every player natively by the Harmony band tag (`tools/wildlife_wariness.py`); `deer.js` keeps one startup scan, an `entityLoad` handler and one `getEntities` query around a hurt or killed animal. The cost moved into native avoid-goal entries (not measured).
- Entity events go through one router (`entity_events.js`, rules in `entity_events_rules.js`): one subscription per event, one `typeId` read, a lookup by type; handlers are isolated. Owner chose it for structure; the saving is unmeasured.
- Support survival uses `minecraft:neighbor_change`, no random tick (`BLOCK_SUPPORT.md`). No dynamic-property write runs on a timer.
- Small trims: Renown listens to `onHarmonyChange` instead of polling; `use_guard.js` and trade sessions forget a player who left.

### Random-tick callbacks (counts are estimates: callbacks per second = blocks of that kind in range / mean random-tick interval)

Dew cover (`dew.js`), corn (`crop.js`), saplings (`trees.js`), Great Mallorn sprout (`great_mallorn.js`), nectar bloom (`nectar.js`), fence gate (`tel_lothlorien:gate_wall`, `blocks.js`), decaying Mallorn leaf (`trees.js`, only the two short-lived decay permutations).
Chrysalis: one native `minecraft:tick` every 3-7 minutes per unpaused chrysalis (one callback, no loop); paused ones have no timer. Leaves have no random tick (decay is event-driven, with no memo on leaves). The next DIAG build should report callbacks per minute per component id to replace the estimates.

## Owner decisions

- **No thinning of ambient creatures.** Density limits allow 10 butterflies + 10 songbirds + 6 fireflies + 8 deer + 6 squirrels + 4 wardens + 3 swans near one player (26 flying pathfinders, all despawn by distance). Rejected route: lower the three flier limits.
- **Dew waits for numbers.** `tel_lothlorien:dew_cover` random ticks flip the `dew` state on leaf litter and blossoms in every ticking forest chunk; each flip is a block update (client mesh rebuild, chunk saved). At most 26 flips a minute were seen on the tablet in the second half of a dawn;
  a full dawn after a night is unmeasured. Candidate fix: dew formed only near players via a fixed daily pattern revealed near them (a plain radius would leave ground ahead of a walking player without dew, because dew builds up over minutes).
- **Plates keep the 4-tick query**, the action bar is left as it is (the vanilla HUD screen fades it over 3 s with no hold time, so a 2 s resend could show a dip; only an in-game measurement would justify a change).
- **The mender must also repair jigsaw seams**, so fence repair is not limited to changed cells; smaller discovery areas not done.
- Decorative village foliage skips decay work; debug-only depth caching skips non-debug players; hidden lighting counts real emitters. Checked and fine: music is streamed, all textures 16 px, flora models 1-5 cubes, entities have `conditional_bandwidth_optimization`, worldgen rules are biome-gated. Loaded-village tick cadence: `VILLAGES.md`.

## Tools

The DIAG timing build, `tools/village_steps.mjs` (the village job in QuickJS), `tools/diag/first_ticks.mjs` and their traps: `DEVELOPMENT.md` "Diagnostics". Tests of these budgets: `village-budget` (`tests/village_build_budget.mjs`: 20 villages + 2 valleys + 2 lakes, per-step limits, written blocks identical to a baseline fixture except hidden light cells),
`single-call-budget` (counting mocks), `performance` (`tests/script_performance.mjs`: lifecycle, duplicate load, invalid handles, unload/reload, rope cleanup), `script-glue` (`sliced` with a mock clock), `leaf-tree` (reads and writes per step for trees, a 3,000-leaf search, a blast).
