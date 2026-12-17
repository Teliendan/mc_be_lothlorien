# Features left out, engine limits and closed ideas

Read this before starting any of them, so nobody researches a dead end again or proposes a rejected idea. Per-object parity decisions:
`parity/BLOCKS_ITEMS.md`, `parity/CREATURES.md`. Open work: `TODO.md`.

## Left out

| Feature | Why, and what a retry needs |
|---|---|
| **Signs, hanging signs** | Impossible: text editing is hard-coded in the vanilla sign; no sign component exists for custom blocks. Only a plaque without editing could be built |
| **Shelf** | `minecraft:block_entity` `container` gives storage with a chest screen, not items shown on the shelf. Owner: "full shelves or nothing"; wait until a custom block can display held items |
| **Deer grazing** | Vanilla `eat_block` turns grass into dirt, which would bare the golden forest floor. A grazing animation without the block change needs script |
| **White deer leading to hidden structures** | Script sees loaded chunks only and cannot locate placed structures. Instead the deer leads once to a spot it picks and lays a Great Mallorn nut (`mobs/white_deer.md`) |
| **Harmony for plundering and care** | Owner: chopping wood and picking flowers cost nothing, planting acorns earns nothing. `recordDeed(state, kind)` in `scripts/harmony.js` is the single entry point: one `DEED_COSTS` entry plus a hook |
| **Lothlorien banner and shield** | Postponed (owner). Wanted as a found item (villages, the platform chest) that can be copied and put on a shield, with **no vanilla pattern sacrificed**. Vanilla draws banners and shields only from base colour plus pattern textures, so one cannot be repainted alone (repainting Globe or Snout was rejected). Route: a custom banner item and block (standing, wall; swaying needs a render entity), a copy recipe, and a custom shield whose blocking is emulated by cancelling `world.beforeEvents.entityHurt`. Knowledge: `.claude/skills/bedrock-art/references/banner-patterns.md` |

## Engine limits accepted by the owner

| Limit | Detail |
|---|---|
| **Wall arm beside a fence gate** | The gate model lowers three pixels beside a vanilla wall (place/break events and the gate's random tick; closed collision stays 1.5 blocks high), but the wall draws no arm toward the gate. Connection modes cannot present one custom gate to walls as a vanilla gate, and a broad change would alter unrelated blocks. Wiki limitation `wall-connection` |
| **Door hinge by full solid face** | Doors pair with same-facing neighbours whose handles face the new door; perpendicular, upper and wrong-hinge neighbours do not. Stable script has no full-solid-face test (`Block.isSolid` is beta) |
| **Mobs do not open Mallorn doors** | Elves, wardens and villagers open vanilla wooden doors only: route planning treats a custom door as a wall, and no component, tag or API marks a block as a door [in game]. Open Mallorn doors have no collision (like open gates), because elves would not pass even a thin one; so mobs and players walk through the open leaf. A script that watches mobs near doors was rejected (no constant scans) |
| **No first-person arm swing on scripted clicks** | `scripts/swing.js` copies the vanilla swing for stripping, slab merge, bone meal, nectar and dew bottling, firefly release and hanging rope. Other players and the third-person view see it; your own first-person view does not, because that swing is engine code for a held normal item (`.claude/skills/bedrock-scripting/references/arm-swing.md`). Click particles make up for it (owner): `bark_chips`, `dew_drops`, `nectar_drops`; none for slab merge, rope, firefly release, refusals, or bone meal (has its own sparkles). Wiki limitation `first-person-swing` |
| **Trade screen opened by script** | No trade API; shops are native trade tables swapped per Harmony band (`design/elf_shops.md`) |
| **Overlapping worldgen builds** | `WORLDGEN.md` "Limit: independent starts can overlap" |
| **Leaves after a piston or a command** | `MALLORN_TREES.md` "Leaf decay" |
| **Covers and lanterns on other add-ons' blocks** | `BLOCK_SUPPORT.md` |

## Closed ideas (owner)

- No Renown reward beyond the unlocked trades. No special night behaviour for elves. No dew lantern: the existing lanterns suffice.
- Elves killed by zombies or illagers are not replaced (`design/elven_inhabitants.md`).
- Other rejected directions stay with their topic: worldgen layouts (`WORLDGEN.md`), art (`GRAPHICS_TASKS.md`), village style
  (`design/village_style.md`), ambient creature limits and dew (`SCRIPT_PERFORMANCE.md`).

## Redstone

`onRedstoneUpdate` also fires on placement and chunk load, so a plain toggle misbehaves. `tel_lothlorien:redstone_toggle` in
`scripts/blocks.js` stores the last power state it acted on (`tel_lothlorien:powered`) and reacts only to a change; for a door either powered half
counts (`getParts()`). `minecraft:redstone_consumer` stops a block conducting redstone, which is right for these thin blocks.
