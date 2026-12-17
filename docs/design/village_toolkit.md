# Village toolkit: building and previewing pieces

Pieces, connector standard and pools: `lothlorien_jigsaw_settlement.md`. Runtime behaviour: `../VILLAGES.md`.
Run everything from `mods/lothlorien`; after a change `node tools/build_village.mjs`, then `.\mods verify lothlorien`.


**Modules:** `village_mallorn.mjs` = deck/rail/lantern/tree geometry (`Deck`, `buildTree`, `buildCrown`, `SHAPES`, `writeRails`, `RAIL`); `village_combo.mjs` = bridge + node combos and `buildBalcony`; `flet_mallorn.mjs` = giant-tree shapes;
`build_structures.mjs` = `.mcstructure` writer; `build_village.mjs` = pieces, weights, pools, structure. Dressing and style rules in code: `village_dress.mjs`, `village_central.mjs`, `village_checks.mjs`, `village_polish.mjs`, `village_light.mjs` (hidden lights).

**Add a new piece type** (house, under-village decoration):
1. Write a builder returning `{ blocks: Map("x,y,z" -> {name, states}), size, origin, connectors }` (see `buildBalcony`) and call `writePiece(name, ...)` in `build_village.mjs`. `writePiece` runs `checkConnectors` and the shared walk check (`structure_walk.mjs`: headroom, steps, unguarded edges, rail links) for every non-crown piece: fix, do not silence.
2. Connector: deck layer, outer box face, 3-wide opening, the standard names; an end piece points at pool `minecraft:empty`. Add it to a pool (`exits` for things hanging off a platform exit, `combos` for bridge + tree); for things attached elsewhere add a pool and a jigsaw in the platform piece whose `target_pool` names it.
3. Rules every piece must pass: block light >= 8 on every walk cell (`.claude/skills/bedrock-worldgen/scripts/structure_light.mjs`, lanterns via the builders; tests re-check every shipped piece); walkability; everything supported or visibly braced to the ground (pillar down to `ROOTS`);
   rails are `RAIL` posts with `minecraft:connection_*` states and win over leaves (clear leaves in rail/walk/headroom cells; the orphan-leaf trim is the last step).
4. **Elf posts:** a new TREE piece (anything that becomes a profession tree) needs exactly one `tel_lothlorien:elf_post` of kind `home` (`postCells` does it for every `NODES` entry; central: 1 `loremaster` + `RESERVE_POSTS` 4 `reserve`), or elves never stand there: the population step assigns professions only to posts it finds.
   Pieces that are not trees (crowns, ends) carry none. Rules: `scripts/elf_rules.js`; tests check count, standing cells and spacing for every shipped piece; a piece that cannot fit a post makes the generator throw.
5. **Template-entity trap:** mobs saved in a `.mcstructure` load with engine-default attributes, so they need replacement on load (`warden_replace.js`). Markers (`rail_mender`, `loop_marker`) are placed via `extra.markers` / `extra.loopMarkers` of `writePiece`;
   a new platform needs `loop_marker`s on its rim runs (`sideMarkerCells`) or the planner cannot see it.
6. Run `node tools/village_sim.mjs 300 1` (must stay at 0 failures) and the `village` suites.

**Preview tools** (from `mods/lothlorien`; PNGs go to `temp/village_render/` and `temp/village_sim/`):
- `node tools/village_render.mjs piece <name> [rot] [--leaves]` isometric + top view; `side <piece>`; `sim <seed> [--links] [--iso x0 x1 z0 z1]` a simulated village (+ planner links); `dump <dump.json | tests/fixtures/village_v2.*> [--markers <markers>.json] [--budget 3] [--iso]` a REAL village with the planner's picks; `mcs <any.mcstructure>`. No arguments prints usage.
- Textured preview: add `--tex` (and `--night`, `--ppb N`, `--rot R`, `--noleaves`). Vanilla textures are downloaded once from Mojang's bedrock-samples into `temp/texture_cache/`; shapes are approximations (stairs = slab + step, plants = crossed planes, custom-geometry blocks = small boxes). Scripts call `renderBlocks(Map, <out>.png, opts)` from `tools/textured_render.mjs`.
- `node tools/piece_ascii.mjs <piece> [y <y> | x <z> [y0 y1] | z <x>]`: ASCII layers and cuts, jigsaw list, entities; no argument lists the pieces.
- `node tools/village_sim.mjs [seeds] [first]`: the assembly simulator + planner + all checks (`../VILLAGES.md` "Offline coverage"). The reusable mocked `@minecraft/server` is in `bedrock-scripting` `scripts/` (see `tests/script_glue.mjs`).

**Test in game:** `/place structure tel_lothlorien:elven_village` (deploy first, leave and re-enter the world; worldgen changes need a NEW village). `/scriptevent tel_lothlorien:debug` turns the debug log on (planner stages, summaries and per-link lines in the Content Log; failures always log):
`[lothlorien] planner: ticking area quota maxChunkCount=N`, `planner: start for village near x,z`, `planner: village at x,z: N markers ... link(s)`.
