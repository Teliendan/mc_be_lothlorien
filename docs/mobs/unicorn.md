# Unicorn (`tel_lothlorien:unicorn`)

A rare, timid horse that only a Friend of Lothlorien can approach and bond with. Built from the vanilla horse (body, walk and look
animations) and the deer's Harmony wariness. Care policy and decisions: [../parity/CREATURES.md](../parity/CREATURES.md).
Spawning, taming, riding without a saddle, one-block steps while ridden, the head turn and the three-offer lure with its 10 s pause
work [in game]. Flight distances and spawn frequency were never measured.

**Files:** `tools/make_unicorn.py` writes BP `entities/unicorn.json` and the RP entity, geometry, animation, render controller and
texture (edit the generator, not the output; it imports the wariness table from `tools/wildlife_wariness.py`). BP
`spawn_rules/unicorn.json`, `scripts/unicorn.js` + `unicorn_rules.js`; the alarm in `scripts/deer.js`. RP `sounds.json`,
`texts/en_US.lang`. Tests: `tests/unicorn.mjs`.

| Area | Decision |
|---|---|
| Identity | `tel_lothlorien:unicorn`, "Unicorn", egg `#f3f1f7` / `#b9a6d6`; families `tel_lothlorien_unicorn`, `mob` |
| Body | Collision 1.4 x 1.6; **the best horse**: 30 HP, movement 0.3375, jump strength 1.0 (vanilla ranges 15-30, 0.1125-0.3375, 0.4-1.0). Placeholder-grade art, not yet judged against the forest |
| Model | Vanilla `geometry.horse.v3` without saddle, bridle, bags and mule ears, plus a three-step horn; pearl coat (white horse tinted), lilac mane and tail, ivory horn |
| Spawning | Biome tag `tel_lothlorien`, grass or dirt, light 7-15, **weight 2 (deer 10)**, single animal, `density_limit.surface` 1, distance 24-44, pool `animal`. No depth filter; wild ones despawn normally |
| Lead, armor, breeding | Not leashable; no armor, equipment, inventory or saddle slot, no equip/shear/dispenser route (owner kept the equipment exclusion). No breeding or foals |
| Persistence | Bonded = `minecraft:persistent`; a name tag keeps a wild one |
| Drops | None, no XP |
| Harmony | A bonded unicorn ignores the player's state (no flight). Hurting any unicorn alarms animals within 20 blocks, like the deer; it stays bonded. **A player kill costs 10 Harmony** (owner: the forest's most sacred creature; `DEED_COSTS`), counted when the player or the unicorn is in the forest |
| Names | Native nameable; owner-only naming once bonded (the before-event gate stays); wild naming keeps the native path |

## Wariness and lure
- **Flight:** native per-player flight by band tag (`tools/wildlife_wariness.py`). A **Guest is fled from like Uneasy (13 / 6)**;
  Friend 3 / 2, Shunned 20 / 10, Hated 30 / 15; alarmed 36 / 18 for 20 s; wolves at the goal radius (30), monsters not. Each band's
  distance is a `distance_to_nearest_player` gate (the engine ignores per-entry `max_dist`). Fast flight: walk x1.4-1.6, sprint
  x1.7-2.1. Animals saved before the flight existed stay fearless until the first alarm (owner: no migration).
- **Lure:** group `tel_lothlorien:lure` with vanilla `tempt` on Elanor (priority 4, `within_radius` 10), added at spawn and outside the
  offer pause. Only a Friend is exempt from the flight, so only a Friend can lure; a Guest or worse holding Elanor is fled from at
  the table distance. A Friend without Elanor keeps 3 blocks (2 sneaking) away; one holding it is not fled from (`has_equipment !=`).
- **Offer pause:** native group `tel_lothlorien:offer_wait` (a 10 s non-looping `minecraft:timer`) whose `tel_lothlorien:offer_ready`
  event ends the pause and re-adds the lure through `lure_on`. `unicorn.js` triggers `tel_lothlorien:offer_taken` only after an accepted,
  non-final offer and answers "wait" while property `tel_lothlorien:offer_ready` is false. The pause counts loaded time. An alarm
  removes the pause and sets `offer_ready` true, because the alarm group owns the entity's one `minecraft:timer`.

## Taming and riding
- **Bond in three offers:** right-click with Elanor as a Friend, three times, at least `OFFER_GAP_TICKS` 200 (10 s) apart; each
  takes one Elanor (not in Creative) with munching and crumbs; hearts only at the bond (7, like vanilla taming; owner). Each accepted offer heals 2 HP.
  Refusals (item kept): not a Friend ("does not trust you yet"), Harmony below 0 ("restless spirit"), alarmed, too soon. Trust
  (`tel_lothlorien:trust` 0-3) and the pause stay on the unicorn, so offers can be spread over visits.
- `tel_lothlorien:become_tame` adds group `tel_lothlorien:bonded`, which the state events never remove. No `minecraft:tameable` or
  `tamemount` (both consume items or tame without the Friend check).
- **Bonded group:** `is_tamed`, `persistent`, `healable` (Elanor 2 HP, `force_use: false`: full-health Elanor mounts),
  `rideable` (one seat), `player_ride_tamed`, `can_power_jump`, `input_ground_controlled`, `variable_max_auto_step` 1.0625 (it steps
  up one block while ridden). **No saddle is needed and none can be put on**; a wild unicorn has no `rideable` at all.
- The owner's id is a dynamic property; anyone else's mount, feed or name interaction is cancelled ("bonded to someone else").
- The bonded owner is told when it dies (`unicorn.died`).
- **Open for the game:** mounting and steering with `input_ground_controlled` without `is_saddled`; whether the owner-only cancel
  stops the mount; native heal-versus-mount precedence.

## Movement, fall damage, animations
- **Swimming** copies the installed horse: float chance 0, underwater passenger dismount after 2 s, buoyancy 1, no applied gravity,
  `bobbing`, auto-step from water, flowing water, lava and flowing lava. Drowning and lava damage are kept; no immunity.
  Untested in game: ridden and unridden crossing, bank exit, sustained-submersion dismount.
- **Fall damage:** `minecraft:damage_sensor` fall with multiplier 0.5 and modifier -3. Vanilla horses take `ceil(distance * 0.5 - 3)`
  by engine code for horses only; a custom entity would take `ceil(distance - 3)`. Owner: a full power jump hurt the unicorn, and
  "the unicorn is supposed to be better than a horse, not worse"; after the fix it feels forgiving from a big height and stays at
  horse level (about 3.5 hearts from 20 blocks). Jump strength 1.0 reaches about 5.3-5.9 blocks, so a full jump cost 3 HP (10 %)
  before and 0 after. Real falls: 10 blocks 7 HP before, 2-3 after (horse 2); 20 blocks 17 before, 6-8 after (horse 7). Same
  mechanism as the vanilla camel (`damage_modifier -4`). Rejected: full damage above its own jump. The game applies multiplier
  and modifier in an undocumented order; tests are offline only. A rider's own fall damage is unchanged.
- **Animations:** the horse's walk and look-at-player, plus its own versions of what the engine computes only for the vanilla
  horse (offline preview only):
  - **Leap:** `stand_anim` eases up while a ridden unicorn rises (`vertical_speed > 1`, off the ground, out of water): body 25° nose-up
    about the point under the rider (the rider does not move), forelegs tucked, hind legs back.
  - **Grazing:** standing, unridden, on the ground: head down 85° for 9 of every 45 s, each unicorn at its own time (the horse's 110°
    buried the horn). Animation only: no `eat_block`, no grass turned to dirt (owner).
  - **Tail:** slow swish, an occasional flick, streams at speed and in a leap. `head_y_rotation(0)` stays clamped.
- **Dismount hint:** the hint above the hotbar shows the raw key `action.hint.exit.tel_lothlorien:unicorn` unless the lang file has it.
  The plain key, `action.hint.exit.scheme.tel_lothlorien:unicorn` and `action.hint.exit.console.tel_lothlorien:unicorn` (the last two by
  analogy with vanilla) are in all locales with the vanilla horse wording. Boats have no such key either; nobody reported them.
- **Sounds:** the horse's idle, hit and death; `eat` = `mob.horse.eat`. Hooves by ground like the horse in `interactive_sounds`
  (wood or soft, heavy step, gallop) under the full id; the old `entity_sounds` step stays as fallback. `jump`, `land` (horse files at
  pitch 1.1) and a breath every 5 s at a ridden gallop come from the client entity (`leap_sounds`, `gallop_breath` controllers):
  the engine code for the horse's `jump`, `land`, `breathe` is assumed horse-only, so `sounds.json` binds none of them and nothing
  plays twice. Unreachable: saddle, armor, chest, `mad`, foal sounds.
