# Tags and families: decisions

The inventory itself is in the pack files (`blocks/*.json` root `minecraft:tags`, `entities/*.json` `minecraft:type_family`, `items/*.json` item tags; `.claude/skills/bedrock-blocks/scripts/tag_inventory.js` lists block tags). This sheet keeps what was decided and why. A tag is a classification, never a harvest gate (`HARVEST.md`); a reasoned omission is a valid answer.

## Block tags

- **Wood set:** `wood`, `minecraft:is_axe_item_destructible`; logs add `log`; fences and gates add `minecraft:has_fence_connections`; trapdoors add `trapdoors` and `one_way_collidable`. Leaves carry `minecraft:is_hoe_item_destructible`, shears-destructible and **both** `leaves` and `minecraft:leaves`: local tree `may_replace` predicates still query the bare spelling, current vanilla trees the namespaced one. Leaf carpet stays a thin cover, not leaves, and has no tags.
- **Flowers:** Elanor, Niphredil, Athelas, golden fern, nectar bloom and Mallorn blossom carry the custom `tel_lothlorien:flower` (owner-approved membership). Potting and composting are separate components. No invented vanilla flower tag.
- **Western Corn** carries `minecraft:crop` (classification only; no change to growth, farming or harvesting).
- **Deliberately untagged:** firefly jar, leaf carpet, `phial_light`, `chrysalis`, saplings (`[]`); lanterns, chandelier and star canopy carry only the pickaxe tag, ropes only the axe tag, golden fern the shears tag. Tags are root components; no permutation overrides them.

## Entity families

- Animals keep their own family plus `mob` (`tel_lothlorien_deer`, `tel_lothlorien_swan`, ...): no blanket `animal` family and no vanilla prey families (`rabbit`, `chicken`).
- **Butterfly and firefly** add `arthropod` (owner: arthropod filters and Bane damage; the damage effect is untested).
- **Civilian elves** are `tel_lothlorien_elf`, `wandering_trader`, `mob`: `wandering_trader` is owner-approved so ordinary zombie and illager targeting includes them while skeleton targeting stays absent (`parity/CREATURES.md`).
- **Elf posts:** the base carries no family; each role group sets `tel_lothlorien_elf_post`, `elf_post_<role>` and `inanimate`. Queries use exact ids and the unassigned-post fallback; a regression test asserts the group-owned families. A base family was proposed and rejected: no consumer.
- **Wardens** are `tel_lothlorien_warden`, `irongolem`, `mob`, `magmacube` (the `irongolem` family is intentional; see `mobs/elven_warden.md`). The arrow is `projectile`, `arrow`; boats `boat`, `inanimate`; helpers (`guide_beacon`, `loop_marker`, `rail_mender`) `inanimate` with an own family; the two place-sound helpers `tel_lothlorien_place_sound`, `inanimate`.

## Item tags

- Chandelier recipe: the custom **item** tag `tel_lothlorien:elven_lantern` belongs exactly to the silver and the golden (heartwood) lantern item. Four recipe slots match it independently, so any mixture works; no tag on jars, chandeliers, blocks or vanilla lanterns. Generator and post-pass agree with the regression membership.
- Wood recipe tags stay item tags, separate from block tags: planks `minecraft:planks`, slabs `minecraft:wooden_slabs`, logs and stripped forms `minecraft:logs`, `minecraft:logs_that_burn`. Food: `minecraft:is_food` on Lembas and the venison and swan meats, plus `minecraft:is_meat` on venison and swan (swan is edible poultry with the venison policy).

## Runtime player tags (Harmony bands)

A player carries exactly one band tag, except Guest, who carries none: `tel_lothlorien_friend`, `tel_lothlorien_uneasy`, `tel_lothlorien_shunned`, `tel_lothlorien_hated` (`BAND_TAGS` in `harmony.js`). They are player tags, not families or item/block tags. Authority: the persisted `tel_lothlorien:harmony` state and its cached band. Producer: `harmony_game.js` `update`, which adds the current band's tag and removes the others whenever a debug, deed, death or recovery update changes the band; the first one-second tick after a join or world load checks all four once (stale-tag repair); leave handling drops the cache. No per-second `hasTag`, no new timer or world scan.

Consumers: wardens read `tel_lothlorien_hated` (`nearest_attackable_target`); the wildlife flight goals (deer, white deer, swan, squirrel, unicorn) read all four on `subject: other`; the unicorn's Elanor lure and no-flight exemption read `tel_lothlorien_friend`. Other runtime tags: `tel_lothlorien_elf_foe` (a player who fought elves; wardens read it, `elven_warden_rules.js`) and `tel_lothlorien_trade_pass` (elf trading, `trade_rules.js`). No mob family or Harmony scoring changes. Per-player filtering is native; the open check with a second player is in `TODO.md`.
