# Elven inhabitants: roster, Renown, Loremaster, shops, healer, homes

Design authority for the elves of the villages. Entity, leads, avoided blocks and village placement:
[../mobs/elves.md](../mobs/elves.md). Wardens: [../mobs/elven_warden.md](../mobs/elven_warden.md). Harmony model:
[harmony.md](harmony.md). The four gifts: [../GIFTS.md](../GIFTS.md). Shops and the healer service: [elf_shops.md](elf_shops.md).

## 1. Roster and decisions
| Elf | Role | Trades |
|---|---|---|
| Warden | guard | never |
| Gardener | plants and seeds | yes |
| Woodwright | logs, rope, arrows, bow | yes |
| Healer | heals elves and Friends, buys herbs | yes (small shop) |
| Lamplighter | lanterns, light ingredients | yes |
| Loremaster | teacher and the **only quest giver** (proxy for the others) | never |

- **Elves are not renewable** (owner: fits the lore). Village elves and village wardens are placed once; only the natural wardens at
  the forest edge keep spawning. Healers exist to prevent accidental deaths. Killing a civilian elf costs 6 Harmony.
- Zombies and illagers may hunt elves, and killed elves are not replaced (owner; testers report how it feels). Elves behave
  normally at night. There is no dew lantern (lanterns exist). No carved decor pieces, no books from the Loremaster.
- **One shared voice:** elves have no per-profession voice; the Sindarin lines are in [../SINDARIN_VOICE_EVENTS.md](../SINDARIN_VOICE_EVENTS.md).
- Working agreement for big features (owner): stop after each milestone for the in-game test; show one batch of proposed values (a
  table with reasons, all in one tunable rules file) before it starts; escalate design decisions as options with a recommendation.

## 2. Harmony and Renown
- **Harmony** (volatile): how the forest sees you now. Controls **access and prices**.
- **Renown**: what you did for the elves. **One value for the whole elven society** (owner: keep it simple; "word travels among the
  Galadhrim"), per player, stored on the player, **never lost**. Controls **stock depth**. Ranks **Stranger (0) -> Welcome (1) ->
  Trusted (2) -> Elf-friend (3)** at **3 / 8 / 15 points** (`THRESHOLDS` in `scripts/renown_rules.js`, which holds all values). Points:
  a deed lesson 1, a lore lesson 0, a request 2. Uncapped; the rank stops at Elf-friend. Stored in the player dynamic property
  `tel_lothlorien:renown` (JSON `{ v: 2, points, done, task, offer, queue }`; any other version or junk reads as a fresh state).
- The **final trade of a shop** needs Elf-friend and the Friend band. The full Renown reward is the unlocked trades, nothing more
  (owner).
- Script cannot see trades (no trade event in the API; `.claude/skills/bedrock-modding/references/08-trading.md`), so Renown comes
  only from the Loremaster, never from trading. No engine trader levelling.

| Band | Trading | Loremaster |
|---|---|---|
| Friend | all stock up to your rank, best prices, final trades | all lessons and requests |
| Guest | stock up to your rank, normal prices | all lessons and requests |
| Uneasy | Stranger stock, higher prices | **only the Harmony lesson**; no requests, no Renown |
| Shunned | refused | one hint: "Learn to live in peace with the forest, then return." |
| Hated | refused | turns away silently (wardens shoot on sight) |

## 3. Loremaster: lessons, requests, delivery
Using the Loremaster opens a dialog (`scripts/loremaster.js`); he never trades. A lead or a name tag in hand still works on him. Texts
name no ranks, depth stages or item counts. A village whose Loremaster died has no dialog (other villages work).
- **Lessons are chapters.** The unfinished lessons of the open chapter are listed; chapter N+1 opens when N is complete. **Lore**
  lessons ("I understand") give 0 points and need no task slot. **Deed** lessons and the Harmony lesson give 1 point. Each deed lesson
  has a one-sentence goal line.
- **One task slot** is shared by deed lessons, the Harmony lesson and requests. "Take this task" fills it; while it is full, other
  deed lessons and request offers are hidden. A deed only makes the task **ready** (chat line and soft sound); points are paid at
  **turn-in** ("It is done") at the Loremaster, with no result screen: chat shows the done line, the renown line, the progress line,
  a chapter-opened line and the rank-up line. Deeds done while their lesson is not the task are lost. "Set this aside" pays nothing
  and returns a lesson (its deed must be repeated). Uneasy: the task is kept and paused.
- **Harmony lesson:** ready when Harmony >= `HARMONY_NEEDED` 3 at talk time (a chat nudge fires once when it crosses).

| Ch | Lessons (`LESSONS` in `renown_rules.js`) |
|---|---|
| I | harmony (task); elves, renown (lore); dew, nectar (deed: fill a Bottle of morning dew; bottle nectar) |
| II | depth (lore); lembas, rope (deed: eat wrapped Lembas; hang an elven rope); fireflies (deed: catch a firefly) |
| III | gifts (deed: send a squirrel off with an acorn, needs Friend); white_animals, trades (lore); butterflies (lore, shown only after gifts is finished) |

Chapter I gives 3 points (Welcome), chapter II 6 in all (Trusted at 8 needs 1 request), chapter III deeds 7 (Elf-friend at 15 needs 4
requests). No deferred points for the white animals (owner). Players who had finished chapter III see it reopen with butterflies.
- **Requests** open once chapters I and II are complete, for Friend and Guest only; one at a time, no cooldown, each completable
  **once ever**. Twelve (`REQUESTS`): gardener (5 Mallorn saplings planted inside the forest, 2 morning dew, 16 bone meal), healer
  (4 Athelas, 2 nectar, 4 Elanor + 4 Niphredil), woodwright (32 birch or cherry logs in any mix, 8 string + 8 feathers, 6 iron ingots),
  lamplighter (3 bottles of fireflies, 16 coal or charcoal in any mix, 16 glass). The profession rotates in random permutations of the
  four; the offer is a random not-yet-done request of the next profession. "Not now" keeps the offer; setting a request aside does not
  complete it. Items are taken all-or-nothing from the main inventory. Saplings are remembered cells (`REQUEST_SPOT_CAP` 32) that must
  still hold a sapling or a Mallorn log; one set outside the forest does not count and says so in chat.
- **Delivery:** the Loremaster only gives requests; they are handed to an elf of that profession in any village (Renown is global). The
  offer and Task screen say where such an elf lives (8 compass words, north = -Z, "close by" under `NEARBY_BLOCKS` 8, search
  `SEARCH_RADIUS` 96 in loaded chunks). If none is found, the Loremaster takes the request himself ("Our village has no gardener any
  more, so I ask in their place..."). At the trader a small form shows the request and progress, "Hand over" only when ready; the hover
  prompt "Hand over" shows only while the player's current request is of that profession (player tag `tel_lothlorien_deliver_<profession>`,
  kept by `syncDeliverTag`). A refused (Shunned or Hated) player with a request gets the refusal line first.
- **Files:** `renown_rules.js` (pure), `deeds.js` (hook bus), `renown_game.js` (state, deed listener, sapling watch, Harmony nudge,
  inventory, turn-in feedback), `loremaster.js` (interception, forms, hand-over form, direction line), `fireflies.js`, `dew.js`,
  prompts in `entities/elf.json`, tests `tests/renown.mjs`. Texts: keys `tel_lothlorien.message.lore.*`.
- **Interaction:** `beforeEvents.playerInteractWithEntity` on `tel_lothlorien:elf` cancels and a `system.run` opens the form (lead and name
  tag return early). `elf.json` has a prompt-only "Speak" in the loremaster group and a conditional "Hand over" prompt per trader
  group. The Loremaster's book is one `ActionFormData` with every page (below); `UserBusy` is retried 10 times every 10 ticks; answers apply only within `MAX_DISTANCE` 12 blocks.
  The sapling request listens to `afterEvents.playerPlaceBlock`. Firefly catch: [../mobs/firefly.md](../mobs/firefly.md).
- **Debug** (`/scriptevent tel_lothlorien:renown`): shows the state; `points N`, `reset`, `deed <id>`, `take <lesson id>`, `chapter N`,
  `offer <request id>`; bands via `harmony <value>`. Others: `../DEVELOPMENT.md`.
- **Book look:** the Loremaster's forms open as an illuminated book and a trader's hand-over form as a parchment note (owner's pick
  of four proposals). `tools/make_loremaster_book.py` draws `textures/tel/lothlorien/book/*` and writes
  `lothlorien_rp/ui/server_form.json`; `loremaster.js` adds title markers (`BOOK_TITLE`, `NOTE_TITLE`, invisible formatting codes) and
  `CAP`. Method (title marker picks the layout, shared family marker hides the vanilla form): `.claude/skills/bedrock-scripting/references/guide-books.md`.
  Left page = text (scrolls), right = choices (scroll), close button top right for touch. Friend and guest greetings start with "Mae govannen" in every locale; `CAP` lets the layout cut that prefix into a gold initial
  (one rule for all languages, no per-language splits; no emblem on other screens). Text sits on cream, so form colour codes are dark
  (info `§8`, ready/done `§2`); the two chat lines `lore.saplings.counted` and `lore.chapter.opened` get `§7` / `§f` from
  `renown_game.js`. Icons are game items (teaching = enchanted book, kin task = bundle, lessons = book / book and quill, farewell =
  Nether Star).
- **Reading never closes the book** (owner). One form carries all pages: `page_table()` in `make_loremaster_book.py` is the only list of
  pages and slots; it writes the layout and `scripts/loremaster_pages.js`. A row that leads to a page is a UI-only toggle; an empty text
  hides a slot, so the script only fills what the player may see. Only buttons that change something (take, I understand, done, accept,
  set aside) close the form; the book opens again on the chapter, the task or the main page, with its news on top. One layout copy per
  opening page (`HOMES`, picked by a title code). Because the script sees no page turns, all pages are built at open: the next kin
  request is pulled then, and answers are checked against the live state and Harmony. Tests: `loremaster_book.mjs`.
- **Turning leaf**: each row owns a flip-book overlay that shows while its toggle is selected; first and last frame are empty, so a
  leaf that does not play is invisible. Rows play `item.book.page_turn`; lesson and offer rows the `explain` voice. Untested in game:
  whether the leaf plays again on a row used a second time.

## 4. Gifts and first-join welcome
- The four gifts (cloak, belt, bow with its arrows, phial) cost 32 emeralds each, need Friend and Elf-friend, and are the final trade of
  one profession each. Values, art and mechanics: [../GIFTS.md](../GIFTS.md). Trusted woodwright arrows sell at 1 emerald for 8 (Guest)
  or 10 (Friend); Great Mallorn chests add stacks of 4-8 arrows at weight 6. Arrows are not craftable.
- **Welcome** (`scripts/welcome.js`): the mod has no guide book, so each player gets two chat lines (`tel_lothlorien.message.welcome.title`
  and `.body`; plain directions to the Loremaster, not a riddle; owner's wording) once per player per world, 100 ticks after the first
  spawn, then sets dynamic property `tel_lothlorien:welcomed`. Players of existing worlds get it once too (accepted). Tests
  `tests/welcome.mjs`. Seen [in game].

## 5. Homes and population
- **Every new village gets all five professions** (owner); villages made before the elves existed get none. The Loremaster stands on
  the central tree; healer, gardener, woodwright and lamplighter each on an outer tree of their own. Assignment is made once by the
  village planner; posts, ordering and reserves are in [../mobs/elves.md](../mobs/elves.md) "Village placement".
- **Home buildings** (owner: "the hybrid homes approach, planner picking professions and decorations from a pool"): homes are
  prefabricated jigsaw pieces, each carrying one elf post; the planner assigns professions (it guarantees all five, which jigsaw alone
  cannot) and furnishes each home with a profession decoration picked from a pool. Bare tree posts remain the fallback. Decks may change
  when buildings are added, so site and post selection derive from the actual pieces and the simulator re-checks after any deck change.
  `homeSite` recomputes the free k x k deck square from live blocks (deck cell y = post y - 1; open deck = planks, 3 air above); sites
  are 3..7 wide (`HOME_MAX` 7). Furnishing: [VILLAGE_HOMES.md](../VILLAGE_HOMES.md); village look: [village_style.md](village_style.md).

## 6. Open
- A reward or purpose for requests after full Renown (all 12 requests done, Elf-friend reached).
- Rank names are gender-marked in some locales (Přítel elfů, Amigo de los elfos); a neutral wording needs a native reviewer.
- What elves do at night (gathering, lamplighter at dusk): decided no change.
