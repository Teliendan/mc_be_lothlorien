# Deer (`tel_lothlorien:deer`)

Skittish prey, a herd grazer. Analogues: rabbit (avoid the player, panic), cow and sheep (breed, baby, tempt). Care policy and
parity decisions: [../parity/CREATURES.md](../parity/CREATURES.md). The white deer is a separate entity:
[white_deer.md](white_deer.md).

**Files:** BP `entities/deer.json` (edited by hand; the avoid/tempt blocks come from `tools/wildlife_wariness.py`),
`spawn_rules/deer.json`, `loot_tables/tel/lothlorien/entities/deer.json` + `deer_buck.json`, `items/venison_raw|venison_cooked|deer_antler.json`,
`recipes/furnace_venison.json`, `scripts/deer.js` + `deer_rules.js`. RP `entity/deer.entity.json`, `models/entity/deer.geo.json`,
`animations/deer.animation.json`, `render_controllers/deer.render_controllers.json`, `textures/tel/lothlorien/entity/deer/`, `sounds.json`.
**Art:** `tools/make_deer.py` (geometry, both entity textures, the three item icons; the leg shape is the env var `DEER_LEGS`: `slim` (default), `sturdy` or `step`).

## Identity, body, spawning
| Area | Decision |
|---|---|
| Identity | `tel_lothlorien:deer`, "Deer", egg brown `#9a6a3e` / cream `#f1e4c3`; summonable and spawnable |
| Families | `tel_lothlorien_deer`, `mob`. **Not `rabbit` or `sheep`**: vanilla wolves and foxes must not hunt it by family |
| Body | Collision 0.9 x 1.4; 14 HP; movement 0.24 (between cow 0.2 and rabbit 0.3); no attack, no knockback resistance. Baby `scale` 0.5 with a dedicated fawn geometry |
| Sex | Enum property `tel_lothlorien:sex` doe/buck (client synced) from `entity_spawned` / `entity_born`; bucks have antlers. Loot differs by sex through two adult groups (loot conditions cannot test custom properties) |
| Surface | Surface spawn on `grass_block` or `dirt` (dirt: grass under our plants dies, MCPE-184249), biome tag `tel_lothlorien` only, light 7-15 (no time filter) |
| Group | Herd 2-4, weight 10, `density_limit.surface` 8, `distance_filter` 12-44; 10 % of natural spawns are fawns (born ones always) |
| Pool | `population_control: animal`: a fixed engine pool shared with cows and sheep, so Lothlorien animals compete with vanilla ones for that cap |
| Despawn | `{"despawn_from_distance": {}}` **with no filters**: `filters` replace the engine's standard rules, including the instant despawn at the simulation edge, so a far-away mob was never removed. Standard rules: beyond 128 blocks removed at once; 32-128 a 1-in-800 roll after 30 s inactive; name tags keep it. Knowledge: `.claude/skills/bedrock-mobs/references/spawning.md` |
| Movement | Walks, `jump.static`, avoids water and damage blocks, no `can_climb`; floats and breathes air; lava 4 per tick, fire and fall damage engine defaults; pushable; leashable (an adult can be a leash anchor) |
| Behaviour | Priorities: float 0, panic 1 (x1.8, also fawns), breed 2, **avoid 3, tempt 4** (breeding must outrank both), follow parent 5 (baby), stroll 6 (x0.7), look at player 7, look around 9 |
| Idle | Strolls, looks around, ears and tail flick. **No grazing**: `eat_block` would turn grass to dirt and bare the golden forest floor |
| Harmony | A kill costs 3 Harmony (a white deer 6), counted when the player or the deer is in the forest |

## Wariness
- **Model:** the Harmony band is mirrored into player tags (`BAND_TAGS` in `scripts/harmony.js`; Guest = no tag). One
  `behavior.avoid_mob_type` (priority 3) in group `tel_lothlorien:state_wild` carries ten player entries and a wolf entry and judges
  each player by their own tag, instantly. A Friend can stand 4 blocks from a deer while a Hated player next to them is fled from
  at 30. The table is in `tools/wildlife_wariness.py` (`--matrix` prints it, `--write <species>` regenerates the blocks, `--check`
  and the suite `wildlife-wariness` compare files with the table). Engine rules for such goals:
  `.claude/skills/bedrock-mobs/references/skittish-prey.md`.

| Band | Flee distance (walking / sneaking) | Speed (walk / sprint) | Holding corn |
|---|---|---|---|
| Friend (+10) | 3 / 2 | 1.1 / 1.3 | not fled |
| Guest (0 to +9) | 10 / 5 | 1.3 / 1.6 | not fled |
| Uneasy (-1 to -14) | 13 / 6 | 1.4 / 1.7 | fled (come-and-flee, owner accepted) |
| Shunned (-15 to -29) | 20 / 10 | 1.5 / 1.9 | fled |
| Hated (-30 to -60) | 30 / 15 | 1.6 / 2.1 | fled |
| Alarmed (any player, 20 s) | 36 / 18 | 1.6 / 2.1 | fled |

- **Verified in game:** every band at its distance, sneaking about half, all five wary species; wolves fled, monsters not. A
  Creative player is not fled from.
- **Mobs:** wolves are fled from at the goal radius (30, alarmed 36); monsters are not.
- **Engine trap:** the goal's own `max_dist` / `max_flee` (largest entry: 30/34 wild, 36/40 alarmed) apply to every entry and the
  entries' own values are ignored (MCPE-182041); without them the engine searched only 3 blocks. So each player entry also
  requires `distance_to_nearest_player` (subject `self`) <= its band's walking (or sneaking) distance. With several players a group
  is judged by its nearest member, so it may flee early from a worse-band player while a better one stands nearer. The wolf entry has
  no distance gate.
- **Alarm:** hurting or killing a wary animal fires `tel_lothlorien:alarm` on every wary animal within 20 blocks (one `getEntities`
  query around the victim in `deer.js`; it crosses species: swan, squirrel, white deer, unicorn). Group `state_alarmed` flees
  every player at 36/18 with no luring and a 20 s `minecraft:timer`; its `alarm_over` returns to `state_wild`, or `state_tame` for a
  tame deer. The positive `has_tag` test in avoid entries was seen working indirectly (a tame deer fled an Uneasy player, not a
  Guest or Friend).
- Deer saved before the flight existed carry no flight group until alarmed (owner: no migration). The other wary species share
  this table, groups and alarm (`WARY_TYPES` in `deer_rules.js`).

## Care, luring, taming
- **Food:** Western Corn grain only (tempt, `breed_items`, fawn `feed_items`). Not the seeds; the acorn belongs to the white deer
  (before: Mallorn acorn or apple).
- **Luring:** Guest and Friend holding grain are not fled from: the avoid filter has `has_equipment` hand `!=` per item (one flat
  test per item), `can_get_scared` is false (lured deer came close, then fled even from a standing player), tempt has an explicit
  `within_radius` 10. Priority alone does not keep a lured deer: tempt stops on arrival and avoid takes over. A wolf or an unwelcome
  player beats the lure, and the alarm wins.
- **Tame:** feeding corn (breeding or a fawn) fires `become_tame` (property `tel_lothlorien:tame`; swaps `state_wild` for `state_tame`
  itself): it still lures and flees wolves and Uneasy, Shunned or Hated players, never Guest or Friend. A player hurting it clears
  tame (`untame`); panic and the alarm always make it flee. Tame and untame are entity events, not `setProperty`.
- **Kept (no despawn):** tame **or** leashed adds group `tel_lothlorien:kept` (`minecraft:persistent`). `untame` removes it only when not
  leashed, `unleashed` only when not tame. Untested: that removing `persistent` lets the deer despawn again.
- **Breeding:** grain only, `require_tame` false, any doe/buck pair, the fawn follows its parent and grows in 20 minutes (grain
  speeds it); a spawn egg on an adult makes a fawn. No riding or healing from breeding food.

## Drops and food
| Item | Decision |
|---|---|
| Doe | leather 0-2, raw venison 1-3 (cooked if killed burning), Looting +0-1 |
| Buck | the same plus **deer antler** 30 % (+5 % per Looting level), player kills only. Fawns drop nothing |
| Venison | Raw: nutrition 3, saturation modifier 0.3; cooked: 8 / 0.8 (steak level). Tagged `minecraft:is_meat` (not inside `minecraft:food`: item format 1.26.50 rejects it there and the items stop loading); the tag alone does not prove wolf feeding (see [../parity/BLOCKS_ITEMS.md](../parity/BLOCKS_ITEMS.md)). One furnace recipe carries furnace, smoker and campfire |
| XP | 1-3 on a player kill, 1-7 on breeding |
| Antler uses | Placeable floor and wall trophy, a rare natural drop, one in flet chests (`mallorn_flet.json` pool 2, weight 2); the chandelier recipe uses 1 antler + 4 `tel_lothlorien:elven_lantern` items |

## Look and sound
- **Model:** generated box model, fallow-deer look (tawny coat, pale spots, white rump, dark spine) [in game]. Three geometries in
  one file: doe, buck (antler bones `antler_l/r`), fawn; the render controller picks one (`is_baby`, then `tel_lothlorien:sex`). No bone is
  named `head` (`head_joint`) or `neck` (`neck_joint`): the engine derives an armour locator from those names, and the fawn's
  clashed with the adult's (`bedrock-mobs` `client.md`). All box sizes are whole numbers (a fractional size put box-UV faces between
  texels and showed holes; `tools/make_deer.py` fails on fractional sizes or unpainted texels); bone z rotation has the same negated
  handedness as x. Art rules: `.claude/skills/bedrock-art/references/style.md`; open art items: `../GRAPHICS_TASKS.md`.
- **Animations:** procedural Molang: `walk` (diagonal legs by `query.modified_distance_moved`), `run` (gallop pairs, body bob, raised
  tail, weighted `clamp((ground_speed - 3.5) / 2.5, 0, 1)`; **the 3.5 m/s threshold is a guess**), `idle` (ear and tail flicks), an
  own `look_at_target` for `head_joint`. One slim cube per leg.
- **Sounds:** local MOSS ambient calls (interval 35 + 45 = 35-80 s), horse hurt, death and step, fawn breathing; `eat` =
  `mob.horse.eat`. Listening accepted; native playback check pending. See [../AUDIO.md](../AUDIO.md).
- Preview before the game: `.claude/skills/bedrock-mobs/scripts/preview_entity.py` (software render, approximate rotations).

## Health of the world
- Despawn and density rules are shared with every Lothlorien animal. Watch numbers next to cows and sheep, since the `animal` pool is
  shared. Protocol: `.claude/skills/bedrock-mobs/references/testing.md`.
- Manual test: `/summon tel_lothlorien:deer`, approach (flight 10 blocks, 5 sneaking), corn lure, `/scriptevent tel_lothlorien:harmony -40`
  (Hated, flight 30), hurt one (the herd bolts for 20 s), breed with grain.

## Antler block
- `tel_lothlorien:deer_antler` is a block; the same-named item (bucks drop it) is its `block_placer`. Traits `placement_position`
  (`minecraft:block_face`) and `placement_direction`. **Top face = a shed antler on the floor; side face = mounted antlers on a
  plaque against the wall; ceiling too.** One model (a big mounted pair filling the 16x16 face), rotated by coordinates in
  `tools/make_antler_block.py`. Selection boxes: floor and ceiling 16x4.5x16, wall 16x16x4.5.
- There is **no `placement_filter`** (it can only name blocks or tags). The survival check is `tel_lothlorien:motion_support`
  (`scripts/support_motion.js`, native `minecraft:neighbor_change`, offsets in `antler_rules.js`): `beforeOnPlayerPlace` refuses
  unreadable or air/liquid support and the neighbour event destroys an antler whose support is gone or left by a piston. No polling.
  Not covered: water flow.
- **Natural drop:** `deer_antler_drop_feature_rules` (after the surface pass, tag `tel_lothlorien`, `scatter_chance` 1/16 per chunk, raised
  from 1/64 because none was found), one placement attempt within about 3 blocks, one list feature with four facings (equal weights),
  all `up` (mixed facings [in game]). **Owner: solo antlers, no batches** (three attempts looked like a clump). The feature has its own
  `may_attach_to.bottom` rule (grass, dirt, coarse dirt, podzol, dirt with roots, moss, mud, stone; `may_replace: [air]`), so an
  antler never floats on litter; this excludes about a third of the floor. A save scan at 1/64 found about 1 per 50 chunks; the rate
  at 1/16 is unchecked.
