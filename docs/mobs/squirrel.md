# Ground squirrel (`tel_lothlorien:squirrel`)

A small shy ground animal with a gift errand. Analogue: rabbit and chicken for the body, the white deer for the errand (guide
beacon + `follow_target_leader`). Owner brief: brown (no gold or silver); give it a nut and, **as a Friend of Lothlorien only**, it
runs off and brings back a small gift. The gifts make ground petals renewable and bring Nectar Blooms, Chrysalises, athelas or corn
seeds; **a squirrel gift is the only source of a Chrysalis** (owner: leaf litter is no longer a gift). Spawn, wariness, the Friend
errand and gifts work [in game]. Care policy, offers, sessions and limits: [../parity/CREATURES.md](../parity/CREATURES.md).

**Files:** BP `entities/squirrel.json`, `spawn_rules/squirrel.json`, `loot_tables/tel/lothlorien/gifts/squirrel.json`, `scripts/squirrel.js` +
`squirrel_rules.js`; the alarm in `scripts/deer.js`; flight in the entity's `state_wild` group. RP `entity/squirrel.entity.json`,
`models/entity/squirrel.geo.json`, `animations/squirrel.animation.json`, `render_controllers/squirrel.render_controllers.json`,
`textures/tel/lothlorien/entity/squirrel/squirrel_{brown,russet,dark}.png`, `particles/dig_crumbs.json`, `sounds.json`, `.lang`.
**Art:** `tools/make_swan_squirrel.py`. Tests: `tests/swan_squirrel.mjs`, `tests/swan_squirrel_interactions.mjs`.

| Area | Decision |
|---|---|
| Identity | "Ground Squirrel", egg brown `#7c5232` / cream `#ecdcb4`; families `tel_lothlorien_squirrel`, `mob`. A ground species with no climbing behaviour: a design choice, not a claim that Bedrock animals cannot climb |
| Body | Collision 0.4 x 0.5, 4 HP, speed 0.28, no attack, no baby, breeding, taming or riding. Nameable, leashable, native `leashable_to` anchor, `can_stand_on_powder_snow` (no freezing immunity). A lead interrupts an errand |
| Coat | Property `tel_lothlorien:coat`: brown 55 % / russet 25 % / dark brown 20 %, random on spawn, client synced. Pale and dark flank stripes, cream belly, banded plume tail |
| Spawn | Surface on grass or dirt, biome tag `tel_lothlorien`, light 7-15, herd 1-2, weight 12, `density_limit.surface` 6, distance 12-40, pool `animal` |
| Despawn | Standard `despawn_from_distance`. A name tag or outside/leashed feeding keeps it (group `kept`); inside, wild healing and errands add no persistence (owner) |
| Behaviour | float 0, panic 1 (x1.5), avoid 3 (native band-tag flight in `state_wild`), acorn `tempt` 4, stroll 6, look at player 7, look around 8 |
| Harmony | The deer's table by band ([swan.md](swan.md), `tools/wildlife_wariness.py`); a Guest or Friend holding a Mallorn acorn does not scare it. A player kill costs 3 Harmony (an animal) |
| Cooldown | `COOLDOWN_TICKS` 12000 (10 min world time) after delivery, in dynamic property `tel_lothlorien:gift_ready_at`, set when the gift is spawned |
| Gift table | `loot_tables/tel/lothlorien/gifts/squirrel.json`, one roll, weights summing to 100: Chrysalis 50 x1, Nectar Bloom 25 x1, Western Corn seeds 15 x1-3, athelas 10 x1-2. Mallorn blossom was removed (Gardeners sell it; the owner wanted the chrysalis at 50 %). The table is the balance source |
| Drops | None; XP 1-2 on a player kill |
| Sounds | **Placeholders:** vanilla rabbit sounds at pitch 1.5-1.9, a faint chicken step. `eat` = `random.eat` records the acorn munch the script plays (`scripts/animal_food.js`; the engine never feeds it, so nothing plays twice) |
| Animations | Procedural Molang: `idle` (tail and head sway), `walk` (diagonal legs, body bob, tail), vanilla `look_at_target`; digging below |

## The offer
Right-click with a Mallorn acorn (a `minecraft:interact` entry, "Offer Acorn"). Every answer says why. The acorn is eaten only after
the errand has started; a Creative Friend pays no food charge.
- **Refused, acorn kept:** Harmony below 0; not a Friend; cooldown (`squirrel.full`); no standable spot 10-14 blocks away; already
  on an errand (`squirrel.busy`); alarmed (`squirrel.startled`).
- **Hurt:** a hurt Friend's acorn starts the errand and heals it (one acorn). Only on cooldown does a hurt squirrel eat and heal
  (`squirrel.fed`).
- **Outside Lothlorien** (depth 0) the acorn is ordinary food and the squirrel says it runs no errands there (`squirrel.outside`).
  An errand squirrel clicked out there ends with `squirrel.abort` first.
- Gifts need a **Friend** (owner, squirrel and white deer alike); luring and feeding stay open to calm players.

## The errand
- The acorn is eaten at the start. `state_guiding` follows a moved `guide_beacon` (a transient actor; `white_deer.js` exports
  `stand`; no sweep, so no registry): away 10-14 blocks (`AWAY_DISTS` 14, 12, 10; 20 s at most, `AWAY_TIMEOUT`), dig 3-5 s standing
  still (`state_digging`, `DIG_TICKS` 60-100), return.
- Within `GIFT_DIST` 2.5 blocks horizontally (2 vertically) of the player, every stack rolled from the table (native
  `LootTableManager`, spawned with `spawnItem`) lands at the player's feet, then the cooldown, optional hearts and chat. No terrain
  clearing, no teleport.
- **Endings without a gift (the acorn is gone):** the player 40+ blocks away (`ABORT_DIST`), the 2-minute cap, a lost Friend, a
  dead, invalid or Spectator player, a dead or invalid squirrel, a dimension change, a lead or an alarm. Each tells the player why
  (`abort`, `alarmed`, `stop_leashed`); only a gone player or a dead squirrel is silent. A tick that throws ends the errand with
  `abort`. Optional deed errors never interrupt an accepted errand.
- **Leaving the forest is not an ending:** an errand that started inside finishes wherever it runs. (The old per-10-tick `insideAt`
  check ended errands whose away point lay outside with "loses its way" and cost two native calls per tick.) Nothing per player or
  global survives an abort.
- An errand that cannot finish (the player stands on an unreachable platform) ends at the 2-minute cap with the abort message.
- Debug lines: `/scriptevent tel_lothlorien:debug`, prefix `squirrel:`; one per offer outcome, accept, phase change, gift and end;
  never per tick.

## Digging (animation, particles, sound)
- **State machine:** `squirrel.js` fires `tel_lothlorien:dig_start` / `dig_end` when the errand enters and leaves the dig phase. They set
  the client-synced property `tel_lothlorien:digging` and swap `state_guiding` for `state_digging`: no follow goal, and a native hold
  `behavior.timer_flag_1` (priority 3, 10 s, controls move and look, as the vanilla sniffer's stand-up), with wolf and monster flight
  at priority 2 above it. The hold's `on_end` (`trigger_on_end_when_interrupted`, event `dig_stopped`) clears the property when a
  hit (panic) or a wolf breaks the dig, and the squirrel comes back early. The script reads the property once per check while
  digging. Every other ending clears it and removes `state_digging` in JSON: `guide_end` (gift, abort, lead, player gone, and on load
  after a reload via `deer.js`), `guide_abort`, `alarm`, `guide_start`.
- **Why a hold:** with only the moved beacon and `state_guiding`, `follow_target_leader` hands over inside `follow_distance` 1 (the
  approach/flee trap noted in `bedrock-mobs` `behaviour.md`), the squirrel overshot and circled back, and the base `random_stroll`
  ran free; the client plays the dig only while it stands (`query.modified_move_speed < 0.1`), so nothing ever showed
  [in game: "runs in circles, no particles" before the hold, works after]. Tests: `while it digs nothing walks the squirrel`
  (`swan_squirrel.mjs`) and three dig scenarios in `swan_squirrel_interactions.mjs`.
- **Client:** controller `squirrel.dig` plays `dig` (head down, front paws scratching in 1.2 s bursts), six `tel_lothlorien:dig_crumbs`
  per scratch at locator `dig` (an own root bone, the vanilla allay/camel pattern; between the front paws, 1.5 px up) and a quiet
  gravel scrape (`mob.tel_lothlorien.squirrel.dig`, vanilla `sounds/step/gravel1-4`, volume 0.2: quieter than a vanilla gravel step).
- **Crumbs must be visible:** the first version (half-size 0.02-0.04, 2x2 px patches, spawned 0.03 above the floor with collision
  radius 0.04, rising 0.08 blocks, gone in 0.3-0.6 s, brown on brown) could not be seen. Now: vanilla block-crumb size
  0.075-0.15 blocks cut as 4x4 px patches (as `block_destruct`), gravity 9.8, drag 0.5, collision radius 0.01, speed 1.5-3 (the
  `warden_dig` physics, slower), 0.6-1.2 s [in game after the fix]. Test `dig crumbs are vanilla block-crumb size,
  start above the floor and fly up visibly` (`swan_squirrel.mjs`). Script cost: two events per errand.
