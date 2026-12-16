# Ground squirrel (`lothlorien:squirrel`) - design sheet

Parity decisions and limits (offers, sessions, gifts, powder-snow walking, lead anchor): [parity/CREATURES.md](../parity/CREATURES.md).
Only domesticated squirrels stay: existing outside/leashed feeding adds kept
persistence, while inside wild healing and errands do not. No new pet ownership.
Earlier dated observations below retain their exact historical scope.

2026-10-11 care update (source/offline evidence; Bedrock 1.26.52; owner accepted as done; no new game test results supplied): Lead support added; a lead interrupts an errand. Outside Lothlorien, acorns are ordinary food, restore 2 HP and keep the squirrel persistent, without starting a gift or changing its cooldown. Inside, existing Friend/gift rules remain (R8, 2026-11-22: a hurt Friend's acorn now starts the errand and heals; healing alone stays only on cooldown).
See [Bringing wildlife home](BRINGING_HOME.md) for current policy and acceptance checks.

Archetype: small shy ground animal with a gift errand. Analogue: rabbit/chicken for the body, the white deer for the errand
(guide beacon, `follow_target_leader`). Built 2026-10-02, **tried in game by the owner the same day: works very well** (spawn, wariness, Friend errand and gifts); sounds are placeholders. Owner brief: brown (no gold or silver); give it a nut and, **as a Friend of Lothlorien
only**, it runs off and brings back a small gift; the gifts make ground petals renewable and bring Nectar Blooms, Chrysalises, athelas or corn seeds
(owner 2026-11-28: leaf litter is no longer a gift; a squirrel gift is the only source of a Chrysalis).
Files: BP `entities/squirrel.json`, `spawn_rules/squirrel.json`, `loot_tables/gifts/squirrel.json`, `scripts/squirrel.js` +
`squirrel_rules.js`, the alarm in `scripts/deer.js`, flight in `entities/squirrel.json` (`state_wild`). RP `entity/squirrel.entity.json`, `models/entity/squirrel.geo.json`,
`animations/squirrel.animation.json`, `render_controllers/squirrel.render_controllers.json`,
`textures/entity/squirrel/squirrel_{brown,russet,dark}.png`, `sounds.json`, `.lang`. Art: `tools/make_swan_squirrel.py`.

| Area | Decision |
| --- | --- |
| Identity | "Ground Squirrel", egg brown `#7c5232` / cream `#ecdcb4`; families `lothlorien_squirrel`, `mob`. Ground-species design with no added climbing behavior; this is a design choice, not a claim that all Bedrock animal climbing is technically impossible |
| Body | collision 0.4 x 0.5, 4 hp, speed 0.28, no attack. No baby, breeding, taming or riding. Nameable/leashable; also native leashable_to anchor and can_stand_on_powder_snow. A lead interrupts an errand. Powder-snow walking adds no freezing immunity |
| Coat | property `lothlorien:coat`: brown 55 % / russet 25 % / dark brown 20 % (random on spawn, client synced). Pale and dark flank stripes, cream belly, banded plume tail |
| Spawn | surface on grass or dirt, biome tag `lothlorien`, light 7-15, herd 1-2, weight 12, `density_limit.surface 6`, distance 12-40, pool `animal` |
| Despawn | standard `despawn_from_distance`; name tag or existing outside/leashed feeding keeps it. Inside wild healing/errands intentionally do not add persistence (owner 2026-10-20); existing kept animals retain their group |
| Behaviour | 0 float, 1 panic (x1.5), 3 avoid (native band-tag flight, `state_wild`), 4 tempt (Mallorn acorn), 6 stroll, 7 look at player, 8 look around |
| Harmony | the deer's table by band (see `swan.md`), native; a Guest or Friend holding a Mallorn acorn does not scare it. A player kill costs 3 Harmony (an animal) |
| The offer | right-click holding a Mallorn acorn (`minecraft:interact` entry, "Offer Acorn"). Every answer says why (R8). Refused, acorn kept: Harmony below 0, not Friend, cooldown (`squirrel.full`), no standable spot 10-14 blocks away, already on an errand (`squirrel.busy`), alarmed (`squirrel.startled`). A hurt Friend's acorn starts the errand and heals it, one acorn; only on cooldown does a hurt squirrel eat and heal (`squirrel.fed`). Outside Lothlorien (depth 0) the acorn is ordinary food and the squirrel says it runs no errands there (`squirrel.outside`); an errand squirrel clicked out there ends with `squirrel.abort` first. The acorn is eaten only after the errand has started. Creative Friend incurs no food charge |
| The errand | Friend only. The acorn is eaten when the errand starts. `state_guiding` follows a moved guide_beacon: away 10-14 blocks (20s at most), dig 3-5s standing still (`state_digging`), return. Within 2.5 blocks horizontally (and 2 vertically) of the player, every stack rolled from the table is spawned at its feet, then cooldown, optional hearts and chat. No terrain clearing or teleport |
| Endings | player 40+ horizontal blocks away, 2 min, lost Friend/dead/invalid/Spectator player, dead/invalid squirrel, original-dimension departure, lead or alarm end it without a gift; acorn is gone. Every ending tells the player why (`abort`, `alarmed`, `stop_leashed`); only a gone player or a dead squirrel is silent. A tick that throws ends the errand at once with `abort`. Running past the forest edge is **not** an ending (R8: the errand finishes wherever it runs). An errand that cannot finish (for example the player stands on an unreachable platform) ends at the 2 min cap with the abort message. Optional deed errors do not interrupt accepted errands |
| Cooldown | 10 minutes of world time after known delivery (`lothlorien:gift_ready_at`). Set when the gift is spawned |
| Gift table | `loot_tables/gifts/squirrel.json`, one roll, four entries (owner 2026-11-28, weights sum to 100): Chrysalis 50 x1, Nectar Bloom 25 x1, Western Corn seeds 15 x1-3, athelas 10 x1-2. Leaf litter and Mallorn blossom were removed (blossom: Gardeners sell it; the owner wanted the chrysalis at 50 %). Earlier extra flowers/acorn list was stale; none restored. Balance source is the loot table |
| Drops | none (XP 1-2 on player kill) |
| Animations | procedural Molang: `idle` (tail and head sway), `walk` (diagonal legs, body bob, tail), vanilla `look_at_target`. **Digging** (2026-12-16, 1.26.70; fix below offline only): `squirrel.js` fires `lothlorien:dig_start` / `dig_end` when the errand enters and leaves the dig phase; they set the client-synced property `lothlorien:digging` and swap `state_guiding` for `state_digging` (no follow goal; a native hold `behavior.timer_flag_1`, priority 3, controls move and look, 10 s, as the vanilla sniffer's stand-up; wolf/monster flight at priority 2 above it). While digging the script reads the property once per check: the hold's `on_end` (`trigger_on_end_when_interrupted`, event `dig_stopped`) clears it when a hit (panic) or a wolf breaks the dig, and the squirrel comes back early. Controller `squirrel.dig` plays `dig` (head down, front paws scratching in 1.2 s bursts), crumbs of `lothlorien:dig_crumbs` (dirt texture) at locator `dig` and a quiet gravel scrape (`mob.lothlorien.squirrel.dig`). Every other ending clears it and removes `state_digging` in JSON: `guide_end` (gift, abort, lead, player gone, and on load after a reload via `deer.js`), `guide_abort`, `alarm`, `guide_start`; a dead squirrel is no longer alive for the controller |
| Sounds | **placeholder**: vanilla rabbit sounds at pitch 1.5-1.9, a faint chicken step. `eat` = `random.eat` records the acorn munch the script plays (`animal_food.js`; the engine never feeds it, so nothing plays twice) |

**R8 (owner round 3, 2026-11-22, 1.26.63; causes by reading and offline sketches, not yet in game).** The owner's third errand "lost its way" and later squirrels seemed to take no acorn and say nothing. Nothing per player or global survives an abort (offline test "no lock after any abort"); the silence came from branches that answered nothing: acorn eaten as ordinary food where the biome probe says outside (the forest edge, villages on it), a silent heal-first branch for hurt squirrels, an alarm after hitting an animal nearby, and `pickAway` choosing an away point outside the forest, where the old eligibility check (`insideAt` every 10 ticks) ended the errand with "loses its way". Fixes, owner decisions D1-D4: a hurt Friend's acorn starts the errand and heals; an alarmed squirrel keeps the acorn and answers; outside feeding answers; leaving the forest mid-errand no longer ends it (also removes two native calls per errand tick). Debug lines behind `/scriptevent lothlorien:debug`, `squirrel: (debug)`: one per offer outcome, accept, phase change, gift and end (reason and message), never per tick; check `docs/OWNER_CHECKS.md` item 8.

**Dig regression (owner, 1.26.70, 2026-12-16; cause by reading, fix offline only, not yet seen in game).** "She just runs in circles, no particles." The dig phase only moved the guide beacon to the squirrel's feet and kept `state_guiding`. Inside `follow_distance` (1) `follow_target_leader` hands over (the unicorn's approach/flee trap in `bedrock-mobs` behaviour.md), the squirrel, still running at x1.3 when it came within 3 blocks of the away point, overshot and circled back to the beacon, and the base `random_stroll` was free whenever the follow goal let go. The client plays the dig only while the squirrel stands (`query.modified_move_speed < 0.1`), so no animation, crumbs or scrape ever played; the Content Log (`temp/squirrel-dig/`) was clean, no script or JSON error. Fix: the `state_digging` hold above (no follow goal, move and look held natively); tests `while it digs nothing walks the squirrel` (`swan_squirrel.mjs`) and the three dig scenarios in `swan_squirrel_interactions.mjs` (real JSON events applied to the mock). Script cost: two events per errand, one property read per check while digging.

## To test in game (1.26.52)

1. Do squirrels appear by day on the forest floor, singly or in pairs, in three browns?
2. They keep their distance; holding an acorn, a calm squirrel comes up to you.
3. Not a Friend (`/scriptevent lothlorien:harmony 0` sets Guest): "does not trust you yet", acorn kept.
4. Friend (10 minutes at 0 points inside the biome): offer an acorn. Does it run off, dig, come back to you (even if you walk
   away a little), and drop the native rolled stack at its feet? Group 13 replaces the previously tested command
   with pinned LootTableManager/spawnItem; this native path needs a fresh game check. Second acorn after delivery: "busy with its stash".
5. **Open question**: does the follow goal reach a beacon that is moved around, and does the squirrel keep up when you move?
   Hurt it during the errand: it drops the errand.

## Implementation (from the technical notes, 2026-11-12)

Owner tried squirrel and deer in game 2026-10-02 ("very good"); the swan floats with an occasional dip, left as is.

- **Shared wariness:** same table and groups as the deer ("Implementation" in `deer.md`; `WARY_TYPES` in `deer_rules.js`). Animals saved by a build before LM-01 carry no flight group and stay fearless until the first alarm (owner 2026-11-11: no migration).
- **Squirrel errand** reuses the white deer machinery: `squirrel.js` drives `follow_target_leader` with a moved `guide_beacon`; `white_deer.js` exports `stand` (the beacon is `minecraft:transient`; no sweep, so no registry); acceptance consumes the stack synchronously and the four-entry gift table is rolled with `LootTableManager`. Gifts need **Friend** (owner rule 2026-10-02, for squirrel and white deer); luring and taming stay open to
  calm players. Outside or leashed squirrel feeding adds `kept`; inside wild healing and errands do not (owner 2026-10-20). Decisions and limits: parity doc.
