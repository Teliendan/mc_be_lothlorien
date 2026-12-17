# Lothlorien: development

Namespace `tel_lothlorien:` (was `lothlorien:` up to 0.9.4; saved worlds: workspace `tools/migrate_world.py`). Packs: `lothlorien_bp/` (JSON plus Script API in `scripts/`), `lothlorien_rp/`, the skin pack `lothlorien_skins/` (`SKINS.md`). `tools/` holds generators (art, audio, structures) and previews; `tests/` the offline tests.
Design, decisions and limits are indexed in `README.md`; what is left to do is `TODO.md`. Translations: `LOCALIZATION.md`, read before changing player text. Generic workflow, deploy rules and the weak-device target: workspace `AGENTS.md`.

## Commands (from the workspace root)

```powershell
.\mods brief lothlorien                       # state, suites, docs index
.\mods verify lothlorien [--suite <name> ...] # pack checks + tests (everything without --suite; --quick = pack checks only)
.\mods deploy lothlorien [--suite <name>]     # verify, then copy into the game; "in sync" in .\mods status before testing
.\mods suites lothlorien                      # the suite list (tests/suites.json is the source of truth)
.\mods regen lothlorien                       # generators still give the same bytes (about 30 s, outside verify)
.\mods package lothlorien                     # build the add-on locally
.\mods diag lothlorien <version> [--commit REV] [--deploy]   # timing build, see "Diagnostics" below
node mods/lothlorien/tests/run.mjs --suite crops             # one suite directly
```

## Tests

- Pick the smallest suite named like the feature (`.\mods suites lothlorien`); repeat `--suite` when a change spans features. Suites are listed in `tests/suites.json`; `tests/suite_layout.mjs` (`suite-layout`) checks that every test file is in a suite.
  Aggregates: `gifts` (archery, worn gifts, phial, Miruvor), `village` (all village suites). Wildlife wariness has a Python check: `wildlife-wariness` and `python -B tools/wildlife_wariness.py --check`. Audio tools: `audio` (skips without numpy/soundfile and absent git-ignored music masters), `soundscape` for the music rules.
- Village suites: `village-structures`, `-planner`, `-repair`, `-simulation`, `-clear`, `-residents`, `-checks`, `-furnishing`, `-polish`, `-budget`, `-area`, `rail-mender`, `forest-floor`, `script-glue`.
  **`village-simulation` alone creates the batch of 30 assembled villages** (two runners in parallel: `village_simulation.mjs` with the pack checks, `village_loop_sim.mjs` with the loop-planner tests, which build their own 30 seeds); ordinary item and animal suites do not load it.
  Integration tests that exercise plants or residents against generated villages belong in the simulation suite, not in a narrow suite.
- Worldgen suites: `tree-grid`, `giant-trees`, `watch-camp`, `root-shrine`, `flower-garden`, `memorial`, `biome`. Support and performance: `support`, `performance`, `single-call-budget`, `village-budget`.
- A generator added, renamed or given other outputs needs `generators` (below). Test-only changes need no deployment; pack changes must be deployed and `in sync` before engine testing. **Offline success does not prove native enchantment, rendering or worldgen behaviour.**
- Authoring rules: workspace `docs/scoped-verification.md`. Do not grow a combined test file or import a test only for its helpers.

## Generators

`tools/generators.json` lists every `make_*.py`, `build_*.mjs` and the key-art script with the files it writes, what it needs (Pillow, localization, vanilla reference, ...) and how it is checked (`regen`, `mode`, `manual` with a reason). `.\mods regen lothlorien` reruns the `regen` rows in a scratch copy and fails on any byte difference.
`tests/generator_manifest.py` (`generators`) requires every generator and its outputs to be named.

## Debug commands in the pack

- `/scriptevent tel_lothlorien:debug` toggles an action-bar readout (biome id, depth level, hostile mobs within 64 blocks) and every diagnostic Content Log line through `village_debug.js` (planner, elf village summary, rail mender, warden replace); only failures log unconditionally.
  The switch follows the debug tag: it is re-derived at world load and when a tagged player joins, so one command toggles tag and log lines together after a reload.
- `tel_lothlorien:depth` prints the depth estimate and its cost; `tel_lothlorien:harmony [value]` shows or sets Harmony (-60..+10); `tel_lothlorien:renown ...`: `design/elven_inhabitants.md` section 3. Nothing else is in the pack.
- `tools/dev_scripts/` (not shipped; `README.md`): `showcase.js` lays out giant Mallorn structures, `ladder_speed.js` reads real climb speeds. To use one, copy it into `lothlorien_bp/scripts/`, import it from `main.js`, and take it out again before committing.

### Village planner debug lines

With village debug on, `loop_marker.js` logs one `planner: (debug)` line per stage: `discovery`, `settle`, `plan+build` (wall ms, ticks, inner steps and ms inside them, distinct reads, cells written and changed), `populate`, `clear` and the village summary.
`clear` is the final shield step: `Dimension.fillBlocks` with a `light_block_0` filter once per 16 x 16 chunk column and Y slice of the village rect (`village_clear.js`); its line gives wall ms, slices (and failed ones), `light_block_0` cells cleared and the step fields. A failing slice logs `planner: shield clear <volume>: <error>` unconditionally and the next slice still runs.
The step fields (`stepSummary`) read `slowest step <ms> ms (<from>><to>), most native reads in one step <n> (<from>><to>), steps over 3 ms: <n> (<label> <n>, ...)`; an inner step is the code between two labelled yields. Budget: `SCRIPT_PERFORMANCE.md`.
Content Log lines: `planner: ticking area quota maxChunkCount=N`, `planner: start for village near x,z`, `planner: village at x,z: N markers ... link(s)`.

## Diagnostics: the DIAG timing build and its tools

- **Build:** `.\mods diag lothlorien <version> [--commit REV] [--deploy]` (tooling `tools/diag/`, output `temp/lothlorien-diag/lothlorien-<version>-DIAG.mcaddon`). It archives the commit (default HEAD, refused when the tree is dirty), wraps every script with `diag_wrap.js`, loads the result against the mock server (must print `ASSERTS OK`) and with `--deploy` copies it into the development packs.
  The version must exceed the installed one (same UUIDs); the release version must exceed every DIAG version. The raw verifier on `out/` shows exception-evidence path errors: expected. A plain `.\mods deploy lothlorien` restores the normal build.
- **Monitor:** tick gaps counted from 150 / 300 / 700 ms with an immediate chat line per gap (at most 5 a minute) and a minute summary (longest gap, gap counts, script ms, dew flips, spawned/removed, entities within 64 blocks, time of day). It wraps engine methods and getters on their prototypes (Dimension, Block, Entity, World, StructureManager, TickingAreaManager; dozens of members)
  and names the slowest native call and the native count inside every callback. Any native call >= 25 ms is logged at once (10 a minute); `slow callback ... (its FIRST call)` lines split plain script time from native time. `Date.now()` has 1 ms resolution, so cheap natives show 0 ms: read the count. A freeze in a minute whose summary shows no long gap was client-side.
- **Trap:** the wrapper must not return a wrapped signal for read-only, non-configurable `world.afterEvents` (a Proxy invariant breaks and loading stops: custom components never register and blocks turn unknown). Wrappers proxy their own empty object; the load test models this with `STRICT_NATIVE=1`.
- `tools/village_steps.mjs [--seeds N] [--first K] [--fixtures] [--check] [--heap]` runs the village job in QuickJS (quickjs-emscripten 0.31: `npm i quickjs-emscripten@0.31` in a folder and `QJS_DIR=<folder>`; about 6 s per village, not in verify). It times every step (worst ms per label, steps over 3 ms, peak live allocations);
  `--check` asserts no step over 10 ms and at most 0.1 % over 3 ms. Treat QuickJS-wasm ms on the PC as roughly game ms; native reads cost extra in game.
- `tools/diag/first_ticks.mjs` loads the whole pack into QuickJS with a mock server and times every timer callback (`--debug`, `--river`, `--gc-probe`, `--heap`, `--check`); `tools/diag/load_test.mjs` is the DIAG load test.
