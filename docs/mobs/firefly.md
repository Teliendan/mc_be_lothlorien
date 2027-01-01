# Firefly (`tel_lothlorien:firefly`)

Tiny hovering night flyer (analogue: bee `navigation.hover` / `random_hover`). Care policy and the bottle rules:
[../parity/CREATURES.md](../parity/CREATURES.md).

**In game (Vibrant Visuals):** glow, bottle icon, night spawning, catching with a glass bottle, and the full-inventory refusal.
**Files:** BP `entities/firefly.json`, `spawn_rules/firefly.json`, `items/bottle_of_fireflies.json`. RP `entity/firefly.entity.json`,
`models/entity/firefly.geo.json`, `animations/firefly.animation.json`, `render_controllers/firefly.render_controllers.json`,
`textures/tel/lothlorien/entity/firefly.png` (+ `firefly_mers.tga`, `firefly.texture_set.json`), `textures/tel/lothlorien/items/bottle_of_fireflies.png`,
`.lang`, `item_texture.json`. **Art:** `tools/make_firefly.py` (green abdomen glows).

| Area | Decision |
|---|---|
| Body | collision 0.2 x 0.2, 2 HP, speed 0.08, no attack, no baby/breed/tame/ride; families `tel_lothlorien_firefly`, `mob`, `arthropod`; no drops, no XP. No own hurt or death sound: the engine default thuds were accepted in game (verifier exception) |
| Spawn | surface on grass or dirt, biome tag `tel_lothlorien`, light 0-7 (night or shade, not a clock gate), distance 10-40, herd 2-4, weight 6, `density_limit.surface` 6, pool `animal`; standard `despawn_from_distance` |
| Behaviour | float 0, panic 1, `random_hover` 4 (xz 6, y 3, height 1-3 above ground), look around 6; native `emit_flap` game events, no flight sound |
| Glow | PBR texture set (the vanilla glow squid and allay way): `firefly.texture_set.json` + `firefly_mers.tga`, emissive (G) 255 on every face of the green abdomen, 0 elsewhere. Owner: the whole abdomen glows, no halo particle, no dynamic light. These did not glow: an `entity_emissive_alpha` alpha mask, `ignore_lighting` in the render controller, an unlit `particles_alpha` sprite |
| Care | Bottle-only: no lead, lure, food, healing or breeding, no dispenser use. A released firefly gets group `tel_lothlorien:released` (persistent); wild ones despawn normally |
| Item | Bottle of Fireflies, stack 16. Icon: the vanilla empty bottle with two bright dots and a dim one, each in a lime glow; the glass stays empty (owner: no green fill). Jar and lantern recipes use it as a resource, not as a named-animal enclosure |

## Catch and release (scripts/fireflies.js, scripts/bottles.js)
- **Catch:** a main-hand glass bottle on the firefly. The native interaction succeeds (engine arm swing) and the after event
  catches in the same tick (the firefly is still valid; the bottle is delivered before the firefly is removed). Name and current
  health go into visible localized raw lore; healthy unnamed catches stay plain. Only name and current health are saved; health
  above the restored actor's maximum is clamped.
- **Full inventory:** when the filled bottle has no room (a stack of glass bottles; a single held bottle still swaps in hand) the
  catch is refused: the firefly and bottles stay, the player hears `bundle.insert_fail` and reads
  `tel_lothlorien.message.firefly.inventory_full` (`swapHeldBottle(..., refuseWhenFull)`; `tests/small_flyer_interactions.mjs`)
  [in game]. Release still drops its glass bottle at the feet when full, like nectar and dew bottling.
- **Release:** item component `tel_lothlorien:release_firefly` (`onUseOn`), so an interactive block takes the click first and sneaking
  uses the bottle on it; never a cancelling before event. The cell beside the clicked face must have no water or collision (air, hidden
  light, plants and carpets are fine), else the bottle stays full. Spawns one persistent firefly with the saved name and health and
  returns plain empty glass. Empty-glass name and lore never transfer. An anvil title does not rename the animal.
- **Sounds:** capture plays vanilla `bottle.dragonbreath` (volume 0.35, pitch 1.5; accepted); release plays it at pitch 1.3.
  Water cues were rejected. The sound is native: no audio file is copied into the mod.
