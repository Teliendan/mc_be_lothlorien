# Block policies: water, snow, material

Per-block policy that is data, not behaviour. Support and piston behaviour: `BLOCK_SUPPORT.md`. The sources of truth are `tools/configure_support.py` (water, snow, support and motion sets; it reapplies them after every regeneration and fails for a block with no decision), `lothlorien_bp/block_materials.json` (material numbers and `property_checks`, one record with a source per value) and the shared verifier, which enforces both. This sheet keeps the decisions, their reasons and the real limits; read the lists in the tool. Owner rule: flowers pop, every other block follows its Bedrock vanilla counterpart unless deliberately different. Engine facts: `.claude/skills/bedrock-blocks/references/` (`water.md`, `materials.md`, `neighbor-change.md`, `support-collision-properties.md`), `.claude/skills/bedrock-block-families/references/cover-interactions.md`. Harvest and loot: `HARVEST.md`.

## Water

`configure_support.py` sets three groups (`WATER_POP`, `WATER_LOGGABLE`, `WATER_SOLID`); a new block id with no entry raises an error pointing here.

| Policy | Blocks | Reason |
| --- | --- | --- |
| Pop on water, no waterlogging | plants, `nectar_bloom`, `chrysalis`, corn, saplings, both ground covers | land flowers, crops and petals pop; covers' native loot counts every segment |
| Waterlog, survive | slabs, stairs, fences, gates, doors, trapdoors, buttons, plates (both woods), both leaves, both ropes, antler, lanterns, chandelier, firefly jar | vanilla counterparts; ropes are a ladder analogue and do not wash away; the lamps stay lit; the antler is a deliberate custom choice (a skull shape proves nothing about flow) |
| Survive, block water, no waterlogging | logs, wood, planks (both), both double slabs, `star_canopy`, `memorial_seed` | solid building cubes |
| Broken by water | `phial_light` | a temporary helper must yield to incoming water without loot; the phial script never replaces water or lava |

- Waterloggable blocks use `blocking` for incoming flow (the native slab/stair sample recipe) and keep `use_liquid_clipping: false` (the 1.26 default); inspect water appearance on partial shapes before changing it. Buttons and plates do not copy repeaters' flow-through.
- Both stair sets declare all 40 shape/half/facing outgoing policies: upright blocks down, upside-down blocks up; straight adds the tall back, inner corners both full sides, outer corners no side wall. The directions follow the rotated collision shape, not the visual rotation. `tests/stair_water.mjs` checks all 80 production cases against occupied boundary voxels and rejects broken leak/rotation cases.
- No liquid polling or bucket emulation script exists; native state-conditioned loot handles corn maturity and cover segments.
- Limit: the grass-overlay workaround restores grass on player break only, so water or other non-player removal can expose dirt.
- Not yet compared with vanilla in game: bucket placement and removal, incoming and outgoing flow, doors/gates/trapdoors open and closed, leaves decaying while waterlogged, both ropes, a waterlogged slab merging into a non-waterloggable double slab, `phial_light` timing.

## Snow

Elanor, Niphredil and Athelas follow small ground flowers and Golden Fern follows the one-block fern: native `minecraft:precipitation_interactions` with `precipitation_behavior: snowlogging` (`SNOWLOGGABLE` in `configure_support.py`; no script or timer). Snowlogging means snow layers sharing the plant's cell, not snow resting on a block's top; it is not a blanket setting for collision-free blocks:

- Saplings follow vanilla saplings, Western Corn follows crops, Mallorn Blossom follows petals, Leaf Carpet follows leaf litter: no snowlogging (the vanilla wiki's snowlogging list excludes saplings, crops, petals, litter and hanging blossoms).
- Nectar Bloom hangs under a block like a spore blossom: not a ground flower.
- Wood, leaves and furnishings keep their existing precipitation behaviour; do not fill solid blocks with snow. Snow-golem trails are not a snowlogging route.
- The plants' off-centre state `tel_lothlorien:spot` (`FLORA_BLOCKS.md`) sits beside `on_grass`; the component is in the base components, so it holds in every spot.

Evidence: the vanilla `red_shrub` block uses `snowlogging` for a non-colliding plant; the component needs format 1.21.120 or later (the blocks use 1.26.70); the creator component reference and the Minecraft Wiki "Snowlogging" page give scope and values. Not seen in game: snow placement and removal in each plant, persistence over a reload, snowfall in a cold biome against a vanilla control (grass-overlay look included).

## Material profiles

Each block follows a vanilla counterpart (`counterpart` and `source` per value in `block_materials.json`):

| Family | Counterpart |
| --- | --- |
| Planks, slabs, stairs, fences, gates (both woods) | oak construction |
| Logs, wood, stripped variants | oak log |
| Doors, trapdoors | oak door, trapdoor |
| Buttons, plates | oak button, plate |
| Both leaves | oak leaves (hoe, shears) |
| Lanterns, chandelier | lantern (pickaxe) |
| Firefly jar | glass |
| Antler | bone block (pickaxe) |
| Star canopy | deepslate tiles (pickaxe) |
| Both ropes | ladder (axe) |
| Plants, crop, saplings, covers | their plant family (instant, any tool) |

- **Efficient tool changes speed, never collection** (owner): star canopy, firefly jar and deer antler collect with any tool or by hand; their native default self-drop already satisfies it and there is no scripted collection gate. Golden fern collects like a flower (one fern, any tool, instant, no seed pool, no Fortune); nectar bloom collects with shears or Silk Touch; both double slabs use `set_count2` then native `explosion_decay`, as vanilla's data-driven double slabs. Leaf and corn harvest: `HARVEST.md`.
- **Fire:** logs 5/5, planks 5/20, leaves 30/60; doors and controls do not burn; sapling and corn use the non-flammable sapling and crop profiles. Rope and covers keep 60/100 organic fire as documented custom exceptions. The great-tree sprout keeps mining 0 and blast 1200 because its growth is scripted and protected.
- **Slabs, stairs, leaves:** shape dampening 0 and explicit non-conduction on slabs and stairs (oak values); both leaf blocks have the native piston reaction `popped`; double slabs keep their separate solid-cube policy. Enforced by `property_checks`.
- **Trapdoors** match vanilla Bedrock: thickness is 0.1825 block = 2.92 units, already our collision size. Keep matching selection and the 2.9-unit recipe mesh; do not use 3 units from a generic or Java trapdoor.
- **Sounds (owner):** framed lights keep wood sounds and ropes keep grass sounds as approved exceptions; golden fern stays non-replaceable.
- **Destruction particles:** wood cubes and double slabs use count 100, slabs, stairs and other partials 48. These are candidates, not measured vanilla values (100 is the custom default, 48 comes from wool and concrete shapes); the owner wants vanilla, so replace them when the native count is known.
- **Note block instruments (owner):** `minecraft:instrument_sound` `up` is what a note block on top plays. Every wood block: bass; star canopy (deepslate tiles): bass drum; firefly jar (glass): hat; antler (bone block): xylophone; all others the default harp, as their counterparts (flowers, ferns, saplings, leaves, litter, crops, ladder, lantern). Recorded in `block_materials.json` (`absent: true` for harp).
- **Map colours (owner):** from the vanilla map palette by counterpart (silver Mallorn `#c7c7c7`; heartwood, log ends and antlers `#f7e9a3` as birch and bone; leaves `#7fb238`; golden leaves and leaf carpet `#faee4d` as gold; lamps and the jar `#a7a7a7` as lantern; star canopy `#4c3e5c`; plants `#007c00`). Not drawn, recorded as `absent` in `block_materials.json`: `phial_light`, `mallorn_blossom`, both buttons, both rope blocks.
- **`phial_light`:** a temporary airlike utility analogous to `minecraft:light_block`. It uses the redstone-device destruction profile only for zero mining and blast resistance, no preferred tool and non-flammability, not a claim of light-block mining parity; empty loot prevents collection; light 14; no selection, no light dampening, no redstone conduction; pops without drops under a piston so no untracked helper is left. Design: `GIFTS.md`.
- Potted plants work [in game] (owner; exact plants and removal routes not recorded).
- Generators for lamps, nectar bloom and star canopy keep these numbers; run the verifier after regeneration to see drift.
