# Creatures: vanilla parity (final design, decisions, limits)

Species sheets: [../mobs/](../mobs/). Rules: workspace `AGENTS.md` "Vanilla parity".
Blocks and items: [BLOCKS_ITEMS.md](BLOCKS_ITEMS.md).

## Animal care policy (every animal)
Every animal needs an explicit decision for transport, food, healing, persistence and breeding. Defaults:
- **Lead** plus the matching food lure. **Healing:** only animals that do not breed heal from accepted food, 2 HP (one heart),
  capped at maximum health. Breeders use food for breeding and baby growth instead.
- **Accepted-heal rule:** once feeding is accepted, later status, held item, movement or dimension never revoke it. Handlers make
  one food/eligibility decision and add no extra food consumer to native breeders.
- **Persistence** only keeps an animal from despawning; it does not stop wandering or damage. Grain means harvested wheat or
  Western Corn grain, never seeds.
- **Outside food** is decided at the animal's location with the depth sampler (rivers through Lothlorien count as inside). An
  unreadable or unloaded sample never counts as outside. Ordinary food gives no gift deed, spends no lifetime gift and starts no
  squirrel cooldown.
- Explicit exceptions: white-deer guidance, unicorn bonding and riding, bottle-only fireflies.

| Animal | Transport and food | Breeding / persistence |
|---|---|---|
| Deer | Lead; Western Corn grain | Breeds; native feeding persistence |
| White deer | Lead; acorn lure. Outside Lothlorien an acorn is ordinary food | No breeding; outside feeding keeps it and does not spend its gift |
| Unicorn | Elanor bonding and riding; accepted offers heal, the bonded owner heals with Elanor | No lead, no breeding; the bond keeps it |
| Squirrel | Lead (interrupts an errand); acorn lure. Outside, acorns are ordinary food | No breeding; only a domesticated squirrel stays (below) |
| Swan | Lead; wheat or Western Corn grain | Breeds anywhere; cygnets grow in 20 min, food speeds it |
| Songbird | Lead (native anchor); wheat or grain | No breeding; feeding keeps it |
| Butterfly | Lead (native anchor); vanilla and Lothlorien flowers | No breeding; feeding keeps it |
| Firefly | Empty bottle catches it, full bottle on a block face releases one | Released firefly is persistent; wild ones despawn normally |

## Shared decisions
- **Wary types** (deer, white deer, swan, squirrel, unicorn): native per-player flight. One `avoid_mob_type` in `state_wild`
  reads the player's band tag (`lothlorien_friend|uneasy|shunned|hated`; no tag = Guest), so each player is judged by their own
  Harmony, instantly, with no script polling. Generator and rules: `tools/wildlife_wariness.py`,
  `.claude/skills/bedrock-mobs/references/skittish-prey.md`.
  - The goal's `max_dist`/`max_flee` (largest entry) apply to every entry; the per-band distance is a
    `distance_to_nearest_player` gate per entry [in game]. Wolves flee at the goal radius; monsters are not fled.
  - Creative players count: the engine never flees them, so a Creative player of any band can lure (owner).
  - Old-world animals carry no flight group until alarmed (owner: no migration).
- **Interaction handlers** (white deer, squirrel, unicorn): one gate (entity type + held item from `beforeItemStack`), then game
  rules. No `repeatedUse` debounce: `minecraft:interact` entries carry `"cooldown": 1`. No re-check of player/target validity,
  dimension, reach or hand inside the same callback.
- **Depth** (`scripts/depth.js`): skip unreadable outer samples and prefer an optimistic heart over rare animals, only in
  explored terrain. Level 0 (outside, river-only or an unreadable centre) counts as outside.
- Gift particles and optional deeds never block a delivery. Fed habituation ("tame" internally) is persistence, not ownership.

## Deer and white deer
- **Deer:** corn-grain lure, breeding and growth; leather and venison only from adults; breeding food does not heal; no
  terrain-eating grazing. Nearby guide beacons may cross-follow (owner: accepted).
- **White deer:** solitary adult, no breeding or riding. A Friend inside the forest offers a Mallorn acorn: once in its life it
  walks to a clear spot 36-56 blocks away (inside Lothlorien) and lays a Great Mallorn nut. Script never moves the deer; the
  navigator follows an invisible `guide_beacon` that the script moves in hops.
  - Outside Lothlorien an acorn only feeds and heals; the deer says it leads no one (`deer.outside`). Leashed or alarmed deer
    do not lead (they answer, the acorn stays).
  - A hurt deer leads on the first acorn, which heals it (owner); only a hurt deer that already gave its gift eats and heals
    alone (`deer.fed`).
  - The chosen `GIFT_SPOT` (dynamic property) survives a broken guidance. A kept spot that is no longer clear or inside
    Lothlorien is cleared and searched anew on the next acorn; on arrival a bad spot also clears (message "no spot"), so the
    lifetime gift is never lost silently.
  - The spot search is a job; when it returns only "deer alive, same dimension, acorn still in the slot" are re-checked.
  - Beacon strays: `minecraft:transient` plus a 330 s native timer [in game]. No script sweep.
- Natural white deer are thinned by depth (`SPAWN_KEEP_BY_DEPTH` 0 / 0.15 / 0.5 / 1); eggs and summons are not.

## Swans and squirrels
- **Swans:** a natural spawn needs a readable Lothlorien sample within 48 blocks (missing-only samples remove a natural swan;
  eggs, summons and born cygnets are exempt). Adult feather shedding, wheat/corn breeding, fall `damage_sensor` like a chicken.
  Breeders do not heal. 10 % of natural spawns are cygnets, using the same near-Lothlorien river test.
- **Squirrels:** an acorn from a Friend inside Lothlorien starts an errand: 10-14 blocks away, dig 3-5 s, return, drop a gift
  rolled from `loot_tables/gifts/squirrel.json` (weights Chrysalis 50, Nectar Bloom 25, corn seeds 15, athelas 10; every rolled
  stack is spawned). Cooldown 12000 ticks in the `gift_ready_at` dynamic property.
  - Not a Friend: refusal messages. Outside Lothlorien and when leashed, a squirrel is fed and becomes domesticated (persistent;
    `squirrel.outside` says it runs no errands there). Inside, feeding does not domesticate.
  - A hurt Friend's acorn starts the errand and heals; a hurt squirrel on cooldown eats, heals and says `squirrel.fed`. Busy,
    alarmed and every errand ending answer (`squirrel.busy`, `.startled`, `.stop_leashed`, `.abort`).
  - A session re-checks every 10 ticks: both alive, player Friend, still guiding, same dimension, not alarmed or leashed. **Leaving
    the forest mid-errand does not end it.**
  - The gift drops at the squirrel's position (no drop-space test). Hand-over needs the player within 2.5 blocks horizontally and
    2 vertically, otherwise the squirrel keeps returning. An errand that cannot finish ends at the 2-minute cap with `squirrel.abort`.

## Unicorn
- **Taming:** three Elanor offers from a Friend, 10 s apart, each healing 2 HP; the third bonds it to that player (owner id in a
  dynamic property) and makes it rideable without a saddle. Only the owner may ride, mount, feed or name a bonded unicorn (the
  before event cancels others). No equipment, inventory, leads or breeding.
- **Bonded healing** is the native `minecraft:healable` (Elanor, 2 HP, `force_use: false`) in the bonded group; no script queue.
  Elanor at full health mounts normally. A wild alarmed unicorn has no interact entry, so there is no alarmed message.
- **Friend-only lure:** vanilla `tempt` on Elanor in the group `lure` (present from spawn, priority 4 below the flight at 3). The
  no-flight exemption is `has_tag lothlorien_friend` plus `has_equipment != Elanor` on the Friend entries only. A Guest holding
  Elanor is fled from at 13/6.
- Swimming copies the horse float/buoyant data; no water breathing; lava damage kept.
- The owner is told when a bonded unicorn dies (`unicorn.died`, `entityDie` filtered to the unicorn), like a tamed wolf.
- Fall damage uses a native `damage_sensor` (multiplier 0.5, modifier -3). **Limit:** passive regeneration is hard-coded for
  `minecraft:horse` and cannot apply to a custom entity; closed.

## Songbird, butterfly, firefly
- Songbirds fly independently (`follow_mob` removed, no flock substitute; owner). `leashable_to` on songbird and butterfly;
  `emit_flap` on butterfly and firefly.
- A butterfly hatched from a Chrysalis is persistent with `minecraft:home` radius 12 and `random_hover`; a lead release moves its
  home, a flower lure does not (it returns when the lure ends). Wild butterflies are unchanged.
- Omitted on purpose: parrot pet/shoulder/cookie rules, bee hive/pollination/poison, a butterfly bottle.
- **Firefly bottle:** the script owns catch and release (before event, next tick). A bottled firefly keeps its name and injured
  health in localized RawMessage lore, because stackable items cannot hold dynamic properties; a healthy unnamed catch stays plain.
  Name parts split at 24 UTF-16 units to fit the 50-character lore line. Release spawns the `released` variant, restores name and
  health, then swaps the bottle for glass. Bottles stack only when name and health lore match. The script does not validate lore it
  wrote itself and does not roll back spawn/write steps (they cannot fail on live objects). Anvil titles do not rename the animal.
- **Known limit: no dispenser capture/release** (no dispenser hook for custom items).

## Sounds decided (owner)
- `eat` as in vanilla: deer and unicorn `mob.horse.eat`, songbird `mob.parrot.eat`, swan and butterfly `""` (silent, like chicken
  and bee). White deer and squirrel use `random.eat`, which records the acorn munch their scripts play (the engine never feeds
  them, so it does not play twice).
- Hurt and death (owner, [in game]): butterfly and firefly keep the engine's thuds, elves and wardens the player sounds (verifier
  exception `entity.hurt_death_sound_missing`).
- Hearts only at the unicorn's bond and the squirrel's gift, never for feeding (owner).
- Cygnets use the adult swan's sounds.
- Elves and wardens sit in boats and minecarts (vanilla humanoid riding pose; garments fold).

## Elves and wardens
- **Elves:** five fixed professions (gardener, healer, woodwright, lamplighter, loremaster), nonrenewable village residents,
  native shops with custom prices and Renown, lead and rehome (any unleash sets the new home). Families are `lothlorien_elf`,
  `wandering_trader`, `mob`; the simple custom NPC roles keep no villager POI/job/restock/breeding/raid systems.
- Native shears cutting wins over dialogs and shops (`scripts/elf_native_use.js`; prompt filters exclude the cut case).
- **Owner awareness:** the `wandering_trader` family makes zombies and illagers hunt elves, and elves are not replaced after
  death. If elves die in playtests, look here first.
- **Wardens:** natural ones (Lothlorien ground or deck, depth-thinned) and persistent village and watch-camp guards (bow, arrows,
  gear loot). They accept leads: the first leash makes even a natural guard permanent, release sets home (radius 20), and they act
  as lead anchors. `scripts/warden_replace.js` replaces structure wardens that loaded with default attributes (it checks the
  entity type before scheduling its one-tick timeout). Sheet: [../mobs/elven_warden.md](../mobs/elven_warden.md).
- Elves and villages also store their post (`lothlorien:home`, `lothlorien:moved`, world `lothlorien:village_homes`); nothing
  reads it yet.
- A failed village post is only logged; every post is removed after population, and the planner never runs again for that village.

## Helpers (invisible actors)
`guide_beacon` (white deer and squirrel waypoint, 330 s native expiry), `elf_post` (one-shot population point), `loop_marker`
(village planner trigger), `rail_mender` (fence repair trigger), `phial_light` (a block, see [BLOCKS_ITEMS.md](BLOCKS_ITEMS.md)).
All 0.1 x 0.1, no gravity or collision, damage suppressed.
- Planner timeout cleanup (owner): unique area id per attempt, ownership record, a creation that settles after the 600-tick
  timeout is removed; serial planning and quota backoff stay.
- Declined (no reachable trigger): an elf-post retry service; `cannot_be_attacked`. Reopen only with an observed problem.
