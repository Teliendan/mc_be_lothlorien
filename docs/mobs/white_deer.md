# White deer (`tel_lothlorien:white_deer`)

A rare, shy loner and guide, always an antlered **white hart**, built from the deer ([deer.md](deer.md)). Guidance, the gift and
the nut work [in game]. Care policy and the gift-spot rules: [../parity/CREATURES.md](../parity/CREATURES.md).

**Files:** BP `entities/white_deer.json`, `spawn_rules/white_deer.json`, `loot_tables/tel/lothlorien/entities/white_deer.json`,
`entities/guide_beacon.json` (helper), `scripts/white_deer.js` + `white_deer_rules.js`; the alarm in `scripts/deer.js`. RP
`entity/white_deer.entity.json`, `render_controllers/white_deer.render_controllers.json`, `textures/tel/lothlorien/entity/deer/deer_white.png`,
`sounds.json`.

## Entity
| Area | Decision |
|---|---|
| Identity | `tel_lothlorien:white_deer`, "White Deer", egg `#e3e7ee` / `#a6adbb`; families `tel_lothlorien_white_deer`, `mob` (not `tel_lothlorien_deer`) |
| Body | As the deer: collision 0.9 x 1.4, 14 HP, movement 0.24, walks, floats, avoids water and damage blocks, lava damage |
| Sex | None: **always an antlered hart** (geometry `geometry.tel_lothlorien.deer_buck` only; no `tel_lothlorien:sex`, no doe groups) |
| Model, texture | Deer buck geometry and the deer's procedural animations; texture `deer_white.png` (placeholder palette swap) |
| Group life | **Loner:** no herd, following, breeding, babies or fawn texture; a spawn egg on it does nothing |
| Taming, riding | Not tamable, no riding; no balloon (`minecraft:balloonable` is Education only) |
| Lead | **Leashable** (`on_leash`/`on_unleash` events for persistence; not a lead anchor itself). **A lead always wins:** a leashed white deer refuses the acorn ("will not lead while it is held on a lead", acorn kept); leashing it during a guidance ends the guidance at once |
| Wariness | The deer's native per-player flight table (Guest 10 ... Hated 30, alarmed 36 for 20 s; see deer.md), groups `state_wild` and `state_tame`. **Only the Mallorn acorn lures it**, in calm and Friend states; holding it stops the flight from that player, `can_get_scared` false |
| Tame | A deer that accepts the acorn is tamed like the deer (`tel_lothlorien:tame` -> `state_tame` after guiding); hurting clears it. Tame or leashed = persistent (`tel_lothlorien:kept`, same events as the deer) |
| Panic, alarm | Panics when hurt; a player hurting it, or a deer within 20 blocks, alarms it and ends any guidance |
| Despawn | Standard `despawn_from_distance`; a name tag keeps it |
| Drops | Own table: leather 0-2 and venison 1-3 (as a buck, Looting +0-1) and **one deer antler on any death**, with no player-kill or chance condition (it cannot breed, so nothing is farmable; a hart killed by a wolf still leaves its antlers). XP 1-3 on a player kill |
| Harmony | A player kill costs **6** (twice a deer's 3; `DEED_COSTS`), counted when the player or the hart is in the forest |
| Sounds | The adult deer's MOSS calls (interval 45 + 55 = 45-100 s), horse hurt, death and step. `eat` = `random.eat` records the acorn munch the script plays (`animal_food.js` `munch`; the engine never feeds it, so nothing plays twice). Native playback check pending ([../AUDIO.md](../AUDIO.md)) |

## Spawning
- Biome tag `tel_lothlorien`, surface grass or dirt, light 7-15, **weight 3 (deer 10), herd 1,** `density_limit.surface` 1, distance
  24-44, pool `animal`. The herd event `tel_lothlorien:spawn_natural` sets property `tel_lothlorien:natural`.
- **Thinned by depth** (owner: fewer near edges): `white_deer.js` on `entitySpawn` (cause not `Loaded`) reads the property one tick
  later, estimates depth at the spot (`scripts/depth.js`) and keeps the deer with `SPAWN_KEEP_BY_DEPTH` outside 0 / edge 0.15 /
  inner 0.5 / heart 1, else `entity.remove()` (no loot, Harmony or alarm; fails open if the event never arrives). `SPAWN_WEIGHT` in
  `white_deer_rules.js` is pinned to the spawn rule by a test. `/summon` and the egg are never filtered;
  `/summon ... tel_lothlorien:spawn_natural` goes through the filter.

## The offer
Right-click an adult white deer with a Mallorn acorn as a **Friend** (owner; luring stays open to calm players). The entity has a
`minecraft:interact` entry for the held acorn ("Offer Acorn"); whether `playerInteractWithEntity` fires without it is unverified.
The acorn is consumed only when guidance starts.
- **Refused, acorn kept:** below Harmony 0 ("shies from your restless spirit"); not yet Friend ("does not trust you yet"); on a lead;
  alarmed (`deer.startled`); already guiding (`deer.leading`); no spot found ("nowhere to lead you", `deer.no_spot`).
- **Outside the forest** the acorn is ordinary food: it heals 2 HP, keeps the deer and spends no gift; the deer answers
  `deer.outside`.
- **Once per deer:** after the gift the acorn is refused and kept (`deer.gifted`); a hurt deer that already gave its gift still eats it and says
  `deer.fed`. A hurt deer that has not given it leads on the first acorn, which heals it as the guidance starts.

## Finding the spot and the gift
Leading to hidden flet markers was dropped: script cannot find placed jigsaw instances, has no world seed, and `getBiome`/`getBlock`
throw in unloaded chunks. The deer picks the destination itself:
- **`findGiftSpot`** (`white_deer.js`) samples the surface biome on an 8-block grid within 96 blocks (`BORDER_STEP`, `BORDER_SCAN`;
  loaded chunks only), then tries 16 headings on rings 56..36 blocks (`GIFT_RINGS` in `great_mallorn_rules.js`, inside the default
  4-chunk simulation distance whatever the player's setting) for a Lothlorien biome and standable ground. `pickGiftSpot` takes the
  spot farthest from any known border, so towards the heart; ties within 8 blocks go to the longer walk.
- **Standable ground** (`groundFeet`): a downward block raycast from above the column (air and passable plants let it through,
  leaves and logs are looked through), headroom by an upward ray and `isLiquid`/`isWaterlogged`. **Ground must be natural**
  (`isNatural`): planks, carpets, slabs, lanterns and chests are never a spot. A ray from the crown used to land on a lookout giant's
  plank flet or a village deck, and the nut was laid overhead.
- **Do not read `Block.isSolid`:** it is beta-only and absent from `@minecraft/server`; every column then has no ground and every
  offer says "nowhere to lead you". The search's own probe is also reused for the kept-spot re-check (`giftSpace`): a separate short
  ray missed thin ground such as a leaf carpet, so the deer walked to the spot and then refused it. Arrival checks nothing.
- **Dynamic properties on the deer:** `tel_lothlorien:gift_spot` (kept until the gift is laid, so another acorn resumes a broken
  guidance) and `tel_lothlorien:gifted`.
- **Arrival** (`ARRIVE_DIST` 3, horizontal): `giveGift` spawns the Great Mallorn nut **at the deer's own feet** (`deer.location`,
  y + 0.3, as the squirrel does), with lore set by script and totem particles; the message `deer.gift` always plays. The spot's own
  height may differ, so the nut is not laid there.
- Debug lines: `/scriptevent tel_lothlorien:debug`; one per phase change or exit (offer, search summary with counts of built, water and
  headroom columns, lead, hop, arrive, end), never per tick.

## Walking: pathfinding towards a moving helper
Teleport-walking was rejected (jerky). `tel_lothlorien:guide_beacon` has no gravity, collision or pushability (`minecraft:pushable` made
the entity fail to load), is invulnerable and fire immune, carries `minecraft:transient` and a 330 s `minecraft:timer` ->
`instant_despawn`, and is a zero-size cube with a transparent texture. One beacon per session is spawned at the first waypoint.
`state_guiding` adds `behavior.follow_target_leader` (priority 2, `leader_filters` family `tel_lothlorien_guide_beacon`,
`follow_distance` 1, `within_radius` 24, `search_cooldown` 5) and a wolf avoid goal (priority 4); panic 1 stays above.
`tests/white_deer.mjs` asserts the group holds `follow_target_leader`. Alternatives (`follow_mob`, `target`) were removed.
Pathfinding comparison and fallbacks: `.claude/skills/bedrock-mobs/references/pathfinding.md` (dolphin treasure goals cannot target
a custom spot; script has no navigation target API).

**Every `GUIDE_TICKS` 5 ticks the script:**
- picks the next waypoint when the deer is within `REACHED` 3 blocks (`pickWaypoint`: `HOP` 14 blocks ahead, down to `MIN_HOP` 8 in
  steps of 2, headings 0, ±30, ±60, ±90);
- tries another heading after `HOP_STUCK_TICKS` 100 (5 s) without getting closer to the waypoint;
- moves the beacon to the deer's feet when the player lags more than `WAIT_DIST` 12 blocks;
- ends with a final hop to the spot, or a standable column within `FINAL_RING` 5.
`stand()` uses a ray from 6 above to 6 below (leaves looked through, liquid and logs reject, 1.9 headroom). The deer is never teleported.

**The session ends** (beacon removed, `guide_end` restores the wild or tame state via `alarm_over`) when the deer arrives; the
player is beyond `ABORT_DIST` 48; the player loses Harmony; 30 s (`STUCK_TICKS` 600) pass without getting closer (counted as
arrived within `STUCK_ARRIVE_DIST` 14); `MAX_TICKS` 6000 (5 min); or the deer is hurt. Stuck at the last hop for 5 s counts as
arrived, and the nut is laid at the deer. Every unexpected exit (tick error, failed lead, alarm, lost deer, no result) releases
the deer and says `deer.abort` or `deer.no_spot`. Sessions are not saved: no beacon survives leaving and re-entering [in game], and
a deer still in `state_guiding` after a reload is released by `deer.js` when it loads (`settleOnLoad`, also from the startup scan).
Two deer guiding close together may follow each other's beacon (accepted). No sounds on the way or at arrival.

## The Great Mallorn nut
Files: `items/great_mallorn_nut.json`, `blocks/great_mallorn_nut.json` (the sprout; same ID as the item), `scripts/great_mallorn.js`
+ `great_mallorn_rules.js`, art `tools/make_mallorn_seeds.py`.
- **Item:** unique (no recipe, no loot), glint, rare, stack 1, lore about the space it needs.
- **Sprout:** planted on sapling soil; it copies the sapling's states, soil filter and geometry. Random tick stage 0 -> 1 -> grow
  (`GROW_CHANCE` 1/7, light >= `MIN_LIGHT` 9). Blast-proof, not flammable, breaks back into the nut; bone meal is refused ("will not
  be hurried"). Planting says the tree needs about 40 wide and 50 high with roots 5 deep (the checked box is `SIZE` 40 x `SIZE_Y` 54).
- **It grows only plain Great Mallorns** (owner): `roundplain` 2, 3, 6 or 8 (`PLAIN_TREES`): tree only, no platform, banners, chest or
  elves, anywhere.
- **Growing** reads the structure's filled cells once per session (job steps) and checks each against the world with `isNatural`
  (terrain, plants, leaves, unstripped logs, water; anything else is built). If something built stands in the way it waits and tells
  players within `BLOCKED_TELL_RADIUS` 32, at most every 6000 ticks. Otherwise `structureManager.place` puts the structure with the
  sprout in trunk cell `TRUNK_AT`+1 at ground level, and the jigsaw anchor is replaced by `mallorn_wood`. Unloaded space means retry;
  rotation is always north. Growth time and the obstruction message are unchecked in game.
- The old marker block and its search were removed (worlds generated before keep one buried unknown block per flet giant).
