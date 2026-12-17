# Mallorn boats

Four boats: `tel_lothlorien:mallorn_boat`, `mallorn_chest_boat`, `mallorn_heartwood_boat`, `mallorn_heartwood_chest_boat`. Final design;
verified in game (owner) except the last art round (chest 2 back, seat 0.35, a shared `lead` locator fixing a Content Log
error), which was approved from renders. Leads, boarding, steering, leaving and self-drop work; native dispenser, environment
and chest checks are listed in [../parity/BLOCKS_ITEMS.md](../parity/BLOCKS_ITEMS.md).

**One command regenerates every file:** `python -B tools/make_mallorn_boat_family.py` (runs both model generators; heartwood art
is a recolour of the silver art; chest geometry; icons; BP entities, items, recipes, loot; RP client entities; lang and
`item_texture` entries). Do not hand-edit generated files.

## Engine side
- **Entities** copy vanilla `boat` / `chest_boat` with `runtime_identifier` `minecraft:boat` / `minecraft:chest_boat`: the
  hard-coded boat class does placing, steering, the boat UI and the 27-slot chest. The format is the vanilla file's
  `1.26.30` **on purpose**: from 1.26.60 the game ignores the seats' rotation lock and riders turn freely [in game]. Mojang fixed
  it in preview 27.0.20; raise the format once stable has that. Bamboo-raft seat group dropped; own loot tables; chest-boat seat at
  x 0.35 (vanilla 0.2 would sit in the chest).
- **Items:** `entity_placer` + `liquid_clipped`, stack 1, fuel 60 s (six smelts); plain boats in `itemGroup.name.boat`, chest boats
  in `itemGroup.name.chestboat`. `dispense_on` water and flowing water: a dispenser places the boat on water and ejects the item on
  dry land, like the oak boat [in game].
- **Recipes:** boat = 5 planks in a U (silver or heartwood); chest boat = chest over the boat (shaped only).
- **Client:** the `hull` bone follows the actor yaw (a runtime boat does not turn a custom model). One `lead` locator, identical in
  every geometry (they share locators), on the bow neck. Paddles row while ridden and moving. The chest is the vanilla chest drawn
  by a second render controller from `textures/entity/boat/chest_boat_oak` (nothing of Mojang's is copied).
- **Lead:** right-click enters the boat, as with vanilla boats; shears cut it.

## Behaviours added by script and animation
- **Waterline:** the hull looked flooded next to a vanilla oak boat: both float equally deep, but vanilla's 3 px floor stays dry and
  ours was covered. The `turn` animation lifts the `hull` bone 4 px (chest included) and every seat rises 4/16 block
  (`MODEL_LIFT_PX` in the generator; `tests/boats.mjs` checks both), keeping the rider-to-floor height. 3 px still showed about
  1 px of water at the bottom of the wave bob; 4 px works through the whole bob [in game].
- **Hit wobble** (vanilla boats shake when hit; the roll is part of the hard-coded renderer). `scripts/boat_wobble.js` bumps the
  synced int property `tel_lothlorien:hits` (0..7) on every player melee hit (`entityHitEntity` filtered to players; damage events do
  not fire for boats). The client `pre_animation` restarts `variable.wobble_t` when the count changes; the `wobble` animation rolls
  `hull` about the long axis for 0.5 s on the Java curve sin(h)·h²/10 degrees (h = 10 to 0, about ±6°), alternating direction per
  hit. The chest geometry shares the bone and rocks too. Projectile hits do not rock it [in game].
- **Drop:** the boat class picks the drop in code from the boat variant (vanilla's boat loot table is empty) and a spawned Mallorn
  boat is variant 0 = oak, so an axe break dropped an oak boat. `scripts/boat_drop.js` (rules `boat_drop_rules.js`, test
  `tests/boat_scripts.mjs`) records the boat's place in `beforeEvents.entityRemove` (unfiltered: only that event still has the
  location) and next tick swaps one oak (chest) boat item within `SEARCH_RADIUS` 2.5 blocks for the matching Mallorn item, keeping
  its motion [in game]. Oak boats spilled from a chest boat's inventory stay. **Limit:** an oak boat item already lying within 2.5
  blocks when a Mallorn boat disappears without its own oak drop (chunk unload, loot-table break) is converted too.

## Models (owner's brief)
Elven boat: long and slender, pointed at both ends, ends higher than the middle, clear front (swan neck at the bow, geometry +X),
no sail. Palette: silver planks with gold gunwale and leaves; heartwood = golden wood with silver trim.
- **Default** (owner's choice after asking whether the art follows the Minecraft style guide): `tools/make_mallorn_boat_planks.py`,
  28 elements: straight midship, bow and stern tilted up, turned side planks meeting at stem posts, watertight bottom, swan neck with
  a level head. Chest boats use the same hull with the midship 2 longer at the stern, so the chest sits at x -10..2.
- **"Prettier boats"** (opt-in per player): `tools/make_mallorn_boat.py`, the stepped 158-cube model (it also draws the icon). It
  breaks the style guide on element count and stair curves, hence opt-in. The chest at x -10..2 fits it as is.
- **Switch:** RP pack setting `tel_lothlorien:pretty_boats` (manifest `settings`; Resource Packs, Lothlorien RP, gear icon), read by the
  boat and chest render controllers [in game].
- **Icon:** vanilla boat-icon projection (inventory pose [30, 225, 0]); chest boats show a smaller isometric chest at the stern.
