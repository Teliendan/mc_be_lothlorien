# Harmony

One per-player number that says how the forest feels about a player. It replaced an earlier "Disharmony" counter; there is no
migration (the old `tel_lothlorien:disharmony` property is ignored; owner). Code: `scripts/harmony.js` (pure rules, constants and
costs; tests offline) and `scripts/harmony_game.js` (wires players, deaths, persistence and the debug command). The action-bar
icons were checked in game.

## 1. Model

**Harmony** is an integer from **-60 to +10**. One point is worth about one minute of peaceful time in the forest. Stored as dynamic
property `tel_lothlorien:harmony` = `{harmony, timer}`; saved only when it changes.

| Rule | Value |
|---|---|
| New player | 0 |
| Inside the forest, no deed | +1 per 60 s (`RECOVER_SECONDS_INSIDE`) up to +10 |
| Outside the forest | +1 per 120 s, never above 0 (a positive value is kept, not raised) |
| Floor | -60 (worst case 1 h inside or 2 h outside back to 0) |
| A deed | restarts the minute timer (no credit for the partial minute) |
| Above 0 a cost counts double | `applyPenalty` takes points one by one: each point costs 2 while harmony is above 0, 1 from 0 down. h = 4 and an animal (3): 2, 0, -1 |

- **Where a deed counts:** when the player **or** the victim is inside the forest (this closes border sniping both ways). **Exception:**
  warden and elf deeds (`EVERYWHERE_DEEDS`: `warden_fight`, `warden_kill`, `elf_fight`, `elf_kill`) count anywhere ("word travels").
- **Death** changes nothing, except dying inside the forest while Hated: harmony becomes **-29** (`HATED_DEATH_HARMONY`, top of
  Shunned). Wardens stop shooting; this prevents both a "die to reset" exploit and warden spawn-camping at a bed.
- **Debug:** `/scriptevent tel_lothlorien:harmony [value]` shows or sets harmony. A player with the debug tag sees the number on the
  action bar instead of the status.

### Deed costs (`DEED_COSTS`)
| Deed | Cost | Notes |
|---|---|---|
| Animal | 3 | Any non-monster mob: deer, swan, squirrel, vanilla animals, villagers. Not family `inanimate` (armor stands) |
| Monster | 0 | Free (owner: players want to help the elves defend the forest; the old -1 tactic "lead monsters to the wardens" did not work in play). Also free: a player the wardens hunt (tag `tel_lothlorien_hated` or `tel_lothlorien_elf_foe`, read before the victim's own death reset) and a **jockey mount** (a mob a player hit within `JOCKEY_MEMORY_MS` 10 s while a monster rode it) |
| White deer | 6 | |
| Unicorn | 10 | The forest's most sacred creature |
| Fighting a warden | 1 per fight | A fight = the first player hit on a warden after `PROVOKE_MS` 60 s without one |
| Killing a warden | 6 | On top of the fight cost |
| Hitting / killing a civilian elf | 1 per fight / 6 | Like a warden (`elf_fight`, `elf_kill`) |
| Killing a player | 3 | |
| Tamed-wolf kills, fall, lava | 0 | Only `damageSource.damagingEntity` = a player counts (projectiles included) |
| Chopping wood, picking flowers | 0 | **No plundering penalty** (owner). `recordDeed(state, kind)` is the single entry point, so plundering costs or care rewards would be one more table entry |

## 2. Bands

| Harmony | Band | Icon colour | Icon shape (colour-blind safe) | Wildlife flight (walk) | Gifts / taming | Trades |
|---|---|---|---|---|---|---|
| +10 | Friend of Lothlórien | bright green | full mallorn leaf with a star | 3 | yes | everything, best prices |
| 0..+9 | Guest | green | plain leaf | 10 | "untrusted" | normal stock and prices |
| -1..-14 | Uneasy | orange | wilted leaf | 13 | "restless" | fewer items, higher prices |
| -15..-29 | Shunned | red | leaf broken in two (owner rejected a thorn twig) | 20 | "restless" | refused; the Loremaster says "Learn to live in peace with the forest, then return." |
| -30..-60 | Hated | dark red | arrow drawn after the vanilla arrow item (owner rejected an eye: too Sauron) | 30 | "restless" | refused; **wardens shoot on sight** |

- **Friend is +10 only on purpose:** any single bad deed loses it (an animal kill at +10 costs 6). Any negative value already shows
  that the forest dislikes you. The Uneasy/Shunned boundary (-15) is a starting value.
- **Wildlife flight** is native, not scripted: the band is mirrored into player tags (`BAND_TAGS`: `tel_lothlorien_friend`, `_uneasy`,
  `_shunned`, `_hated`; Guest has none; `../TAGS.md`) and the entities' own `avoid_mob_type` reads them. Table and engine traps:
  [../mobs/deer.md](../mobs/deer.md); generator `tools/wildlife_wariness.py`; rules
  `.claude/skills/bedrock-mobs/references/skittish-prey.md`.
- **Script consumers:** `offerRefusal` in `squirrel_rules.js`, `white_deer_rules.js`, `unicorn_rules.js` ("restless" when harmony is
  below 0, "untrusted" for Guest, go ahead for Friend); `canBeGuided` in `white_deer_rules.js` (Friend only; a guidance in progress
  ends when the player loses Harmony); wardens; shops (`trade.js`); the Loremaster. Shops:
  [elf_shops.md](elf_shops.md); Renown: [elven_inhabitants.md](elven_inhabitants.md).

## 3. Display
- **Action bar, on triggers only** (owner: a permanent status covered the screen): `<icon> <band name>` for every band, Guest too, one
  `setActionBar` per trigger; vanilla fades it in about 3 s. No pips, no number. Triggers go through `showStatus` in
  `harmony_game.js`:

| Trigger | Where |
|---|---|
| Band change (deeds, recovery, death, `/scriptevent`) | `harmony_game.js` `update` |
| Entering the forest (biome or village territory) after more than 10 s outside; joining or respawning in it | one-second tick, `entryDue` with `ENTRY_GAP_TICKS` 200: one Map read per player, no extra world query |
| A deed that costs harmony without a band change, with the chat hint (at most once per `HINT_GAP_MS` 30 s per player, `hintDue`) | `harmony_game.js` `hint` |
| Squirrel, white deer or unicorn refusing because of the band | `squirrel.js`, `white_deer.js`, `unicorn.js` |
| A refused trader click (Shunned, Hated); a refused Loremaster (Shunned chat line, Hated silence) | `trade.js`, `loremaster.js` |
| Warden greeting (a cheap way to check one's band) | `elven_warden.js` interact |
| First warden hit of a fight on a Hated player | `elven_warden.js` before `entityHurt`, shown next tick |

  Not shown: wildlife flight (constant), leaving the forest, the native shop screen (it hides the HUD and has no open or close
  event). Rejected: treating the first camera turn after a trade click as leaving the shop ("too unreliable").
- **Elf dialog windows** (owner): the elf's words first, then a grey information block right above the buttons. The Loremaster's main
  screen: greeting (and remarks on requests), then `Harmony: <icon> <band>` (`statusLine`, key `status.line`), Renown and its
  progress, then "Your task:" as the label of the task button. The trader's delivery form: the request, then Harmony and "In your
  pack". All information lines are grey (`loremaster.js` `info`), speech stays white. Centring is impossible in a form body
  (`header()`/`divider()` might, untested). The icon renders in the window [in game].
- **Icons:** a custom font glyph page `lothlorien_rp/font/glyph_E5.png` (256x256, 16x16 cells, like vanilla `glyph_E1`), characters
  U+E500..U+E504 (`BAND_ICONS`), generated by `tools/make_harmony_icons.py`; technique: `.claude/skills/bedrock-art/references/font-glyphs.md`.
  Vanilla uses pages E0, E1, F9-FF; another add-on could use E5 (risk accepted: `coop.ui_or_font` in `verification_exceptions.json`). Whether the page renders on
  every device in the action bar was never separately spiked; it was seen in game.
- **Chat:** one line per band change in each direction, with flavour (Uneasy: "The forest frowns upon your deeds.", Hated: "The
  wardens will no longer suffer your presence.", back to Guest: "The woods forgive you."); Friend gained and lost are their own
  lines (`changeMessages`). A deed that does not change the band gets the short hint ("The trees grow quiet around you.").
- All texts go through `scripts/messages.js` and `localization/catalog.json` (nine locales; `.\mods localize build lothlorien`).

## 4. Hated: wardens attack on sight
- The script keeps the player tag `tel_lothlorien_hated` in step with the band (set on entering Hated, removed on leaving, checked on join).
- `entities/elven_warden.json` `nearest_attackable_target` has an entry for players with that tag, and `isFriendlyFire` in
  `elven_warden_rules.js` never shields a Hated player. Details: [../mobs/elven_warden.md](../mobs/elven_warden.md).
- Trading stays refused while Shunned or Hated.

## 5. Shops and the Loremaster
- Native trade screens with per-player tables: one `economy_trade_table` component group per profession, band and Renown rank
  (`persist_trades: false`); a script swaps the elf's table (property `tel_lothlorien:trade`) to the nearest player's band and rank, so
  one click opens the right table. Script cannot open a trade screen itself. Bedrock cure discounts are global and Hero of the
  Village leaks to vanilla villagers, so neither is used. Mechanics and prices: [elf_shops.md](elf_shops.md).
- Loremaster: dialogue by band; Shunned and Hated get only the refusal.

## 6. Checks
Tested offline in `tests/run.mjs`: recovery inside and outside with the 0 cap, the double-cost rule (h = 4, animal -> -1), the floor,
every deed cost, Hated death -> -29 with other deaths unchanged, band edges (10, 9, 0, -1, -14, -15, -29, -30), junk tolerance, and
the consumer mappings.
