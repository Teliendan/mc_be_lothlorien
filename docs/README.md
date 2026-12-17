# Lothlorien docs

Final design, owner decisions and real limits. Phase history, iteration logs and dated test narratives live in git only.
Start with `TODO.md` for what is left before release.

## Project

| File | Content |
|---|---|
| `TODO.md` | what is left before testers and release, known issues, owner decisions, open retests |
| `OWNER_CHECKS.md` | accepted in-game results, engine limits, open owner retests |
| `NOT_IMPLEMENTED.md` | features left out and why |
| `parity/` | vanilla-parity decisions: `BLOCKS_ITEMS.md`, `CREATURES.md` |
| `TESTER_BRIEF.md` | private tester brief for 0.8.0 |
| `DEVELOPMENT.md` | commands, suites, generators, debug commands, the DIAG timing build and its tools |
| `SCRIPT_PERFORMANCE.md` | per-step budgets, what runs on timers, performance owner decisions |
| `VERIFIER_WARNINGS.md`, `LOCALIZATION.md` | documented verifier exceptions, translation notes (wiki export: workspace `docs/wiki.md`) |
| `SKINS.md` | the six player skins (skin pack `lothlorien_skins/`) |
| `media/` | the promo banner the README links |

## World generation

| File | Content |
|---|---|
| `WORLDGEN.md` | biome, depth estimate, ordinary trees, the tree grid (village, platform and plain Great Mallorn, root shrine), overlap limit, terrain and water decisions |
| `GIANT_MALLORN.md` | the saved giant trees: shape, builders, trunk anchor |
| `PLACES.md` | root shrine, flower garden, leaf memorial, watch camps: design, placement, builders |
| `VILLAGES.md` | village runtime: planner, repairs, light, beds, population, performance |
| `VILLAGE_HOMES.md` | home furnishing, moss-bed skirts, floor pots |
| `design/lothlorien_jigsaw_settlement.md`, `village_toolkit.md`, `village_style.md`, `village_central.md` | village pieces and pools, generator and preview tools, style guide, central tree |
| `FLORA_DENSITY.md`, `ATMOSPHERE.md` | flora density against vanilla biomes, biome sky and fog |

## Gameplay

| File | Content |
|---|---|
| `design/elven_inhabitants.md` | roster, Renown, Loremaster, welcome, homes (the design authority) |
| `design/elf_shops.md` | elf shops and the healer service |
| `design/harmony.md` | the Harmony model |
| `GIFTS.md` | Galadriel's gifts, the phial, the Galadhrim bow and arrows |
| `mobs/` | one sheet per creature: deer, white deer, swan, squirrel, songbird, butterfly, firefly, unicorn, elf, warden, boat |

## Blocks and items

| File | Content |
|---|---|
| `TECHNICAL_NOTES.md` | how blocks and items are built (wood, corn, pick-block, salve, nectar, dew, rope, lighting) |
| `MALLORN_TREES.md`, `FLORA_BLOCKS.md` | saplings, tree shapes, leaf decay, leaf flicker fix; plants, ground covers, grass overlay, off-centre spot |
| `BLOCK_POLICIES.md`, `BLOCK_SUPPORT.md`, `TAGS.md` | water, snow and material policy; support and piston survival; tag decisions |
| `HARVEST.md` | harvest and loot rules: one table (block, tool, drop, Fortune/Silk Touch, owner decision) plus leaf and corn details |
| `GRAPHICS_TASKS.md` | art: generators, texture contracts, owner taste and rejected directions |

## Audio and voice

`AUDIO.md` (music, shrine, memorial and forest sounds, deer and swan calls, songbirds), `SINDARIN_VOICE.md`, `SINDARIN_VOICE_EVENTS.md`,
`SINDARIN_VOICE_PHRASES.md`.

Shared Bedrock knowledge is in the workspace skills (`.claude/skills/`); this folder only holds what is specific to this mod.
