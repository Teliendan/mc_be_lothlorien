# Swan (`tel_lothlorien:swan`)

Final design, accepted by the owner. Care policy, breeding and spawn thinning: [../parity/CREATURES.md](../parity/CREATURES.md).
Sounds: [../AUDIO.md](../AUDIO.md).

**Source:** BP `entities/swan.json`, `spawn_rules/swan.json`, `loot_tables/tel/lothlorien/entities/swan.json`, `scripts/swan.js` + `swan_rules.js`
(the alarm lives in `scripts/deer.js`; flight is the native `state_wild` group of the entity). RP `entity/swan.entity.json`, model,
animations and controller, texture, sounds. **Art:** `tools/make_swan_squirrel.py`, `make_swan_shedding.py` (Blockbench),
`make_swan_meat.py`. Regression tests: `tests/swan_squirrel_interactions.mjs`.

| Area | Decision |
|---|---|
| Identity | Plain white swan, orange beak, dark knob and lore, black legs; no gold or silver on animals. Families `tel_lothlorien_swan`, `mob`; spawn category `water_creature` |
| Body | Collision 0.8 x 1.2, 10 HP, speed 0.18, no attack, taming or riding. Leashable, nameable. Native fall immunity, explicit air + water breathing, no flight |
| Care | Wheat or Western Corn grain lure calm and Friend swans and breed adults. No food healing (swans breed). Cygnets: scale 0.45, follow parents, grow in 20 min (grain speeds it); born babies are persistent |
| Despawn | Standard `despawn_from_distance`; names, leads and born persistence use the common lifecycle |
| Harmony | A player kill costs 3 animal Harmony ([../design/harmony.md](../design/harmony.md)) |
| Sounds | Moss ambient contact calls (interval 25 + 35 = 25-60 s, pitch 0.95-1.05); chicken hurt, death and step; shedding spawn sound is empty; `eat` is `""` (silent, like the chicken). Cygnets use the adult sounds (owner: no baby variant) |

## Spawning
- **Rule:** Lothlorien or river water (`any_of` biome tags), water-animal pool, weight 10, herd 1-2, `density_limit.surface` 3,
  distance 12-40. The herd event `tel_lothlorien:spawn_natural` sets `tel_lothlorien:natural`; **10 % of natural spawns are cygnets.**
- **Near-Lothlorien check** (once per spawn, `judgeNaturalSpawn` in `swan.js`): a natural swan stays only where Lothlorien is
  positively read within 48 blocks (radii 16, 32, 48; 25 samples). Missing-only samples remove it (owner). Eggs, summons and born
  animals without the natural flag stay.
- **Surface fix** (spawn is the vanilla fish pattern, any depth; `surfaceAction` in `swan_rules.js`): follow the water column up
  from the swan (water or flowing water, at most 16 blocks). Two air blocks above the top water block: teleport to that block's y
  (x, z, rotation kept). Anything overhead (bank, leaves): remove. Already at the surface, or on land: unchanged.
- **Open water size:** swans spawned in village basins up in the trees. The same check counts the open surface water (water with
  air above, 4-connected, on the swan's surface layer) and removes the swan below `MIN_OPEN_WATER` 16 (`openWaterArea`, about 64
  reads at most, once per spawn). Village water is 6 cells or less; a player's pond under 4x4 gets no natural swans (eggs, summons
  and breeding are unaffected). Rejected: a floor-material rule (depended on the pool's material), an elevation rule (hits domes
  under lakes and caves under thin beds; lakes lie at many heights). Weight unchanged.
- **Untested in game:** the surface fix assumes `floor(location.y)` of a swimming swan is the top water block or the air just above
  it, and that teleporting to the top water block leaves it floating. Check with `/summon tel_lothlorien:swan ~ ~ ~ ~ ~ tel_lothlorien:spawn_natural`
  in deep water, under a bank, at the surface and on land near Lothlorien.

## Movement and floating
- Chicken-style walk navigation with water pathing; stroll priority 6, panic 1. No fish-style swimming.
- **Floating** [in game, accepted after tester reports of neck- and head-deep dips]: `minecraft:buoyant` base 0.6,
  `apply_gravity` false, `movement_type` `none`, auto-step from liquid, water only; float goal priority 0 with
  `chance_per_tick_to_float` 0; swim animation body offset 0 px. It never goes under while swimming.
- **Rejected** (tested side by side): horse `bobbing` (the bounce grew until fully under), base 1.0 (sat on the surface, could not
  steer, splashed constantly), 0.9 and 0.75 (worse than 0.6), 0.5 and 0.4 (bounced out of the water, legs showing), +1/-1 px
  offsets, turtle navigation (dived), `buoyant` with the obsolete `simulate_waves` field (sank), the chicken float goal (dipped
  neck deep).
- **Known limit:** splash particles while swimming (engine-drawn, no per-entity switch).

## Wariness
Native per-player flight with the deer's table (`tools/wildlife_wariness.py`): flee distance / while sneaking: Guest 10 / 5,
Uneasy 13 / 6, Shunned 20 / 10, Hated 30 / 15, Friend 3 / 2; alarmed 36 / 18 for 20 s. Guest and Friend holding wheat or corn are
not fled from (one flat `has_equipment !=` per item); worse bands are. Wolves scare swans, monsters do not. Hurting or killing a
deer, swan or squirrel alarms creatures within 20 blocks. Animals saved before the flight existed carry no flight group until the
first alarm (owner: no migration). Rules: `.claude/skills/bedrock-mobs/references/skittish-prey.md`.

## Feathers, drops, food
- **Passive feathers:** one ordinary feather per living adult every random 1-5 minutes, the native `minecraft:spawn_entity`; no script
  polling. 10-20 minutes was too rare to discover (chicken eggs: 5-10 minutes). Cygnets shed nothing and have no death loot.
- **Shake animation:** the native item-spawn event toggles the client-synced `tel_lothlorien:shed_phase`; the RP controller plays one
  1.35 s shake (body roll, neck counter-sway, tail ruffle, slight wing lift) on either edge, then returns to idle. The feather
  appears as the shake starts. Walk and swim animations stay active. Controller initialization avoids replaying old drops.
- **Death drops:** exactly one swan meat (also with Looting), plus 1-2 feathers with their Looting bonus. XP 1-3 on a player kill.
- **Food:** raw nutrition 2 / saturation 0.3, cooked 6 / 0.6; no raw-food debuff. Furnace, smoker and campfire recipe; a burning adult
  death uses native `furnace_smelt`. Food and meat tags match venison.
- **Meat art:** angled poultry leg with a full meaty end, narrow neck, exposed ivory bone and knuckle; shared raw and cooked
  silhouette, pink raw and browned cooked, 16x16, top-left highlights. A boneless oval was rejected (it read as a ball).
- Idle animation: neck and tail sway, land waddle, leg paddle while swimming, look-at-target.
