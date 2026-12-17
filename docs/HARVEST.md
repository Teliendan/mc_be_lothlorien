# Harvest and loot rules

Native loot JSON plus offline regression tests. Leaf loot needs engine 1.26.50 (`not` conditions). Offline tests prove our JSON semantics, not the engine's execution of loot predicates: **untested in game** (leaf rates and Fortune need large samples). Trees and leaf decay: `MALLORN_TREES.md`. Drops of each mob: the mob sheets.

**Standing rule (owner):** an inefficient tool makes mining slower; it never silently prevents collection. A collection restriction needs an explicitly approved rule. Every item entry ends with `set_count` (where it applies) then native `explosion_decay` (no probability argument), so explosions keep the engine's own context and gamerules; no scripted blast.

## Table

| Block | Tool, collection | Drop | Fortune / Silk Touch | Test |
|---|---|---|---|---|
| Ordinary Mallorn leaves | shears or Silk Touch (also enchanted shears) | exactly 1 leaf block, both auxiliary pools suppressed | Silk Touch = leaf; Fortune raises the auxiliaries | `leaf_harvest.mjs` |
| Ordinary leaves, any other tool, hand, command decay | cannot collect the block | independent 2 % (1-2 sticks) and 2 % (1 Mallorn acorn); both can drop together | Fortune table below | `leaf_harvest.mjs` |
| Golden Mallorn leaves | any tool, unconditional self-drop, no decay | itself; sticks at the ordinary rate except with shears or Silk Touch; no acorns | same stick pools and gates | `leaf_harvest.mjs` |
| Nectar bloom (all 4 stages) | shears or Silk Touch | itself (two exclusive self-item pools: shears; Silk Touch and not shears) | none | `ordinary_harvest.mjs` |
| Chrysalis (all stages) | hand or any tool, instant mining; players move it | itself (native default self-drop, no loot file; also on support loss, piston, water, explosion) | none | `chrysalis.mjs` |
| Star canopy | any tool or hand; the pickaxe is the efficient tool (`minecraft:is_pickaxe_item_destructible`, mining 3.5, blast resistance 6, as deepslate tiles) | one tile, unconditional self-item | none | `star_canopy_harvest.mjs` |
| Golden fern | hand, shears or any tool; instant mining | exactly one golden fern; no wheat seeds | no Fortune bonus | `golden_fern_harvest.mjs` |
| Western corn, young (growth 0-6) | any | 0 grain, exactly 1 seed | none | `western_corn_harvest.mjs` |
| Western corn, mature | any | exactly 1 grain; seeds Binomial(3 + Fortune, 8/15) | Fortune adds seed trials; Silk Touch no effect | `western_corn_harvest.mjs` |
| Elven rope | hand or any tool | the broken piece's native loot is one rope (`loot_tables/tel/lothlorien/blocks/elven_rope.json`); the script drops the rest of the connected rope as stacks (`TECHNICAL_NOTES.md` "Elven rope") | none | `rope_lifecycle.mjs` |
| All other ordinary blocks | none: native default or explicit self-drops | self | none | `ordinary_harvest.mjs` |

`match_tool` remains only in nectar bloom, ordinary leaves, golden leaves (sticks), golden fern and mature corn. `ordinary_harvest.mjs` follows every ordinary loot route (permutations, nested tables) and rejects tool or player-only conditions; it excludes those reviewed rules. `star_canopy_harvest.mjs` also guards pickaxe efficiency and that no canopy script intercepts the break (an earlier scripted collection gate was removed). `make_nectar_bloom.py` reproduces the nectar bloom loot without changing art. Deer antler and firefly jar use their native default self-drop with no gate.

## Leaves

Counterpart: oak leaves. No apple or vanilla sapling is added: the acorn belongs to the mod's planting, food and white-deer loop. Positive Silk Touch uses `match_tool` with `range_min: 1`; negative gates negate it with `operator: "not"` (an absent enchantment is not tested as level zero). The self-drop pools are mutually exclusive, so enchanted shears never duplicate. Both leaf variants have same-id block items (30 % composting), furnace-to-litter recipes and chest access; ordinary decay bridges vanilla and golden leaves to supported wood with reach 10 and player persistence (`parity/BLOCKS_ITEMS.md`).

Generator: `tools/make_mallorn_leaves.py --loot-only` rewrites only the ordinary and golden leaf tables; `--print-loot` and `--print-golden-loot` print without writing; normal texture generation never touches loot. `tests/leaf_harvest.mjs` compares generated and committed JSON, tool and decay contexts, independent auxiliary expectations and decay placement, and deliberately breaks rules to prove the assertions bite.

### Rarity and Fortune (owner: keep the custom acorn rarity and add Fortune)

Values come from the Minecraft Wiki ([Fortune](https://minecraft.wiki/w/Fortune?oldid=3821973#Tabulated_probabilities), [Leaves](https://minecraft.wiki/w/Leaves?oldid=3810011#Breaking); no separate Bedrock leaf rows): documented, not measured in the engine. The base stick event (1 in 50, count 1-2) matches PocketMine's source (not proof of Mojang's engine); the owner authorised this correction from an earlier 5 %. The installed vanilla reference has no ordinary leaf loot table, so nothing is copyable.

| Event | No Fortune | I | II | III |
| --- | ---: | ---: | ---: | ---: |
| Oak sapling reference | 5 % | 6.25 % | 8.333...% | 10 % |
| One custom acorn | 2 % | 2.5 % | 3.333...% | 4 % |
| 1-2 sticks | 2 % | 2.222...% | 2.5 % | 3.333...% |

Acorns use 2/5 of each oak-sapling chance (the same relative boost, 60 % rarer per leaf): the mod's balance recipe, not a native table. Fortune raises the event probability, never the acorn count. Fortune IV and above: sticks follow the wiki's command-only 10 % column; acorns plateau at 4 % from III. Disjoint enchantment ranges prevent stacking pools; no tool, or missing or zero Fortune, uses the base chance through a negated positive test.

## Western corn

Counterpart: wheat, keeping the custom seed and grain items (Lembas, deer) and the deliberately faster growth and lower-light tolerance. The first yield (uniform 1-2 grain, 1-3 seeds, no Fortune) had no approved exception and was replaced.

| Crop | Grain | Seeds |
| --- | --- | --- |
| Young, growth 0-6 | 0 | exactly 1 |
| Mature, no Fortune | exactly 1 | Binomial(3, 8/15), 0-3, mean 1.6 |
| Mature, Fortune I | exactly 1 | Binomial(4, 8/15), mean 2.1333 |
| Mature, Fortune II | exactly 1 | Binomial(5, 8/15), mean 2.6667 |
| Mature, Fortune III | exactly 1 | Binomial(6, 8/15), mean 3.2 |

Hand, ordinary tools, Silk Touch and tool-less removal use the baseline; levels above III keep the III recipe. The crop item itself is never a self-drop. `tools/western_corn_loot.py --write` regenerates both tables from `random_chance`, `match_tool` enchantment ranges, `set_count` and `explosion_decay` (`--print-loot` prints); each Bernoulli trial is its own one-roll pool, because one gate around a multi-roll pool would correlate the trials. `configure_support.py` restores both recipes after block regeneration. `western_corn_harvest.mjs` checks the full distributions, routing, grain independence, decay order and generator parity.

Evidence: installed vanilla has wheat seed placement but no readable wheat harvest table (absence is not zero drops); the Fortune wiki page ("Wheat and beetroot / Bedrock Edition") gives three trials at 8/15, no guaranteed extra seed, one trial per Fortune level (its Java section uses 4/7 plus a seed: do not copy); the Wheat wiki page: a mature crop gives one wheat, Fortune affects seeds only, a young one gives one seed.

## Golden fern

Owner: a flower-like collectible (hand, shears or any tool, one fern, no Fortune, no seeds); it replaced the earlier vanilla-fern shears and wheat-seed recipe. Explosions may destroy the drop; tool-less support, water and piston removals have no excluding predicate. Placement, potting, composting, support and fire policy are unchanged; the shears speed tag is a material label, not a gate. Block and item carry `tel_lothlorien:flower` with Elanor, Niphredil, Athelas, nectar bloom and Mallorn blossom (a custom filter group, no vanilla pollination). `python -B tools/golden_fern_loot.py --write` regenerates the table (`--print-loot` prints); the support post-pass uses the same recipe.
