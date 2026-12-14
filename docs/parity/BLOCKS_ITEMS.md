# Vanilla parity: blocks, items and gifts (groups 1-11)

Bedrock 1.26.52, Script API 2.8.0. Replaces the eleven per-group ledgers (archery, wearables, boats, controls,
wood, leaves/trees, flora/crops, ground cover/dew, lights/ropes, food/remedies, Phial); history: git before the
"parity cleanup" commit. Rules: AGENTS.md "Vanilla parity" (reachability first, native route first, one-tick
re-check = target block + held item type). Everything here is documented/offline-tested unless marked "game".
Creature groups: [CREATURES.md](CREATURES.md).

## Archery (bow, Galadhrim arrows)
- Native only: `repairable` (same bow, remaining-durability donor), `fuel` 10 s, arrow `allow_off_hand`, dispenser
  launch via item `minecraft:projectile`, enchantable slot `bow`. Shooter, damage, bounce, fluids, ground pickup are the
  vanilla arrow runtime (custom entity keeps `runtime_identifier` arrow). Recovery script only returns destroyed-hit arrows.
- Owner (2026-10-18): same-bow repair yes; fuel yes; no dispenser recipe from this bow; no tipped Galadhrim arrows;
  mob-held bow deferred (no data-only route); 384 durability kept.
- Mallorn buttons are pressed by arrows/tridents (see Controls).

## Wearables (cloak, belt)
- Data only: cloak repairable (self + string), `armor_torso` enchantable, protection 3; belt offhand `wearable`
  + `allow_off_hand`, no durability. Owner: no dye/trim; freezing immunity pending (no item-side route exists).
- Trap: `wearable.dispensable` is rejected by the 1.26.52 item parser (owner log 2026-10-21); the verifier rejects it.
- Cloak invisibility and belt regeneration run from one polling service that sleeps with no players.

## Boats
- Four entities are copies of vanilla boat/chest_boat with documented adaptations (enforced by tests/boats.mjs
  when the vanilla reference exists). Fuel 60 s, own loot, chest seat x 0.35, no raft seats.
- Owner verified 2026-10-18: placing, riding, leads, leaving, self-drop, chest inventory. Chest boats hold 27 slots:
  confirmed by the owner (1.26.63, 2026-11-23).
- Dispenser: `"dispense_on": ["minecraft:water", "minecraft:flowing_water"]` on all four items; onto water a boat, on dry
  land the item is ejected, same as an oak boat beside it (verified in game (owner, 1.26.63, 2026-11-22, oak and Mallorn dispensers side by side)).

## Controls (doors, trapdoors, gates, buttons, plates)
- Doors/trapdoors/gates toggle by script (`blocks.js`); synchronized double doors are an owner convenience (2026-10-18).
- Open doors have no collision, like open gates, so walking mobs path through them (owner 2026-11-08). No mob opens a closed
  Mallorn door: accepted limit, see `NOT_IMPLEMENTED.md`. Seen in game 2026-11-08: Elven Wardens walk through open Mallorn doors.
- Wind charge (vanilla: explosion power 1.2, toggles only): `projectileHitBlock`/`projectileHitEntity` toggle Mallorn
  doors/trapdoors/gates and press buttons within 1.2 blocks of the impact. Projectile events take no filter; the
  handlers return on other projectile ids.
- Arrow/trident: the hit lands on the backing block; the button on that face is pressed when the hit is in its middle.
  The powered-only looping 30-tick native tick releases it once no arrow/trident is within 1 block.
- Plates: 4-tick poll, powered 20-tick poll, 20-tick minimum hold, AABB vs bottom quarter, Spectators excluded in the query.
- Wooden sounds: `random.wood_click` (0.6 / 0.5), `click_on/off.wooden_pressure_plate`.
- Gate in a vanilla wall: lowered model, kept current by place/break events and the gate's random tick (no explosion/piston hooks).
- Game checks: button release fires from the native tick; wind charge events deliver a valid projectile (`isValid`);
  walls actually draw an arm to the gate. Buttons work the standard vanilla way: confirmed by the owner (1.26.63,
  2026-11-23). The wall arm is an accepted limit (`OWNER_CHECKS.md`).

## Wood (logs, planks, slabs, stairs)
- Logs/bark wood: `block_face` trait with three axes; axe stripping and slab merging are `playerInteractWithBlock`
  handlers (a block component would swallow normal placement). One-tick defer: block unchanged + main-hand item type.
  Held-button repeats are ignored with `isFirstEvent`. Adventure players are left to the engine (CanPlaceOn/CanDestroy).
  Cancelling also cancels the engine swing: `swing.js` plays a copy of the vanilla swing, seen in third person only
  (first-person held-item swing is engine code; owner 2026-11-08; stays a known limitation, owner decision 2026-11-23,
  1.26.63).
- Axes: `minecraft:is_axe` tag plus vanilla ids; Unbreaking-aware wear (clamped 0-3); Creative/unbreakable skipped.
- Slab merge sound is vanilla wood placement (`dig.wood`, pitch 0.8). Fuel 15 s for logs/planks/stairs/slabs.
- Known limit: planks as anvil repair for vanilla wooden tools (needs overriding vanilla items).

## Leaves and trees
- Both leaf blocks have same-id items (30 % compost), furnace -> leaf litter (priority 240), `chest_obstruction: never`.
- Sapling: random-tick growth needs light 9 above; soils include mycelium and pale moss block (owner saw vanilla saplings
  grow on it, 1.26.63, 2026-11-21; the Great Mallorn sprout shares the list); native flower pot. Bone meal (45 % to advance a stage,
  particle) delegates to `advance()`/`growTree()`, which check soil and reservation. 2x2 groups grow the Great Mallorn;
  the job rechecks saplings/soil/trunk at start and places the trunk before the canopy.
- Great Mallorn sprout may be potted like a sapling (owner 2026-10-23). Great nut stays non-fuel, non-compost.
- Only the seeds are items (owner 2026-11-25): the sapling block is `lothlorien:mallorn_acorn` and the sprout block
  `lothlorien:great_mallorn_nut`, the same IDs as their items (`replace_block_item`). Before, a pot handed back the blocks'
  raw items ("Mallorn Sapling", "Great Mallorn Sprout"). No migration: only testers had worlds, and saplings or sprouts
  planted there before the change become unknown blocks. Owner in game 2026-11-25 (1.26.65): the pot gives the acorn back.
- Leaf decay: reach 10, event-driven since 2026-11-08 (`onBreak` on Mallorn wood/leaves, player-break and explosion events for
  vanilla ones; a player placing wood or leaves clears marks it reconnects). Cut-off leaves are marked and break on their native
  random tick, at vanilla pace; ordinary leaves have no random tick. Accepts vanilla and mixed-species logs/leaves.
- Game check: vanilla oak leaves touching only a Mallorn log (reverse recognition).

## Flora and Western Corn
- Flowers/herbs/fern: pots, compost 65, dyes (Elanor yellow, Niphredil white), suspicious-stew recipes, extra soils
  (mycelium, pale moss, muddy mangrove roots). Bone meal spreads them; fallen covers ignore bone meal (owner).
- Corn: seeds place only on farmland (`block_placer` + `!wild` permutation filter); random tick rolls first against
  `MAX_GROW_CHANCE` (0.4), then reads soil/crowding; wild corn (worldgen) never grows.
- Bees, villager farmers: not supported (hardcoded vanilla lists).

## Ground cover and dew
- Litter/blossom stack to 4 per cell through native placement (engine swing, owner 2026-11-08): both are `minecraft:replaceable`
  like vanilla leaf litter, so a click on any face or a neighbour face pointing into the cell places there, and `cover_stack`
  (`beforeOnPlayerPlace`) adds one segment to the same cover (direction, dew, grass top kept) or refuses a full one. Another
  block replaces the cover without a drop, as in vanilla; `grass_overlay.js` restores the grass the engine took under it. A
  cover never rests on a cover (own id is not a surface). Accepted in game (owner, 2026-11-08, commit 7422e5c).
- Dew forms by random tick under Mallorn leaves in the morning window (40-block leaf scan, roofs ignored by owner decision),
  stays collectible; glass bottle -> Dew bottle (8 drops) -> Bottle of morning dew. Supports (D3, 2026-12-10; vanilla part 2026-12-13): the
  engine's own answer for vanilla leaf litter on the top face (game sweep, `tools/data/vanilla_cover_support.json`: allow list plus state rules for top
  slabs, upside-down stairs and closed upside-down trapdoors), Lothlorien's own full blocks (`tools/cover_surfaces.py`), plus any other add-on's
  block with collision; the block JSON filter is face-only, `support_motion.js` checks the block below. Farmland is refused (worldgen list unchanged).
- Mallorn leaves (both kinds) give no support to vanilla items, like vanilla leaves (owner 2026-12-13, `minecraft:support` stair shape); our own mounts are unaffected (`docs/PISTON_SUPPORT.md`).
- Known limit: other add-ons' blocks need only collision, not a geometry test (`docs/PISTON_SUPPORT.md`).

## Lights, decor, ropes
- Lanterns/chandelier: chandelier = 4 lanterns (tag `lothlorien:elven_lantern`, either metal) + antler, stack 64.
- Rope: unrolls down then up, one piece per item, one stack subtraction; breaking or losing the wall drops the whole
  column (respects `doTileDrops`). Fuel 15 s. Crafting returns the dew bottle.
- Climbing is a script workaround (no climbable custom block): Jump/forward = levitation, idle = slow falling, crouch holds.
  Owner-tuned 4-tick grants re-applied every tick; our effect is told from a potion's by duration (<= 4 ticks is ours).
  Player-only (owner).
- Game check: climbing feel after the 1855fa8 revert; rope with a Slow Falling potion running.

## Food and remedies
- Salve converts to a glass bottle; Miruvor is a 4-sip durability skin (30 s cooldown after a completed sip, started
  only after the effects); Lembas compost 85; venison/swan meat cook in all four stations.
- Crafting returns glass bottles (vanilla `honey_block` result-array pattern): Miruvor 4, rope 1, star canopy 3 (2026-10-23).
  Game check: bottles on shift-click and with a full inventory.
- Limits: vanilla wolves/villagers use explicit item lists (custom foods ignored); furnace XP has no schema field.

## Phial
- Offhand Phial places one hidden light block at the holder (air only; each light carries a named tick that removes it
  once no holder wants its cell, 1.26.70), and pushes spiders/cave spiders within 8 blocks away from the nearest holder (5-tick pass, 24 per holder,
  type order alternates). Spectators and dead holders are skipped.

## Chrysalis
Final design 2026-11-28, Bedrock 1.26.65 (documented and offline-tested, not yet seen in game). Generator `tools/make_chrysalis.py`, script `chrysalis.js` + `chrysalis_rules.js`, tests `tests/chrysalis.mjs`.
- Block + item `lothlorien:chrysalis`; placeable on top of, on the four wall sides of and under any block that is not air or liquid (owner answer 1 = the mod's mounted-decoration rule, as the antler and lanterns; thin blocks hold it). It pops and drops itself when its support goes; water pops it; fire burns it (flower profile, no drop); pistons pop it. Breaking by hand or any tool drops one chrysalis at every stage, paused or not (default self-drop, no loot file).
- Only source: Ground Squirrel gifts (50 percent: weight 50 of 100 in `loot_tables/gifts/squirrel.json`; corrected 2026-12-14). The Loremaster's chapter III lesson "Butterflies" (after the squirrel lesson) hints at placing it at home and pausing it with a Golden Dandelion. No recipe, trade, worldgen, compost, pot or fuel use (owner).
- Growth: `minecraft:tick` 3600-8400 ticks, looping, **only in the unpaused permutation** (a paused chrysalis has no timer); `lothlorien:stage` 0-3 then, at stage 3 in daylight (world time 23000-12000), the block vanishes and a `lothlorien:butterfly` hatches (see `mobs/butterfly.md`, "Hatched"). About 20 minutes on average (12-28), development goes on at night, hatching waits for daylight (re-check every 3-7 minutes). Daylight is world time, so it also hatches underground and in the Nether/End. It develops only within simulation distance, like crops; whether the tick schedule survives save and reload is unverified.
- Golden Dandelion, mirrored from the vanilla baby animals (Bedrock 26.10 changelog; Minecraft Wiki "Golden Dandelion", read 2026-11-28): the first use pauses it (particle `minecraft:pause_mob_growth`, sound `mob.pause_growth`), the second makes it grow again with its age reset (owner answer 2 = back to the fresh stage, full time again; `minecraft:reset_mob_growth`, `mob.reset_growth`). Each use consumes one dandelion (not in Creative). No paused look: a paused vanilla baby looks the same.
- Bone meal does nothing: no flower/plant tag, vanilla hatching blocks and baby animals ignore it too.
- Interactable-block side effects (native arm swing on any right click, sneaking needed to build against it) are accepted: nobody builds against a torch-sized twig.

## Owner decisions
- 2026-10-23: gate hinge choice by solid neighbours and the exact wall-connection filter are closed as cosmetic limits.
- 2026-10-23: litter replacement (replacing vanilla leaf litter) is not being done.
- 2026-10-23: Great Mallorn sprout is pottable (done).
- 2026-11-25: only the acorn and the nut are items; the planted blocks share their IDs (see Leaves and trees).
- Adventure players: no scripted strip/merge (2026-10-23).
- 2026-11-08: covers become replaceable for native stacking; the scripted (third-person) swing stays where no native route
  exists (stripping, slab merge, bone meal, nectar/dew bottling, firefly release).
- 2026-11-09: native-swing alternatives rejected, the scripted swing stays: slab fold (merge would behave differently
  by circumstance), letting vanilla bone meal grow then swapping the plants (flower flicker), `entity_placer` firefly
  bottle (spawner interaction), interactable blocks (`onPlayerInteract`). Research: workspace `arm-swing.md`.

## Real limits (accepted)
- No dispenser hooks for bone meal, rope or fireflies (no Script API event).
- Villagers do not farm custom crops; wolves/villagers ignore custom food; planks do not repair vanilla wooden tools.
- Mobs do not recognise custom doors (open/break); no sculk vibration from custom blocks (no API).
- Cover support is a list, not a solidity test; the Great-tree scan can race a player building inside it.
