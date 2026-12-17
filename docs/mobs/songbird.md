# Songbird (`tel_lothlorien:songbird`)

Independent woodland flyer (analogue: parrot flight and native care), spawn pool `animal`. Care policy and decisions:
[../parity/CREATURES.md](../parity/CREATURES.md). Sounds: [../AUDIO.md](../AUDIO.md).

**Files:** BP `entities/songbird.json`, `spawn_rules/songbird.json`, `loot_tables/tel/lothlorien/entities/songbird.json`. RP
`entity/songbird.entity.json`, `models/entity/songbird.geo.json`, `animations/songbird.animation.json`,
`render_controllers/songbird.render_controllers.json`, `textures/tel/lothlorien/entity/songbird/`, `sounds.json`, `.lang`.
**Art:** `tools/make_songbird.py` (art-only generated box model, three plumages; same method as the deer).

| Area | Decision |
|---|---|
| Identity | "Songbird"; egg grey-blue `#8e9bb0` / amber `#d29c3e`; families `tel_lothlorien_songbird`, `mob` (a distinct family, not a promise that every vanilla mob ignores it) |
| Body | collision 0.4 x 0.5, 4 HP, speed 0.4, no attack. No baby, breeding, taming or riding (owner: "do not over-engineer") |
| Plumage | property `tel_lothlorien:plumage` blue 40 % / yellow 30 % / pink 30 %, random on spawn, `client_sync`, picks the texture |
| Spawn | surface, on grass or dirt, biome tag `tel_lothlorien`, light 8-15 (a light gate, not a clock gate), herd 2-4, weight 40, `density_limit.surface` 10, distance 10-40, pool `animal` like the parrot, deer and cows (it was `ambient` before; vanilla uses that pool only for the bat, and no natural spawns were seen. That this was the cause is unverified). The leaf-block filter was dropped for the same reason |
| Despawn | standard `despawn_from_distance`; a name tag keeps it; feeding adds group `tel_lothlorien:kept` |
| Movement | flies (`navigation.fly`, `movement.fly`), no fall damage, floats on water, lava 4 per tick |
| Behaviour | float 1, panic 1 (x1.25), grain `tempt` 2 (wheat and Western Corn grain, vertical, radius 12), `random_fly` 3 (xz 16, y 2, **no tree landing**), look at player 5, look around 6 |
| Tree landing | **Off** (owner: the flight looked like diving). With `can_land_on_trees: true` the birds climbed high and dropped back while moving a block or two forward: in the Mallorn forest a trunk or canopy block is always within reach, and tree targets lie close sideways but far up or down. Now they fly level and land on the ground. Untested in game since |
| Flock and lead | Independent flight (owner): no `follow_mob`, no same-species flock goal. Native `leashable` plus `leashable_to` anchor. No parrot taming, sit, shoulder, teleport, mimic, dance or cookie poison |
| Care | Wheat and Western Corn grain heal 2 HP (`force_use` true); no breeding |
| Harmony | None: it does not flee players beyond panic and ignores the band (deer carry that); killing one by a player costs 3 Harmony (an animal) |
| Drops | feather 0-1 (looting +0-1), XP 1-2 on a player kill |
| Animations | Procedural Molang: `idle` (tail and head tilt), `hop` (on the ground), `fly` (wing flap, legs tucked, only off the ground), vanilla `look_at_target` on bone `head` |
| Sounds | Two random woodland-song ambient phrases (neutral category, event gain 0.45, pitch 0.96-1.04, interval `value` 14 + `range` 22 = 14-36 s) [in game: heard and liked]. Parrot hurt, death, step and fly sounds are kept; `eat` is `mob.parrot.eat` |
