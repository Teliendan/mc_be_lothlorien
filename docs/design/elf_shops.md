# Elf shops and healer

Shops (native trade tables swapped by script) and the healer service of the civilian elves. Roster, Renown and the Loremaster:
[elven_inhabitants.md](elven_inhabitants.md). Entity and placement: [../mobs/elves.md](../mobs/elves.md). Harmony bands:
[harmony.md](harmony.md). Gift items sold here: [../GIFTS.md](../GIFTS.md).

## 1. Shops
**Rule (owner):** elves sell what is rare, not renewable, or would otherwise be taken from the forest, **not what a crafting table
makes**. Exceptions: the elven lanterns and the final items. Currency: **emeralds**.

| Elf | Buys | Sells (rank) | Final (Elf-friend + Friend) |
|---|---|---|---|
| Gardener | bone meal, seeds, vanilla flowers | 0 acorns, Elanor, Niphredil, Athelas, golden fern; 1 blossoms, Western Corn seed; 2 **nectar blooms** | Elven cloak |
| Woodwright | other woods, string, feathers, iron | 0 **Mallorn logs**; 1 **Elven rope** (dear on purpose: crafting needs a dew bottle); 2 **Galadhrim arrows** | Bow of the Galadhrim |
| Healer | Athelas, Elanor, Niphredil, nectar, glistering melon | Healing, Regeneration, Slow Falling potions; 3 Miruvor | Silver belt |
| Lamplighter | glass, amethyst, glowstone | 0 **both elven lanterns**; 1 morning dew; 2 **deer antlers** (no killing deer for the chandelier); no loose fireflies | Phial of Galadriel |

- **Prices and stock:** `scripts/trade_rules.js` (single source); `node tools/build_trades.mjs` writes the 36 `trading/tel/lothlorien/*.json`
  and only the generated trade property, groups and events in `entities/elf.json` (`--check` detects drift). Guest is the base, Friend
  about 20 % better, Uneasy about 50 % worse with Stranger stock only. Four professions x nine keys (`uneasy`, `guest_0..3`,
  `friend_0..3`; `none` removes trading). One tier, one deterministic trade per group, 9,999,999 uses, zero trader XP, explicit zero
  price multipliers (the omitted default is 0.05), `persist_trades: false`.
- **Owner rules:** stock grows with every rank. **Never cheaper than vanilla villagers:** 4 Mallorn logs make 32 sticks, for which a
  vanilla fletcher pays 1 emerald, so a log never sells below 1 emerald for 4; iron is never bought better than 4 for 1 emerald
  (our uses are unlimited). `tests/trade.mjs` checks both and the absence of cross-shop and cross-band arbitrage. Unlimited uses:
  script cannot see trades and restock of a custom trader is unreliable, so balance is by price only. **No elf asks for what it sells**
  (the lamplighter sells no loose firefly bottles; his request asks for 3); buying from one elf to hand over to another is allowed.
- **Entity:** enum property `tel_lothlorien:trade` (default `none`, persisted, not client synced); ten events swap the group by profession;
  the Loremaster has no table. `trade_with_player` stops the elf and `look_at_trading_player` faces the customer.
- **Runtime** (`scripts/trade.js`): the nearest player within `SWAP_RADIUS` 6 sets the table, checked every `SWAP_INTERVAL_TICKS` 10
  (one bounded query, lazy band and rank reads, swaps only when the property changes). A player who opened the trade screen pins
  the elf's table for up to `PIN_TICKS` 600 while within range; another player's mismatched click swaps and says "use again".
- **Click flow:** Shunned and Hated are refused first. While the player's current request is of that profession, a click opens the
  request form (progress, "Hand over" when ready, "Trade", close); "Trade" grants a one-use pass (`TRADE_PASS_TICKS` 200, tag
  `tel_lothlorien_trade_pass`, repeat events covered for `PASS_REPEAT_TICKS` 10) so the next click opens the native screen. Otherwise
  a click opens the trade screen. A stale table cancels, swaps and asks for another click. Before-handlers only read, cancel and touch
  JS maps; tags, swaps, chat and forms are deferred. Pass tokens protect replacements from stale timers; leave and join clear state.
- Not used: Bedrock cure discounts (global, not per player) and Hero of the Village (it leaks to vanilla villagers). Tests:
  `tests/trade.mjs`, `tests/trade_glue.mjs`. Engine facts: `.claude/skills/bedrock-modding/references/08-trading.md`.
- Open engine questions, resolved in game: `persist_trades: false` rebuilds stock after a group change, and `set_potion` yields the
  right potion.

## 2. Healer
Values: `scripts/healer_rules.js`; tests `tests/healer.mjs`. Roaming, groups and the second healer: [../mobs/elves.md](../mobs/elves.md).
- Every `CHECK_TICKS` 20 over loaded healers: injured living elves and wardens, **the healer himself included**, within 8 blocks get
  Regeneration II; **Friend** players within 6 blocks get Regeneration I (Harmony, not Renown). Patient = current health below effective
  maximum. No cooldown (owner: regeneration instead of a 2-minute limit), no cure, item cost or chasing.
- Head-to-head block ray: solid blocks stop it, liquids and passable plants do not; the hit is judged by its exact distance
  (`sightBlocked`; the engine ray limit counts block steps, so an earlier ray missed a wall near a diagonal patient). Not required for self.
- Grants last `EFFECT_TICKS` 60 and are renewed on the next check; equal or stronger effects are left alone, weaker ones upgraded.
  One blessing serves all eligible patients; two healers do not stack. Shown as a 0.8 s arm raise and green sparkles
  (`make_elves.py` animation). There is no script "walk to that entity" call, so the healer does not walk to the patient.
- Event-based discovery and unload cleanup, one startup reconciliation, two local patient queries per healer and check; no timer when
  no healer is loaded.
- Test: `/summon tel_lothlorien:elf ~ ~ ~ ~ ~ tel_lothlorien:as_healer`; fall damage is off for elves, so injure one with
  `/damage @e[type=tel_lothlorien:elf,c=1] 6 magic` (no Harmony penalty).
