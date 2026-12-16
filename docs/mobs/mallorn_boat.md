# Mallorn boats

**Final (owner, 2026-10-01).** Verified in game, except the last round (chest 2 back, seat 0.35, shared `lead`
locator at (20, 11, 0) fixing a content-log error), which was approved from renders. History: git log of this file
and `tools/make_mallorn_boat*.py`.

Four boats: `lothlorien:mallorn_boat`, `mallorn_chest_boat`, `mallorn_heartwood_boat`, `mallorn_heartwood_chest_boat`.
**Interaction review (owner, 2026-10-18; target 1.26.52):** leads, boarding, steering,
leaving and ordinary self-drop work well. The report does not enumerate variants,
mob species or chest-content spilling. All four items now declare 60-second fuel;
the remaining native dispenser/environment/chest checks are distinguished from
verified behavior in [../parity/BLOCKS_ITEMS.md](../parity/BLOCKS_ITEMS.md).
**One command regenerates every file**: `python -B tools/make_mallorn_boat_family.py` (runs both model generators;
heartwood art = recolour of the silver art; chest geometry; icons; BP entities, items, recipes, loot; RP client
entities; lang and item_texture entries). Do not hand-edit the generated files.

## Engine side
- BP entities are copies of vanilla `boat` / `chest_boat` (1.26.30) with `runtime_identifier` `minecraft:boat` /
  `minecraft:chest_boat`: the hard-coded boat class does placing, steering, the boat UI and the 27-slot chest.
  Entity format = the vanilla file's 1.26.30, on purpose: from 1.26.60 the game ignores the seats' rotation lock and riders turned freely
  (owner, 1.26.70, 2026-12-16; works in game, owner the same day; fixed by Mojang in preview 27.0.20, so raise it once stable has that).
  Bamboo-raft seat group dropped; own loot tables. Chest boat seat at x 0.35 (vanilla 0.2 would sit in the chest).
- Items: `entity_placer` + `liquid_clipped`, stack 1, fuel 60 seconds (six smelts); plain boats use `itemGroup.name.boat`, chest boats use `itemGroup.name.chestboat`. `dispense_on` water and flowing water: a dispenser places the boat onto water and ejects the item on dry land, like the oak boat (verified in game, owner, 1.26.63, 2026-11-22).
- Recipes: boat = 5 planks in a U (silver or heartwood planks); chest boat = chest over the boat (shaped only).
- Client: the `hull` bone is turned by the actor yaw (a runtime boat does not turn a custom model); one `lead`
  locator, identical in every geometry (they share locators), on the bow neck; paddles row while ridden and moving;
  the chest is the vanilla chest drawn by a second render controller from `textures/entity/boat/chest_boat_oak`
  (nothing of Mojang's copied).
- Lead: right-click enters the boat, as with vanilla boats; shears cut it.
- **Waterline** (owner screenshot next to a vanilla oak boat, 2026-11-08: "full of water, half way sunk"): both float
  about equally deep, water ~2-3 px up the 9 px hull, but vanilla's 3 px floor stays dry and ours (2 px plain, 3 px
  prettier) was covered, so the hull looked flooded. The `turn` animation lifts the `hull` bone 4 px (chest included)
  and every seat rises 4/16 block (`MODEL_LIFT_PX` in the generator; `tests/boats.mjs` checks both), keeping the
  owner-checked rider-to-floor height. A 3 px lift was verified in game except at the bottom of the wave bob, where
  about 1 px of water still showed (owner, 2026-11-08); 4 px works through the whole bob (owner, "It works now",
  2026-11-08).
- **Hit wobble** (owner asked 2026-11-08: vanilla boats shake when hit, ours did not; the roll is part of the hard-coded
  renderer). `scripts/boat_wobble.js` bumps the synced int property `lothlorien:hits` (0..7) on every player melee hit
  (`entityHitEntity`, filtered to players; damage events do not fire for boats, MCPE-174388). The client
  `pre_animation` restarts `variable.wobble_t` when the count changes, and the `wobble` animation rolls the `hull` bone
  about the long axis for 0.5 s with the Java-documented vanilla curve sin(h)·h²/10 degrees (h = 10 → 0 hurt ticks,
  about ±6°), alternating direction per hit. The chest geometry shares the bone, so the chest rocks too. Projectile
  hits do not rock it. Verified in game (owner, 2026-11-08).
- **Drop.** Owner report (2026-11-08): breaking a Mallorn boat with an axe dropped an oak boat. The boat class picks
  the drop in code from the boat's variant (vanilla's own boat loot table is empty), and a spawned Mallorn boat is
  variant 0 = oak. The ordinary break reported on 2026-10-18 dropped the Mallorn boat through its loot table.
  `scripts/boat_drop.js` (rules `boat_drop_rules.js`, test `tests/boat_scripts.mjs`) records the boat's place in
  `beforeEvents.entityRemove` (unfiltered: only that event still has the location) and next tick swaps one oak
  (chest) boat item within 2.5 blocks for the matching Mallorn item, keeping its motion. Oak boats spilled from a
  chest boat's inventory stay as they are. Limit: an oak boat item already lying within 2.5 blocks when a Mallorn
  boat disappears without its own oak drop (chunk unload, loot-table break) is converted too. Verified in game
  (owner, 2026-11-08).

## Models (owner's brief and decisions)
Elven boat: long and slender, pointed at both ends, ends higher than the middle, clear front (swan neck at the bow,
geometry +X), no sail. Mallorn palette: silver planks, gold gunwale and leaves; heartwood = golden wood, silver trim.
- **Default** (owner chose it after asking whether the art follows the Minecraft style guide):
  `tools/make_mallorn_boat_planks.py`, 28 elements: straight midship, bow and stern tilted up, turned side planks
  meeting at stem posts, watertight bottom, swan neck with a level head. Chest boats use the same hull with the
  straight midship 2 longer at the stern so the chest sits further back (x -10..2).
- **"Prettier boats"** (opt-in, per player): `tools/make_mallorn_boat.py`, the stepped 158-cube model (also draws the
  icon); breaks the style guide on element count and stair curves, hence opt-in. Chest at x -10..2 fits as it is.
- Switch: RP pack setting `lothlorien:pretty_boats` (manifest v3 `settings`; Resource Packs -> Lothlorien RP -> gear
  icon), read by the boat and chest render controllers. Verified in game.
- Icon: vanilla boat-icon projection (inventory pose [30, 225, 0]); chest boats have a smaller isometric
  chest at the stern. The owner accepted the icon revision with the 2026-10-03 icon set.
