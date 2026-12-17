# Lothlorien: status

The single list of open work. Decisions and limits are in the topic docs (index: `README.md`), left-out features in `NOT_IMPLEMENTED.md`.
Delete an entry when it is done; keep a result only where it still matters, as `[in game]` in the topic doc.

## Blockers for 1.0.0

1. **In-game pass on the release candidate** in a new world: the open checks below that are marked (1.0.0).
2. **"Test build" wording:** take it out of `release/intro.md`, and out of `README.md` ("Status: Test version") in the brand repo, from
   which the README is exported.

## Open in-game checks

| Check | How | Why open |
|---|---|---|
| (1.0.0) Village roots and rope on slopes | new world; villages on a hillside and over water: roots reach the ground (in water the bed, trunks and balcony pillars bare up to the surface), the rope hangs down to it | generator fix, tested offline only |
| (1.0.0) Village harbour | new world; a village whose central tree stands in a lake: landing, jetty, lamps, seats; the boat floats in the corner with its bow outward; a small pond is filled with grass instead | tested offline only |
| (1.0.0) Coloured lights in Vibrant Visuals | a village at night, also on the tablet: colours of lanterns, chandeliers, canopy, phial; frame rate | point lights cost more than plain ones |
| Healer does not bless through walls | stand hurt as a Friend behind a wall beside a healer, then step into view | sight test is new |
| Note block instruments | a note block on wood (bass), jar (hat), antler (xylophone), star canopy (bass drum) | block data only, tested offline |

For testers, who can do what the owner cannot:
- **Two players:** animals react to each player's own standing (a Friend can stay near, a Hated player is fled from); two players reaching
  for one firefly.
- The whole Elf-friend path with all 12 requests, and survival balance in a normally played world.
- Native speakers for the eight languages other than Czech (AI drafts; Czech is partly checked).

## Known issues

- Where two independent builds generate over each other, one can be cut; the engine has no exclusion between them (`WORLDGEN.md`).
- Villages made before 0.9.0 keep "obstructed" beds; villages made with 0.9.3 and 0.9.4 can lack the rope and the eaves' berries. Not repaired (owner).
- Elves saved before the stroll fix stay near their post instead of walking round it. Not repaired (owner).
- Ground covers and lanterns attach to any solid block of another add-on, also where vanilla would refuse (`BLOCK_SUPPORT.md`).
- Engine limits that players notice: `NOT_IMPLEMENTED.md`; wiki: `wiki/limitations.json`.

## Later ideas

- Widen the one-cell joints where staggered village decks meet.
- Morning dew only near players (a fixed daily pattern revealed there); first measure the block updates of a full dawn.
- A Lothlorien banner and shield as a found item (`NOT_IMPLEMENTED.md`); a Mallorn shelf once custom blocks can display items.
- Harmony for plundering and care: one `DEED_COSTS` entry and a hook each.
- Sneak events of the script API for part of the rope's crouch polling.
- A purpose for requests after full Renown.
- The six skins on the wiki.
