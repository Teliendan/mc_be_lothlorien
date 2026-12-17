# Butterfly (`tel_lothlorien:butterfly`)

Tiny hovering day flyer (the firefly's `random_hover` pattern, see [firefly.md](firefly.md)). Care policy and decisions:
[../parity/CREATURES.md](../parity/CREATURES.md).

**Files:** BP `entities/butterfly.json`, `spawn_rules/butterfly.json`. RP `entity/butterfly.entity.json`,
`models/entity/butterfly.geo.json`, `animations/butterfly.animation.json`, `render_controllers/butterfly.render_controllers.json`,
`textures/tel/lothlorien/entity/butterfly/butterfly_<colour>.png`, `.lang`.
**Art:** `tools/make_butterfly.py` (generated). A new colour needs an entry in `COLOURS`, the BP property range and `pick_wing`
randomize, and the RP texture list.

| Area | Decision |
|---|---|
| Colours | 8 bright wing colours, equal chance: red, orange, yellow, lime, turquoise, blue, violet, pink. Each has a dark rim and pale spots |
| Variant | int property `tel_lothlorien:wing` 0-7 (`client_sync`), rolled by event `tel_lothlorien:pick_wing` at `minecraft:entity_spawned`; the render controller picks `Array.wings[property]` (order = `COLOURS`) |
| Body | collision 0.3 x 0.3, 2 HP, speed 0.06, no attack, no baby/breed/tame/ride; families `tel_lothlorien_butterfly`, `mob`, `arthropod`; no drops, no XP, no bottle capture |
| Sounds | No own hurt or death sound: the engine default thuds were heard in game and accepted (verifier exception). A fed butterfly eats silently like the bee (`eat` `""`) |
| Spawn | surface on grass or dirt, biome tag `tel_lothlorien`, light 8-15 (not a clock gate), distance 10-40, herd 3-5, weight 10, `density_limit.surface` 10, pool `animal`; standard `despawn_from_distance` |
| Behaviour | float 0, panic 1, flower `tempt` 2 (vertical), `random_hover` 4 (xz 8, y 2, height 1-2 above ground; integers only, fractions fail to load), look around 6. No flower targeting or pollination by design; bee integration stays owner-deferred after unsuccessful tests |
| Care | 31 plant items both lure and heal 2 HP: 27 vanilla flowers and 4 custom (Elanor, Niphredil, Mallorn blossom, nectar bloom). Feeding fires `tel_lothlorien:fed` (group `tel_lothlorien:kept`, persistent). Native `leashable_to` anchor; `emit_flap` game events without sound. No breeding, bee hives, honey, sting or poisonous-flower rules |
| Model | 1x1x4 body, 2x2x2 head, two flat 6x6 wings (`mirror` on the right one), 32x32 texture; wings flap +-45 deg about the body (z) and the body bobs |

## Hatched butterflies
A `tel_lothlorien:chrysalis` spawns the butterfly with event `tel_lothlorien:hatched` (documented, untested in game):
- It rolls the colour with `pick_wing`, sets `tel_lothlorien:hatched` true and adds the groups `tel_lothlorien:kept` (persistent) and
  `tel_lothlorien:home_birth`: `minecraft:home` `random_movement` radius 12 (`HOME_RADIUS` in `scripts/chrysalis_rules.js`, tested
  equal) plus `move_towards_home_restriction` priority 3 (the vanilla bee and baby happy ghast pair, with `random_hover`).
- A lead removes `home_birth` (`tel_lothlorien:leashed`). On release `tel_lothlorien:rehome` sets the home where it was released, only
  if `hatched`; wild butterflies stay free. This is the elf pattern.
- A flower lure is not a move: a lured hatched butterfly flies back home when the lure ends (owner decision).
- Fallback if the home fails in game: drop `home_birth`, keep it persistent and free-roaming, and say so in the wiki.
