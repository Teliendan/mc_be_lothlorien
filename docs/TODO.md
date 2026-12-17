# Lothlorien: what is left

The main plan for this mod from 2026-10-24 on. It replaced the old phase list (git history keeps
`design/lothlorien_implementation_plan.md`). Documentation index: `README.md`. Tick items off here and delete this
file when the mod is released.

Target: tester build on the weekend of 2026-10-24/25.

## 1. Before testers

- [x] **Remove the worldgen test pack.** `lothlorien_feature_probe_bp`, its test and its build
  script were removed on 2026-10-24, because `mods package` would have shipped it. It is still in git history.
- [x] **Debug log cleanup.** All diagnostics (village planner start/summary/per-merge/link/repair/rejected
  lines, elf village summary, rail mender count, warden replace) now log only through the debug switch
  (`village_debug.js`, set by `/scriptevent lothlorien:debug`); only failures (`gave up`, write failures,
  `could not spawn`, caught exceptions) log unconditionally. Done 2026-10-29.
- [x] **Debug leftovers cleanup.** Done 2026-10-29. Kept `harmony`, `renown`, `depth`, `debug`; removed
  `speed`, `tps`, `village`, `elf` and the trade debug command with their helpers (`speed_probe.js`,
  `speed_stats.js`, `tick_rate*.js`, `planNearest`, `elfDebug`, `handleTradeEvent`, 22 catalog keys, `diagnostics.mjs`).
  Also removed the landscape probe (two structures, six pools, `structures/lothlorien/landscape_probe/`,
  `build_landscape_probe.mjs`, its test). `verification_exceptions.json` stays in the repo; `mods package`
  leaves it out (`SKIP_NAMES` in workspace `tools/mods.py`).
- [x] **Feedback retests only.** All owner retests done 2026-11-22. Owner completed the broad checks on 2026-10-25.
  Accepted results and fixes: `OWNER_CHECKS.md`; remaining focused
  checks: workspace `docs/game-checks.md`. L8 and L9 closed as untestable (owner, 2026-11-22).
- [x] **Snow on blocks.** Native snowlogging enabled for Elanor, Niphredil, Athelas and Golden Fern
  (2026-10-25); counterpart scope and remaining game checks: `BLOCK_POLICIES.md`.
- [x] **Mob hurt and death sounds.** Owner checked them in game on 2026-10-28 and kept all of them:
  elves and Elven Wardens use the player sounds; the deer, fawn, swan, songbird, unicorn and squirrel
  borrow vanilla sounds (`lothlorien_rp/sounds.json`).
- [x] **Tester package.** Pre-release v0.8.0 published 2026-10-29 on GitHub Releases (Defender scans clean).
- [x] **Smoke test:** installing the released `.mcaddon` works (owner, 2026-12-15).
- [x] **Tester brief.** Done 2026-10-29 (`TESTER_BRIEF.md`). Covers install steps, "new world, or back up before adding to an existing
  world", known issues (section 4), what to test (section 2), and how to report.

## 2. For testers (no work for us; goes into the tester brief)

- Loremaster: the full 12-request Elf-friend path, dialogue at low Harmony, two players on one firefly.
- Survival balance: a fresh survival world played normally, not judged from Creative.
- Translations: native speakers for the eight AI-drafted languages.
- Biome region size, caves under the biome, and how shrines, gardens and memorials sit in natural terrain.
- Performance on weaker devices: a tablet tester.
- Elves killed by zombies and illagers are not replaced. This is intended; collect reports.

## 3. Before release

- [x] **Sindarin voice.** Generated and owner accepted overall on 2026-10-25
  ("Sindarin - Good"). Bindings: `SINDARIN_VOICE_EVENTS.md`.
- [x] **Music and soundscape** (`AUDIO.md`): village harp music, root shrine and leaf
  memorial sounds, forest leaf rustles. Outside villages the biome keeps vanilla `forest` music.
- [x] **Pack icon.** Night scene with the white hart and the lit village, accepted 2026-10-28 (`GRAPHICS_TASKS.md`, "Pack icon").
- [x] **Promo banner** and site logo, accepted 2026-10-28 (`docs/media/`, `GRAPHICS_TASKS.md`).
- [x] **LICENSE.** Done 2026-10-29 (`LICENSE.md`), except the contact email (next item). Based on `C:\Users\karel\Documents\Teliendan\docs\licence_template.md`. Review notes:
  - Add "provided as is, without warranty or liability". Worldgen changes players' worlds.
  - Add a third-party section:
    - not affiliated with Mojang/Microsoft or the Tolkien Estate
    - the licence grants no rights to Tolkien names
    - anything derived from vanilla Minecraft files stays Mojang's
  - Say whether adapted code snippets may be used in paid projects. Section 1 allows adapting
    code, and section 3 forbids selling "this project".
  - Add a contact (website or GitHub issues).
  - Asset reuse rules for AI-generated art and audio may be hard to enforce. As a polite request it is fine.
- [x] **Contact in LICENSE.md:** hello@teliendan.com (2026-10-29).
- [x] **README rewrite** (done 2026-10-29; the GitHub description and topics are still to be set) for the public repo, replacing the stale "Phase 1" status:
  - features
  - install
  - requirements (Bedrock 1.26.50+, no experiments)
  - the new-chunks and backup warning
  - known issues
  - credits, including AI-generated art and audio
  - disclaimer: an unofficial Tolkien fan work, not affiliated with Mojang or Microsoft

  Also set the GitHub repo description and topics.
- [x] **Big docs cleanup** (owner rule), done 2026-10-29. `docs/` is condensed to the final design, decisions and limits
  (index: `README.md`); phase history and dated test narratives are in git only. Worldgen is `WORLDGEN.md`; the 2026-10-24
  decisions of section 5 are folded into it and into `OWNER_CHECKS.md`. The probe docs, the probe mentions in the workspace
  docs and skill reference 21, the two unused tools, `banner_inspiration.jpeg` and the "temporary" `tree_grid_test` naming
  (now `tools/build_tree_grid.mjs`, `tests/tree_grid.mjs`, suite `tree-grid`) are gone.
  - [x] Workspace `temp/localization/` is gone (checked 2026-11-22).
- [x] **Tester feedback** worked in (owner, 2026-11-22).
- [x] **Release 0.9.0.** Pre-release v0.9.0 published 2026-11-22 on GitHub Releases (tag on `c202375`;
  two Defender scans of `dist/lothlorien` clean). The smoke test above was not reported before publishing.
  The GitHub About text is updated from the brand repo.
- The website (wiki, documents, download) is a separate project.

## 4. Known issues (go into the tester brief and README)

- Mallorn leaf flicker: solved 2026-11-10 (three-direction culling, `MALLORN_TREES.md` "Leaf flicker").
- Where independent worldgen starts overlap, a build can be cut. The engine allows no better.
- Accepted engine limits: `parity/BLOCKS_ITEMS.md:97-106`, `NOT_IMPLEMENTED.md`.

## 5. Owner decisions 2026-10-24

Folded into the design docs: worldgen (the tree-grid layout is the release design, overlaps included) in `WORLDGEN.md`; the
checked-OK items (Harmony action-bar icons, elven bow, unicorn art) and the leaf flicker in `OWNER_CHECKS.md`; the elf and
Renown decisions in `design/elven_inhabitants.md`; the closed ideas in `NOT_IMPLEMENTED.md`. Biome size, natural placement,
performance, Loremaster edge cases, survival balance and translations are not to-dos: testers will report them (section 2).

## Owner feedback backlog - 2026-10-25

Completed source fixes and accepted checks, and where each open retest below is described: `OWNER_CHECKS.md`.

- [x] **Retest bounded fixes:** firefly catch with a full inventory, now refused with a sound and a chat line
  (verified in game (owner, 1.26.63, 2026-11-22)). Passed 2026-11-22: Miruvor, unicorn, dispensing onto
  water, Star Canopy unlock, wind charges, rope with Slow Falling, firefly release sound, leaf
  decay, support pop, village generators (`OWNER_CHECKS.md`).
- [x] **Spawn egg graphics:** the current eggs are final; owner confirmed 2026-10-29 (`GRAPHICS_TASKS.md`). Old note: replace generic eggs with the current
  creature-recognizable vanilla visual language, using the shared Bedrock art
  guide and reproducible asset generators. No artwork overhaul in this pass.
- [x] **Wall/gate visual connection:** accepted as a limit (owner, 2026-11-22). Was: gate lowers,
  cobblestone wall arm stays absent. Avoid changing unrelated connections just
  to make this cosmetic junction connect.
- [x] **Boat dispensing:** matches vanilla (onto water a boat, on land the item, like oak); no fix (owner, 2026-11-22).
- [x] **Railing follow-up:** village generators OK since the fix (owner, 2026-11-22). Was: verify newly processed upward half-step bridge joins
  remain open. Inspect the photographed location (1040,141,-1338) and manually
  remove an old false closure if needed; existing saved fences are retained.
- [x] **Wildlife retests** (bands, guiding R7/R8, breeding, wolf): passed in single player (owner, 2026-11-22);
  the two-player Friend + Hated check goes to testers.
- [x] **L8 / L9:** closed as untestable (owner, 2026-11-22); no failure is inferred.

## Before 1.0.0 (owner, 2026-12-15, game 1.26.70)

Done: the released file installs and loads; the Phial leaves no light after quitting and rejoining; the softer
light, the cloak, the chrysalis and the antlers are accepted in game; the old Phial light list is gone from `phial.js`.

- [x] Phial: no Content Log errors and no light left behind after the tick pile-up fix (owner, 2026-12-15).
- Tablet freezes: closed. They also happen with a nearly empty script add-on (the "Hello world" probe); the mod is optimized as far as
  it goes and is playable (`SCRIPT_PERFORMANCE.md`).
- Not testable for the owner: two-player cases (Friend and Hated at one animal, two players on one firefly).
- Translations: Czech partly checked by the owner; the other languages have no native review.
- [ ] At the release: take "Test version" out of `README.md` and `release/intro.md`; remove this file and `TESTER_BRIEF.md`.

## Bedrock 26.60 impact (2026-10-27, documented only)

Source review against the 26.60 changelog and API 2.11.0 / 2.12.0-beta declarations. Content log on world load: no
warnings, verified in game (owner, 1.26.63, 2026-11-17, check 45); an alarmed deer calms after about 20 s, verified in game (owner, 1.26.63, 2026-11-22).
Entities and blocks are format 1.26.50, scripts `@minecraft/server` 2.8.0. (Kept here, not in `parity/`, which is wiki evidence.)

- Verdict: no break expected, no bump wanted (nothing needs 1.26.60). Risk: `minecraft:timer` takes `{min, max}` from
  1.26.50 (changelog); our scalar `time` (alarmed groups of deer, white deer, squirrel, swan, unicorn; `guide_beacon`;
  the four boat files) most likely still loads, because vanilla 1.26.50 packs keep scalars. If rejected, the fix is
  `"time": {"min": n, "max": n}` in 10 files. Owner check: content log on world load; an alarmed deer calms after about 20 s.
- Format 1.26.60 bump blockers: `unicorn.json` `rideable.seats` must be an array; single-object `minecraft:collision_box`
  (lanterns, firefly jar, doors, fences, fence gates, slabs, trapdoors). The verifier's 1.26.60 shape check catches both.
- Workarounds unchanged: MCPE-184249 grass under plants (not in the changelog), rope climbing by script (no native
  climbable), (scripted attachment survival is gone: `neighbor_change` is released in 1.26.70 and replaces it, no fallback by owner decision).
- Deferred ideas: API 2.11.0 sneak events instead of part of the rope's crouch polling (the rope also reads Jump);
  `SoundInstance`/`isBroadcast` only with a soundscape task (`village_music.js` fade-out stays: `playMusic` is not covered);
  named ticks: the Phial light uses them since 1.26.70 (`docs/GIFTS.md`).
  Ignored: `tamedToPlayer`, server-ui 2.3.0, WorldClock, `vibration_properties`, `entity_storage`.
- Free fixes to look at: redstone dust now bends toward the Mallorn buttons and plates (MCPE-242204); stuck panicking
  mobs stutter less; helper entities without `pushable_by_block` stay put when pistons move blocks.
- Rule from the "default properties are no longer saved" change: never change an entity property default without a migration.

