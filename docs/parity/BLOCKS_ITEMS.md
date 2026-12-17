# Vanilla parity: blocks, items and gifts

One ledger of how each custom block and item matches its vanilla counterpart, the owner decisions that deviate, and the real limits. Rules: workspace `AGENTS.md` "Vanilla parity". Everything here is documented and offline-tested unless marked [in game]. Creature groups: `CREATURES.md`. Closed engine limits for all mods: workspace `docs/vanilla-parity.md`.

## Archery (bow, Galadhrim arrows)
- Native only: `repairable` (same bow, remaining-durability donor), `fuel` 10 s, arrow `allow_off_hand`, dispenser launch through the item's `minecraft:projectile`, enchantable slot `bow`. Shooter, damage, bounce, fluids and ground pickup are the vanilla arrow runtime (the custom entity keeps `runtime_identifier` arrow). The recovery script only returns arrows of destroyed hits.
- Owner: same-bow repair yes; fuel yes; no dispenser recipe from this bow; no tipped Galadhrim arrows; mob-held bow deferred (no data-only route); 384 durability. Mallorn buttons are pressed by arrows and tridents (see Controls). See `../GIFTS.md`.

## Wearables (cloak, belt)
- Data only: the cloak is repairable (itself + string) with `armor_torso` enchantable and protection 3; the belt is an off-hand `wearable` with `allow_off_hand`, no durability. Owner: no dye or trim.
- **Limit (owner-deferred):** no full freezing immunity for the cloak; there is no item-side route.
- Trap: `wearable.dispensable` is rejected by the item parser (the verifier rejects it too).
- Cloak invisibility and belt regeneration run from one polling service that sleeps with no players.

## Boats
- Four entities are copies of vanilla boat and chest boat with documented adaptations (`tests/boats.mjs` enforces them when the vanilla reference exists). Fuel 60 s, own loot, chest seat x 0.35, no raft seats. Chest boats: 27 slots. Placing, riding, leads, leaving, self-drop and the chest inventory [in game].
- Dispenser: `"dispense_on": ["minecraft:water", "minecraft:flowing_water"]` on all four items; onto water a boat, on dry land the item is ejected, same as an oak boat beside it [in game].

## Controls (doors, trapdoors, gates, buttons, plates)
- Doors, trapdoors and gates toggle by script (`blocks.js`); synchronized double doors are an owner convenience. Open doors have no collision, like open gates, so walking mobs path through them (owner); Elven Wardens walk through open Mallorn doors [in game]. No mob opens a closed Mallorn door: accepted limit (`NOT_IMPLEMENTED.md`).
- Wind charge (vanilla: explosion power 1.2, toggles only): `projectileHitBlock` and `projectileHitEntity` toggle Mallorn doors, trapdoors and gates and press buttons within 1.2 blocks of the impact. Projectile events take no filter; the handlers return on other projectile ids.
- Arrow and trident: the hit lands on the backing block; the button on that face is pressed when the hit is in its middle. The powered-only looping 30-tick native tick releases it once no arrow or trident is within 1 block. Buttons work the standard vanilla way [in game].
- Plates: 4-tick poll, 20-tick poll while powered, 20-tick minimum hold, AABB against the bottom quarter, Spectators excluded in the query. Sounds: `random.wood_click` (0.6 / 0.5), `click_on/off.wooden_pressure_plate`.
- A gate beside a vanilla wall: lowered model, kept current by place and break events and the gate's random tick (no explosion or piston hooks). The wall does not draw its arm toward the gate: accepted limit.

## Wood (logs, planks, slabs, stairs)
- Logs and bark wood: `block_face` trait with three axes. Axe stripping and slab merging are `playerInteractWithBlock` handlers (a block component would swallow normal placement); the one-tick defer re-checks the block and the main-hand item type; held-button repeats are ignored with `isFirstEvent`; Adventure players are left to the engine (CanPlaceOn/CanDestroy), so no scripted strip or merge for them.
- Cancelling also cancels the engine swing: `swing.js` plays a copy of the vanilla swing, seen in third person only. The first-person held-item swing is engine code: owner-accepted limit (`NOT_IMPLEMENTED.md`).
- Axes: the `minecraft:is_axe` tag plus vanilla ids; Unbreaking-aware wear (clamped 0-3); Creative and unbreakable items skipped. A custom axe with a nonconstant chance range still needs an engine comparison (untested).
- Slab merge sound is vanilla wood placement (`dig.wood`, pitch 0.8). Fuel 15 s for logs, planks, stairs and slabs.
- **Limit:** planks do not repair vanilla wooden tools in an anvil (that needs overriding vanilla items).
- Owner: gate hinge choice by solid neighbours and the exact wall-connection filter are closed as cosmetic limits; replacing vanilla leaf litter is not done.

## Leaves and trees
- Both leaf blocks have same-id items (30 % compost), furnace -> leaf litter (priority 240) and `chest_obstruction: never`. Decay, harvest and the leaf render fix: `../MALLORN_TREES.md`, `../HARVEST.md`.
- Sapling: random-tick growth needs light 9 above; soils include mycelium and pale moss block (the owner saw vanilla saplings grow on them; the Great Mallorn sprout shares the list) [in game]; native flower pot. Bone meal (45 % to advance a stage, particle) delegates to `advance()` / `growTree()`, which check soil and reservation. 2x2 groups grow the Great Mallorn; the job rechecks saplings, soil and trunk at start and places the trunk before the canopy.
- Only the seeds are items (owner): the sapling block is `tel_lothlorien:mallorn_acorn` and the sprout block `tel_lothlorien:great_mallorn_nut`, the same ids as their items (`replace_block_item`), so a pot gives the acorn back [in game]. Before, a pot returned the blocks' raw items. No migration: only testers had worlds, and saplings planted before the change became unknown blocks. The sprout may be potted like a sapling; the nut stays non-fuel and non-compost.
- Leaf decay: reach 10, event-driven; accepts vanilla and mixed-species logs and leaves. Untested: vanilla oak leaves touching only a Mallorn log (reverse recognition).

## Flora and Western Corn
- Flowers, herbs, fern: pots, compost 65, dyes (Elanor yellow, Niphredil white), suspicious-stew recipes, extra soils (mycelium, pale moss, muddy mangrove roots). Bone meal spreads them; fallen covers ignore bone meal (owner).
- Corn: seeds place only on farmland (`block_placer` + `!wild` permutation filter); the random tick rolls first against `MAX_GROW_CHANCE` (0.4), then reads soil and crowding; wild (worldgen) corn never grows.
- **Limits:** bees and villager farmers are not supported (hardcoded vanilla lists): villagers do not plant or harvest custom crops.

## Ground cover and dew
- Litter and blossom stack to 4 per cell through native placement (engine swing) [in game]: both are `minecraft:replaceable` like vanilla leaf litter, so a click on any face, or on a neighbour face pointing into the cell, places there, and `cover_stack` (`beforeOnPlayerPlace`) adds one segment to the same cover (direction, dew and grass top kept) or refuses a full one. Another block replaces the cover without a drop, as in vanilla; `grass_overlay.js` restores the grass the engine took. A cover never rests on a cover (its own id is not a surface).
- Dew forms by random tick under Mallorn leaves in the morning window (40-block leaf scan, roofs ignored by owner decision) and stays collectible; glass bottle -> Dew bottle (8 drops) -> Bottle of morning dew. Cover support (surfaces, sweep data): `../BLOCK_SUPPORT.md`.
- Mallorn leaves (both kinds) give no support to vanilla items, like vanilla leaves (owner, `minecraft:support` stair shape); our own mounts are unaffected (`../BLOCK_SUPPORT.md`). Limit: cover support is a list, not a solidity test, and other add-ons' blocks need only collision, not a geometry test.

## Lights, decor, ropes
- Chandelier = 4 lanterns (tag `tel_lothlorien:elven_lantern`, either metal) + antler, stack 64.
- Rope: unrolls down then up, one piece per item, one stack subtraction; breaking it or losing its wall drops the whole column (respects `doTileDrops`). Fuel 15 s. Crafting returns the dew bottle.
- Climbing is a script workaround (no climbable custom block): jump or forward = levitation, idle = slow falling, crouch holds; 4-tick grants re-applied every tick, and our effect is told from a potion's by duration (<= 4 ticks is ours). Player-only (owner). Climbing sound [in game]. Untested: climbing feel with a running Slow Falling potion.

## Food and remedies
- Salve converts to a glass bottle; Miruvor is a 4-sip durability skin (30 s cooldown after a completed sip, started only after the effects); Lembas compost 85; venison and swan meat cook in all four stations.
- Crafting returns glass bottles (vanilla `honey_block` result-array pattern): Miruvor 4, rope 1, star canopy 3. Untested: bottles on shift-click and with a full inventory.
- **Limits:** vanilla wolves and villagers use explicit item lists (custom foods ignored); the recipe schema has no furnace-XP field.

## Phial
Off-hand Phial places one hidden light block at the holder (air only; each light carries a named tick that removes it once no holder wants its cell) and pushes spiders and cave spiders within 8 blocks away from the nearest holder (5-tick pass, 24 per holder, type order alternates). Details: `../GIFTS.md`.

## Chrysalis
Generator `tools/make_chrysalis.py`, script `chrysalis.js` + `chrysalis_rules.js`, tests `tests/chrysalis.mjs`. Offline-tested, not yet seen in game.
- Block + item `tel_lothlorien:chrysalis`; placeable on top of, on the four wall sides of and under any block that is not air or liquid (the mod's mounted-decoration rule, as antler and lanterns). It pops and drops itself when its support goes; water pops it; fire burns it (flower profile, no drop); pistons pop it. Breaking by hand or any tool drops one chrysalis at every stage, paused or not (default self-drop, no loot file).
- Only source: Ground Squirrel gifts (weight 50 of 100 in `loot_tables/tel/lothlorien/gifts/squirrel.json`). The Loremaster's chapter III lesson "Butterflies" hints at placing it at home and pausing it with a Golden Dandelion. No recipe, trade, worldgen, compost, pot or fuel use (owner).
- Growth: `minecraft:tick` 3600-8400 ticks, looping, **only in the unpaused permutation** (a paused chrysalis has no timer); `tel_lothlorien:stage` 0-3, then at stage 3 in daylight (world time 23000-12000) the block vanishes and a `tel_lothlorien:butterfly` hatches (`../mobs/butterfly.md`). About 20 minutes on average (12-28); development goes on at night, hatching waits for daylight (re-checked every 3-7 minutes), also underground and in the Nether and End because daylight is world time. It develops only within simulation distance, like crops. Unverified: whether the tick schedule survives save and reload.
- Golden Dandelion, mirrored from vanilla baby animals: the first use pauses it (particle `minecraft:pause_mob_growth`, sound `mob.pause_growth`), the second makes it grow again with its age reset to the fresh stage (owner; `minecraft:reset_mob_growth`, `mob.reset_growth`). Each use consumes one dandelion (not in Creative). No paused look: a paused vanilla baby looks the same.
- Bone meal does nothing (as with vanilla hatching blocks and baby animals). Accepted side effects: native arm swing on any right click; sneaking needed to build against it.

## Owner decisions on swings
Scripted third-person swing stays where no native route exists (stripping, slab merge, bone meal, nectar and dew bottling, firefly release). Rejected: a slab fold, vanilla bone meal then swapping the plants (flower flicker), an `entity_placer` firefly bottle, interactable blocks (`onPlayerInteract`). Research: `.claude/skills/bedrock-scripting/references/arm-swing.md`.

## Real limits (accepted)
- No dispenser hooks for bone meal, rope or fireflies (no Script API event): a dispenser cannot catch or release fireflies.
- Villagers do not farm custom crops; wolves and villagers ignore custom food; planks do not repair vanilla wooden tools.
- Mobs do not recognise custom doors (open or break); no sculk vibration from custom blocks (no API).
- Cover support is a list, not a solidity test; the Great-tree scan can race a player building inside it.
