# Sindarin voice: pools, triggers and binding

The recorded lines are final: [`SINDARIN_VOICE.md`](SINDARIN_VOICE.md). Language labels:
[`SINDARIN_VOICE_PHRASES.md`](SINDARIN_VOICE_PHRASES.md). The rules are code (`lothlorien_bp/scripts/voice_rules.js`: pools,
cooldowns, volumes; `voice.js`: playing). Offline tests: `tests/voice.mjs`, `tests/voice_glue.mjs` (suite `voice`). **Not yet
checked in game**: the checks at the end.

## Design (owner decisions)

- A few named pools, not a line per lesson, request, item, rank or button. One shared actor for all elves; all four traders share
  the opening and trade-approval pools; conversation and trade use the same opening pools.
- A greeting means an actual use/click, never walking into a radius. One opening covers a conversation or a trade; repeated use,
  retries and menu navigation add no speech. Accepting a task and an elf accepting its completion are separate commits.
- One line per accepted interaction: completion or refusal replaces the greeting. No queues of obsolete lines, no world scans or
  recurring loops, only small per-event cooldown maps. No rank-up, chapter-opened, task-ready or item-specific pools (UI, chat and
  sounds explain those); a request completion plus rank-up speaks once. No farewell: closing a trade window cannot be told from
  Escape, a busy form or walking away.
- World speech plays at the elf's mouth; menu speech is heard by everyone nearby but quiet (0.7).
- Warnings must fit any enemy: no "Run!" default and no Orc-specific *Gurth an Glamhoth* against every target.

## Pools and trigger points

Eleven pools (`POOLS` in `voice_rules.js`); each is one sound event `tel_lothlorien.voice.<pool>` whose files are random variants.
`ma_*` and `mae_*` serve two pools. File names: `SINDARIN_VOICE.md` "Final set".

| Pool | Who | Trigger |
| --- | --- | --- |
| `opening_neutral` | any eligible elf, all four traders | first handled conversation use or approved native-trade click; Guest or Uneasy band |
| `opening_warm` | same | same event, Friend band |
| `trade_positive` | all four traders | native RP sound event `haggle.yes` for `tel_lothlorien:elf` (never played by script) |
| `explain` | Loremaster | the row of his book that opens a lesson or the kin offer; played by the RP layout as the row's sound (`make_loremaster_book.py`), so without script cooldowns |
| `task_taken` | Loremaster | successful `takeLesson(...)` or `accept(...)`, after saving state |
| `completion` | receiving trader or Loremaster | `handOver(...)` or `turnInLesson(...)` returns true; successful `completeLore(...)` ("I understand") |
| `refuse_speak` | traders, Loremaster | the existing Shunned refusal branch; Hated stays silent |
| `combat_start` | warden | `minecraft:on_target_acquired` -> `tel_lothlorien:become_angry` (hostile targets, retaliation, joining a fight) |
| `healing` | healer | `blessNearby()` batch that blessed someone other than the healer itself |
| `thanks` | warden | a player kills a monster the wardens hunt (`isWardenQuarry`); the nearest warden within 24 blocks of the player speaks (`entityDie`); band Guest, Uneasy or Shunned; not while the player fights wardens |
| `thanks_warm` | warden | same, Friend band (Hated: silence) |

- `completion` is generic approval, so it also fits understanding a lore lesson (never merely reading one).
- Trap: do not bind `haggle` itself to an opening pool: browsing is not one screen-open event.
- **Harmony selects the opening** (`openingPool(band)`, `thanksPool(band)`): Hated = civilian silence (wardens still shout on
  combat start); Shunned = `refuse_speak` instead of a greeting (a calm, curt refusal); Friend = warm; Guest or Uneasy =
  neutral (Uneasy keeps its limited access). Pass granting and table-swap retries add no second opening.

## Binding

- `tools/install_sindarin_voice.py` copies the OGGs to `lothlorien_rp/sounds/tel/lothlorien/voice/` and writes one event per pool
  into `sounds/sound_definitions.json` (category `neutral`). `--check` reproduces both without writing.
- **Weights**: a text with two recordings would otherwise play twice as often as a single-file text. Each file carries a
  `weight`, so every text of a pool is equally likely and the files of one text share its weight (`mae_govannen_mellon` 2;
  `suilad_mellon_1`/`_2` 1 each).
- `trade_positive` is native: `lothlorien_rp/sounds.json`, `tel_lothlorien:elf`, `haggle.yes` -> volume 0.7, pitch 1.0 (no vanilla
  pitch wobble). There is no `haggle` / `haggle.no` binding. The engine gives no trade or trade-close callback to scripts: never
  infer purchases or closure from table pins, distance, inventory diffs or timers.
- Hooks: `trade.js` (native-trade click opening, refusal), `loremaster.js` (one opening per dialog session, task taken,
  lesson learned), `renown_game.js` (hand-in completion), `healer.js` (blessing), `elven_warden.js`
  (target shout, click greeting, thanks). Speaking at the trade click is only an accompaniment of the click, not a screen-open
  callback.
- Explain once on entering a selected content screen, not on the chapter list, Back/Continue or a UserBusy retry; `task_taken`
  only after a successful acceptance, never on a preview. One owner per result: no caller sound plus a `celebrate` sound.
- Wardens greet on a click (silent for Hated, a player they fight, lead and name-tag use). If the engine does not dispatch the
  click for the warden, they stay silent: no proximity sensors.
- Healer: speaks once per batch, only for others, 30 s per healer; *Cuio mae* is a blessing, not a claim of full health.

### Restraint constants (`voice_rules.js`)

| Constant | Value | Meaning |
| --- | --- | --- |
| `ELF_GAP_TICKS` | 80 (4 s) | between ordinary lines of one elf |
| `LINE_TICKS` | 32 | gap after a commit pool (`task_taken`, `completion`, `combat_start`, thanks): they skip the 4 s wait but never layer |
| `GREETING_GAP_TICKS` | 600 (30 s) | repeat greeting by the same elf to the same player |
| `COMBAT_GAP_TICKS` | 300 (15 s) | per warden |
| `GROUP_COMBAT_TICKS` / `_RADIUS` | 60 / 16 | one shout per fight (broadcast anger makes neighbours acquire targets too) |
| `HEALING_GAP_TICKS` | 600 (30 s) | per healer |
| `THANKS_GAP_TICKS` | 200 (10 s) | per warden |

Volumes: menu pools 0.7, healing 0.8, combat and thanks 1.0. Native `haggle.yes` is outside script dispatch, so these cooldowns
cannot throttle it (its clips are 0.35-0.6 s); rapid trade clicks may overlap it.

## Testing

The voices are accepted [in game]. After a change set Harmony with `/scriptevent tel_lothlorien:harmony <n>` (10 Friend, 5 Guest, -5 Uneasy,
-20 Shunned, -40 Hated) and listen at a trader, the Loremaster, a healer and a warden camp. If `haggle.yes` ever plays on selecting
an offer instead of a completed trade, that is an owner decision, not a reason for a synthetic trade tracker.
