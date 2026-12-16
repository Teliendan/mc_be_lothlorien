# Owner checks: accepted results, engine limits, open retests

Result of the owner's broad in-game round of 2026-10-25/26 (Bedrock 1.26.52 and later) and the follow-up fixes. The history of
each fix is in git (commits `ff60d20`, `de0928d`..`3efa7b8`, `138bf7a`). Open work is listed in `TODO.md` ("Owner feedback
backlog"); the workspace checklist for the remaining focused checks is `docs/game-checks.md`.

## Accepted by the owner

| Check | Result |
|---|---|
| Buttons, arrows including Galadhrim, leaves touching Mallorn, elf interactions, leashable songbird/butterfly/warden | pass |
| Rope: ordinary controls; crafting returns; bonded unicorn death message; unicorn healing, riding, swimming | pass |
| Sindarin voice | "Good", accepted overall |
| Firefly capture: metadata, full inventory (delivery before removal), all-five-pack compatibility, native orb XP | works; capture plays vanilla `bottle.dragonbreath` (accepted 2026-10-26) |
| Empty Miruvor skin | own flat 16 px icon, "Looks good" (2026-10-26) |
| Mallorn boat drop and hit wobble | axe and hand breaks drop the boat's own item; a hit rocks the boat (`mobs/mallorn_boat.md`); "These work too" (2026-11-08) |
| Mallorn boat waterline | 4 px model lift, seats with it: floor dry through the whole wave bob, "It works now" (2026-11-08) |
| Native arm swing | litter/blossoms replaceable, stacking through native placement (`ground_cover.js` `cover_stack`, grass kept under a replacing block); firefly catch in the after event of the native interaction; both swing in first person, "It works" (2026-11-08) |
| Star canopy and elven rope recipe unlock | stays on Bottle of Morning Dew; the JSON unlock fires on the script-filled bottle, so `dew.js` grants nothing (owner, 2026-11-28) |
| Unicorn lure | accepted 2026-10-26, **back to recheck since LM-01 (2026-11-12)**: vanilla `tempt` on Elanor in a `lothlorien:lure` group, now added at spawn (priority 4 below the flight), exemption `has_tag lothlorien_friend` + Elanor; the ten-second offer wait is the native group `lothlorien:offer_wait` (`unicorn.js` triggers `offer_taken`; the timer's `offer_ready` event restores the lure; LM-05); a Friend is never fled from; wariness counts Creative players. By owner request the Friend state keeps 3 blocks from a Friend without Elanor (accepted 2026-10-27). Details: `mobs/unicorn.md` |
| Harmony action-bar icons, elven bow, unicorn art | checked OK (2026-10-24) |
| Mob hurt and death sounds | kept as they are (2026-10-28) |
| Chest boats and buttons (confirmed by the owner, 1.26.63, 2026-11-23) | Mallorn and Golden Mallorn boats with chest hold 27 slots; Mallorn and Golden Mallorn buttons work the standard vanilla way |
| Retest batch of 2026-11-22 (verified in game (owner, 1.26.63, 2026-11-22)) | Firefly catch with a full inventory refused (sound `bundle.insert_fail` + chat line, firefly and bottles kept); Miruvor (empty skin, refill, last sip); unicorn (Friend lure and offers, Guest with Elanor fled from, bonded flees nobody); Star Canopy unlock in Survival; wind charges open doors (removed-projectile handling); rope with a foreign Slow Falling potion; firefly release sound; leaf decay pace (event-driven, native random tick); support pop of flowers, carpets and lanterns; village generators incl. the railing joins ("seem OK"); alarmed deer calm after about 20 s (26.60 scalar `minecraft:timer` still loads) |
| First-round batch of 2026-11-11 (checks A-D, F, K, O; verified in game (owner, 1.26.63, 2026-11-17)) | Support and plants (LW-02, incl. farmed corn and `/setblock` onto stone, see `PISTON_SUPPORT.md`); phial light, rope, dew, bone meal; wardens, healers, deer, swan and white deer spawn; fence links repair almost instantly (C12); village music and Harmony status; village complete and lit, moss-bed skirts intact (check 16); Court reading circle, Loremaster pushed back to the circle, four seats read well; warden arrows and chicken jockey (LM-03), unicorn offers (LM-05), cloak and belt, squirrel errand, swans breeding; inline MERS unchanged in Vibrant Visuals (check 40); LC-10 list covers accepted (`TESTING.md`); 26.60 content log clean |

## Engine limits (deferred, owner-accepted)

- **First-person swing.** The scripted swing (`swing.js`, copy of the vanilla swing) plays for stripping, slab merge, bone meal
  (flora, saplings), nectar and dew bottling, firefly release and hanging rope, and shows in third person (other players, F5), but not in your
  own first-person view: a held normal item's first-person swing is engine code (owner check 2026-11-08; reasons in the
  workspace `bedrock-scripting` reference `arm-swing.md`). Wiki limitation `first-person-swing`. Stays a known limitation
  (owner decision, 1.26.63, 2026-11-23).
  **Click particles** make up for it (owner's choice, 2026-12-16): own one-shot effects `bark_chips` (strip, off the clicked face),
  `dew_drops`, `nectar_drops` in `rp/particles/`. None for slab merge, rope, firefly release, refusals, or where sparkles exist (bone meal).
  Hearts only for the unicorn's bond (7, like vanilla taming; was a totem sparkle, and hearts on each offer: owner, 2026-12-16) and the
  squirrel's gift, never for feeding. Wild unicorn offers munch (`mob.horse.eat` + `elanor_crumbs`). Look accepted in game (owner, 1.26.70,
  2026-12-16); nectar cut from 5 drops to 3 on the owner's word.
  White deer and squirrel munch when they eat an acorn (`animal_food.js` `munch`: the engine's default `eat` sound plus `acorn_crumbs`, like the
  engine gives natively fed animals); accepted in game (owner, 1.26.70, 2026-12-16).
  White deer eat like the deer (`mob.horse.eat`, owner 2026-12-16).
  **Food crumbs**: items animals eat natively (Western Corn Grain, Elanor, Niphredil, Mallorn Blossom, Nectar Bloom) carry
  `minecraft:use_animation: "eat"` with no `use_modifiers`: then the engine's feeding crumbs take the item's icon, and players still
  cannot eat them. Without it the crumbs were blue or white (owner probe, 1.26.70, 2026-12-16). Flowers still plant and Nectar Blooms hang with it (owner, 2026-12-16).

- **Wall arm beside a gate** (accepted as a limit, owner 2026-11-22). The Mallorn fence gate lowers beside a cobblestone wall, but the wall draws no arm toward it.
  Native connection modes cannot narrowly advertise a custom gate as a vanilla gate to walls; broad connection changes would
  alter unrelated blocks. (Wiki limitation `wall-connection`.)
- **Boat dispensing** (closed 2026-11-22): matches vanilla. A dispenser places a Mallorn boat onto water and ejects
  the item on dry land, exactly like the oak boat beside it (verified in game (owner, 1.26.63, 2026-11-22, oak and Mallorn dispensers side by side); the items' `dispense_on` water list does
  this). The earlier "hull rises above the dispenser" report is no longer seen; its wiki limitation was removed.
- **Leaf flicker** is z-fighting between leaf faces; see `TODO.md` section 4 and `GRAPHICS_TASKS.md`.
- Other engine limits: `parity/BLOCKS_ITEMS.md`, `NOT_IMPLEMENTED.md`.

## Open retests (also listed in `TODO.md`)

**Permutation components (2026-11-29, Bedrock 1.26.65; offline only).** A permutation's custom components replace the base
list, so four blocks lost handlers in some states; `tools/configure_support.py` now repeats the base ones. (1) Golden
Dandelion pauses a growing chrysalis (Chrysalis item 5). (2) Cut the trunk of a large Mallorn: the crown keeps decaying
past the first stretch until no floating leaves remain (the decaying state had dropped `lothlorien:leaves`, so the
frontier re-search never ran). (3) Press a Mallorn and a Golden Mallorn Button, break its block within the second it
stays pressed: the button drops as usual. Owner in game 2026-11-29: (1)-(3) work.

**Mallorn Button strong power (2026-11-29, Bedrock 1.26.65; fix offline only).** Owner: a button on the side of a
grass block did not power redstone dust on top of that block (dust beside the button worked). Fixed with the
Starstone Redstone Output pattern (strong face `down`, `transform_relative: true`, turned by the block rotation).
Check both buttons on a wall, on a floor and under a ceiling: the block they sit on powers dust on top of it or beside it.

**Chrysalis (2026-11-28): accepted in game (owner, 1.26.70, 2026-12-15), cases not reported one by one.** Use `/give @s lothlorien:chrysalis 8` and Golden Dandelions. (1) Place on a floor, each wall side and a ceiling (also under Mallorn leaves): model, orientation, outline; placing against air or water is refused. (2) Break by hand and with a tool, break the support, push with a piston, pour water: one chrysalis drops each time. (3) About 20 minutes in daylight: four looks, then a butterfly of a random colour and the chrysalis is gone; at `/time set 13000` a dark one waits, at `/time set 23000` it hatches within about 7 minutes. (4) Leave simulation distance, save, quit and reload: it keeps developing (saved tick schedule unverified). (5) Golden Dandelion on a growing chrysalis (fixed 2026-11-29: its growing state had dropped the dandelion component; see Permutation components below): first use pauses (green downward particles, sound, one used up), second restarts it from the fresh stage; Creative uses nothing; a held dandelion never places the flower instead. (6) Hatched butterfly stays within about 12 blocks for 3-5 minutes, survives leaving and returning, re-homes after a lead release 30 blocks away, flies home after a flower lure (home with `random_hover` on a custom mob is unverified). (7) Squirrel errands give a chrysalis about every other time, otherwise nectar blooms, corn seeds or athelas, never leaf litter or blossoms. Owner 2026-11-28: the slim pod looks good in game and squirrels bring it.

Source fixes made, owner retest pending (fixes of 2026-11-17 in `6d2247e`, `87d619d`, `05d1180`: not re-tested; item list: `VILLAGES.md`, `TESTING.md`):

- Elf paths over skirts (generator rules of 2026-11-22, `VILLAGES.md`; passed in game, owner AA1-AA4, 2026-11-22, 1.26.63, new world; commits 246a9da, 923349d): in a freshly generated village every elf leaves and returns to its post (no panel boxes in a home's door lane or aisle), and the deck of each `combo_node_e_*` tree (east and north bridge) can be walked end to end past its moss planters. Existing villages are unchanged. Where beds were dropped, look for single flower pots on the deck floor where the bed stood instead (some cells stay empty); none stands in a narrow lane.
- LM-01 native per-player wildlife flight (2026-11-12; Survival; set the band with `/scriptevent lothlorien:harmony <n>`: Friend 10, Guest 5, Uneasy -5, Shunned -20, Hated -40):
  1. Old world: no group or property errors in the content log; existing animals saved before LM-01 stay fearless until alarmed (no migration), new ones flee. verified in game (owner, 1.26.63, 2026-11-17).
  2. Distances per band and sneaking: verified in game (owner, 1.26.63, 2026-11-22, single player). Five species x five bands: flees at about the table distance walking, at the sneak distance sneaking (`tools/wildlife_wariness.py --matrix`). Failed in game (owner, 1.26.63, 2026-11-17: every band fled at about 3 blocks; cause: the goal-level `avoid_mob_type` `max_dist` default 3, MCPE-182041; fixed in `87d619d`, not re-tested); Round 2 (2026-11-21): goal 30 made Friend and Guest flee from far away (the engine ignores entry distances); fixed 2026-11-22 by a `distance_to_nearest_player` gate per entry, passed in game the same day (owner S3-S5, 1.26.63). Retest order: Friend walking reaches about 3; Guest about 10, Hated about 30; sneaking about half; two players (Friend at 5 + Guest at 20: the animal flees, expected). If a Friend is again fled from far away, the gate does not evaluate in avoid entries (fallback: entity_sensor tiers). Wolves flee at about 30; monsters are no longer fled.
  3. Lure as Guest or Friend: the animal comes and stays (swan: wheat and corn). verified in game (owner, 1.26.63, 2026-11-17).
  4. Lure as Uneasy, Shunned or Hated: expect come-and-flee (accepted); it must never stay close. verified in game (owner, 1.26.63, 2026-11-17).
  5. Unicorn: Guest with Elanor is fled from at 13, never lured; Friend is lured, three offers 10 s apart bond; a fourth click inside the pause says "wait"; the bonded one flees nobody. Friend offers and the "wait" click: verified in game (owner, 1.26.63, 2026-11-17) (LM-05); Guest and bonded parts: verified in game (owner, 1.26.63, 2026-11-22).
  6. Tame deer and white deer: not fled by Guest or Friend; fled by Uneasy at 13/6; hurt: alarm, untame, after 20 s band flight again. verified in game (owner, 1.26.63, 2026-11-17) (tame not fled by Guest/Friend, hurt: alarm, untame, band flight).
  7. Alarm: hitting one animal makes all five species within 20 blocks flee every player at 36/18 for 20 s. verified in game (owner, 1.26.63, 2026-11-17).
  8. Guiding, R7 and R8 (white deer guidance, squirrel errands and answers): verified in game (owner, 1.26.63, 2026-11-22, single player); L9 closed below. History: (white deer guidance failed 2026-11-17 with "nowhere to lead you": beta `Block.isSolid` in the ground probe, fixed in `05d1180`, not re-tested; the squirrel errand worked; retest a Friend's acorn deep in the forest first; R6 round 3: the deer walked, then refused on arrival because the arrival ray differed from the search ray, fixed by one shared probe, in game pending: the nut must appear on arrival; R7 2026-11-22: run 1 said "gift" with no nut because the spot was on a plank flet, run 2 stood silent, fixed by natural-only ground, the nut at the deer's feet, a 5 s last-hop timeout, the answer "already leading the way" and an abort message on every exit, in game pending. Retest with a new white deer deep in the heart near lookout giants or villages, `/scriptevent lothlorien:debug` on, content log visible: the nut must lie at the deer's feet on arrival, a second acorn mid-walk must answer, and the log shows one `white deer: (debug)` line per phase change or exit): R8 2026-11-22 (squirrel and white deer answers, in game pending): offer acorns to several squirrels, also near the forest edge and a village on it, with `/scriptevent lothlorien:debug` on: every click gets a chat answer (accept, busy, startled, full, outside) and one `squirrel: (debug)` line; a hurt squirrel or white deer starts its errand or guidance on the first acorn; hit the white deer, wait 20 s, one acorn must lead (before that it says it is startled); an errand that runs past the forest edge still brings the gift; **close L9 only when tested**; a guiding white deer and an errand squirrel do not flee; the white deer is tame after arrival; leaving and re-entering mid-guide releases it.
  9. (Not testable for the owner: left to testers.) Two players, Friend and Hated: the Friend can stand 4 blocks away while the Hated one is fled from at 30; switching bands reacts within about 1 s. This also confirms the positive `has_tag` test in avoid entries.
  10. Breeding with a Guest next to two deer and two swans: verified in game (owner, 1.26.63, 2026-11-22, single player).
  11. A wolf near a lured deer: the deer flees the wolf (expected change): verified in game (owner, 1.26.63, 2026-11-22, single player).
  12. Creative, any band: not fled; a Friend lures the unicorn; a Hated player with corn lures a deer (engine behaviour, accepted). Creative never fled: verified in game (owner, 1.26.63, 2026-11-17).
  13. Spectator flying near each species: record whether it flees. Checked, verified in game (owner, 1.26.63, 2026-11-17); no failure.

- Elves and Elven Wardens avoid every fence and wall, every lantern, the firefly jar and the pots (and the rope), never gates, doors or trapdoors (owner 2026-11-22; `AVOID_BLOCKS`, now 65 names). Passed in game (owner Z1-Z4, 2026-11-22, 1.26.63): elves and wardens stay inside Mallorn and vanilla fences and walls, gates and the rope hole are fine, no new stutter. Lanterns, the jar and the pots were added later the same day and passed too (owner AA5, 2026-11-22, 1.26.63).

Passed (owner X1-X3, 1.26.63, 2026-11-22, new village): **elves walk around their posts** after `random_stroll` and `follow_range` moved from the base into every radius group (cause: removing a group stripped the base stroll; `mobs/elves.md`); the Healer roams as before; a led and untied elf strolls round its new spot. Elves saved in older worlds are not repaired (owner decision).

**L8** deer with a blocked kept gift spot and **L9** squirrel with an unreachable destination: closed as untestable (owner, 2026-11-22). Neither was
seen to fail; no player command exposes the stored spot (L8), and the L9 setup stayed inconclusive. No failure is inferred.

Accepted limit: the wall arm.
