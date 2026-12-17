# Flora density against vanilla biomes

Static analysis of the pack JSON against the vanilla reference (`reference/vanilla/current`, definitions up to 1.26.50): expected
placement **attempts per 16x16 chunk**, before rejection. Not successfully placed plants, not ground coverage; nothing was
measured in generated worlds (no equal-area plot counts per biome exist). How the plants are built: `FLORA_BLOCKS.md`; world
generation: `WORLDGEN.md`.

## Placement rules and owner decisions

- `single_block_feature` uses `enforce_placement_rules: true`, so each plant's `placement_filter` decides where it stands.
- Each flower has a **sparse baseline everywhere** (`*_sparse_feature_rules`) plus a **noise zone** (`*_patch_feature_rules`, iterations
  from `query.noise(...)`). Noise thresholds are very steep (general lesson: `bedrock-worldgen` `references/06-biomes.md`): do
  not raise a zone rule above about 0.4 without a baseline. The four zones are independent noise fields:

| Plant | Zone noise (divisor, threshold) | Zone rule | Patch scatter | Sparse baseline |
| --- | --- | --- | --- | --- |
| Elanor | 120, > 0.4 | 2 iterations | 4 tries, gaussian +-2 | 3 tries, chance 1/3 |
| Niphredil | 100, > 0.35 | 2 iterations | 4 tries, +-2 | 3 tries, 1/5 |
| Athelas | 90, > 0.3 | 1 iteration, chance 2/3 | 8 tries, +-3 | 4 tries, 1/7 |
| Western corn | 110, > 0.4 | 1 iteration, chance 1/2 | 7 tries, +-2 | 3 tries, 1/14 |
| Golden fern | none | 1 iteration, chance 1/2 | 10 tries, +-4 | none (always on) |

- Golden fern was cut back to this after the owner found it too much. Plain fern 22 tries and extra short grass 60 tries (gaussian
  +-5 / +-6) are one iteration per chunk; vanilla fern and `short_grass` rules still add ground cover.
- The decorative two-block wild flowers (rose bush, peony, lilac) never worked natively and were removed (owner); "Elven roses"
  as our own plant is an idea only.
- Each plant's `single_block_feature` picks its off-centre spot from nine equally weighted entries of one `places_block` list
  (`tools/make_flower_spots.py`); the attempts below are unchanged.

## Lothlorien ground plants (attempts per chunk)

| Plant | Baseline | Extra where its zone is active |
| --- | ---: | ---: |
| Custom extra short grass | 60 | 0 |
| Inherited vanilla grass scatter (nonlegacy generation) | 32 | 0 |
| Plain fern | 22 | 0 |
| Golden fern | 5 (10 x 1/2) | 0 |
| Elanor | 1 (3 x 1/3) | 8 (2 x 4) |
| Niphredil | 0.6 (3 x 1/5) | 8 (2 x 4) |
| Athelas | 0.5714 (4 x 1/7) | 5.3333 (8 x 2/3) |
| Western corn | 0.2143 (3 x 1/14) | 3.5 (7 x 1/2) |
| Total | 121.39 | up to 24.83 |

- Outside all zones 121.39, at most 146.22 where every zone is active; the biome-wide mean lies between (area fractions of the
  zones are unknown). Flower, herb and corn attempts alone: 2.39 baseline, 27.22 with every zone active.
- The biome also inherits the vanilla generic flower scatter (64 tries x chance 1/32 = 2 per chunk): totals 123.39 to 148.22. Rare
  mushrooms, pumpkins, reeds and waterside firefly bushes are not counted.
- Sources: `lothlorien_bp/feature_rules/*` and `features/*`; vanilla `vanilla_1.21.60` `overworld_after_surface_tall_grass_feature_rules`
  and `scatter_tall_grass_feature` (32 tries; the 1.18.0 file had 90), `overworld_after_surface_flowers_feature_rules`,
  `scatter_overworld_flower_feature`.

## Comparable vanilla biomes

| Biome | Flower attempts per chunk | Grass and other foliage |
| --- | ---: | --- |
| Forest | 2 (generic) | engine-defined legacy forest foliage; bush scatter also eligible |
| Birch forest, old-growth birch (`birch_forest_mutated`) | 96 wildflower + 2 generic | same |
| Flower forest | 144 | 32 generic grass in nonlegacy generation plus engine-defined flower-forest foliage |

- Wildflowers 3 x 1/2 x 64 = 96; flower forest 3 x 1/2 x 96 = 144; generic 1/32 x 64 = 2. The birch wildflower filter requires
  birch + forest and excludes hills but not mutated; old birch has `overworld_generation`, which the generic flower rule accepts.
- Forest and birch tags exclude the modern generic grass rule and call `minecraft:legacy:forest_foliage_feature` instead (flower
  forest: `legacy:flower_forest_foliage_feature`). These engine routines expose no counts, and one rule iteration does not mean
  one plant: **no exact forest/birch density ratio can be derived from the files.**
- Sources: `vanilla_1.26.50/biomes`; `vanilla_1.21.70` `birch_forest_before_surface_wildflowers_feature_rules` and
  `scatter_birch_forest_wildflowers_feature`; `vanilla_1.21.60` `flower_forest_after_surface_flowers_feature_rules` and
  `scatter_flower_forest_flower_feature`; `vanilla_1.18.0` `forest_first_foliage_feature` and `flower_forest_first_foliage_feature`.

## Tree-associated ground cover

- Lothlorien schedules 5 tree attempts per chunk (`select_mallorn_tree_with_litter_feature`, an aggregate with `early_out:
  first_failure`): tree, then blossoms (5 tries), leaf carpet (90 tries), then nectar blooms (8 tries, elevated; not ground flora).
  If every child succeeds that is 25 blossom, 450 leaf-carpet and 40 nectar-bloom attempts per chunk; the real number is far lower
  because a failed tree stops its aggregate.
- Vanilla `scatter_leaf_litter_feature` (`vanilla_1.21.70`) has 96 attempts per invocation against our 90 (about 94 %), footprint
  gaussian +-4 against our +-5. A per-chunk ratio needs vanilla tree frequency and wrapper conditions. Segmented cover states make
  occupied-block counts differ from visible coverage.

## Interpretation

Most of the ground-plant budget is grass and ferns (119 attempts per chunk with the inherited grass). The custom flowers, herbs and
corn are much rarer than the explicit wildflower scatters of flower and birch forests. The tree-associated carpet is a separate
large budget and can dominate what the eye sees. Attempts alone do not show whether the forest floor is denser or sparser than
vanilla's.
