# Player skins

Skin pack `lothlorien_skins/` (ships in the `.mcaddon`), generator `tools/make_skins.py` (one PNG per skin), names in
`localization/catalog.json` (pack kind `skin`; texts `lothlorien_skins/texts/`). Format and lessons: skill `bedrock-art`,
`references/player-skins.md`. All six skins are owner-accepted and work in game.

## Owner decisions

- 3 roles x 2 genders = 6 skins: woodland (everyday forest elf), warden (warrior), noble (lord / lady).
- Goal: attractive to players (Marketplace-level detail), and the player must feel distinct, not a copy of an NPC.
- Slim (3 px) arms for all six: a skin pack fixes the arm width per skin (`geometry.humanoid.customSlim` in `skins.json`).
- Generic names only, no Tolkien character names. **No place name in any locale**: "Lothlórien Forester" and "Lothlórien
  Pathfinder" were cut off in the Dressing Room while "Lothlórien Sentinel" fitted; the pack title "Elves of Lothlórien" carries
  the place. The shortened names were checked in game.
- Standard player geometry only ("stay safe"): elf ears are painted, on the base and hat layers.
- Faces: women get the 2x2 "big eyes" (lash + dark iris on top, white + iris below); the owner picked them over the 1-row
  lash-flick eye. Men use the vanilla pattern (brows, then white + iris on one row).

## Designs

Shared: painted pointed ears, no nose, mouth one step darker than skin, every hair colour a different value from the clothes
behind it. None wears a hood, bow or quiver (the Elven Warden NPC does), and no outfit repeats an elf NPC's colours (gardener
brown/green, healer white/pale blue, lamplighter blue, loremaster grey, woodwright red/brown).

| Skin (`skins.json` id) | Name (en_US) | Design |
| --- | --- | --- |
| `warden_woman` | Warden | warm blond hair, braid over the right shoulder; dark steel cuirass with gold trim, teal tunic, leather bracers, steel pauldron on the left shoulder, blue-grey cloak with a silver mallorn leaf |
| `warden_man` | Sentinel | same order of wardens; dark chestnut hair; leather baldric across the cuirass, steel vambraces, leather gloves, pauldron on the right shoulder |
| `woodland_woman` | Forester | copper hair over both shoulders, a crown of white and yellow flowers; moss-green laced dress with a gold sash, cream linen sleeves |
| `woodland_man` | Pathfinder | ash-brown hair tied back; slate-grey jerkin over a cream shirt with rolled sleeves, strap to a satchel on the right hip, leather wrist wraps, cross-laced boots; warmer skin tone |
| `lady` | Highborn Lady | raven hair to the waist, silver circlet dipping to a pale-blue gem; white gown with gold neckline, girdle and hems, floor length |
| `lord` | Highborn Lord | long silver hair, gold circlet with a green gem; deep green robe open over a silver under-tunic, gold-edged, mid-calf; blue-grey mantle on the back |

## Not done (owner closed the feature)

- Wiki entries for skins: the producer contract (`tools/wiki/contract.py`) has no record shape for skins or skin packs; adding
  them needs an adapter and fixtures there first.
- Loose PNGs for importing a single skin (consoles cannot import sideloaded packs).
