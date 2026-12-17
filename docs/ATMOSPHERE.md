# Lothlórien atmosphere: sky, fog, light and grading

Owner-accepted after in-game looks. The first, subtler pass was rejected; a later pass was toned down on the owner's word "still
visible, but less aggressive" (accepted in game). Client visuals only: an already generated biome shows them, no new world is
needed. These values are the current state.

## Biome look (`lothlorien_rp/biomes/lothlorien.client_biome.json`)

- **Standard graphics**: a pale, slightly warm sky (`#C3C6C0`) and a pale gold air fog (`#EAD2A0`, `lothlorien_rp/fogs/lothlorien_fog_setting.json`)
  starting at 50 % of render distance (`fog_start` 0.5, `fog_end` 1.0). It is a distance haze, not local light or sunbeams, and
  fixed through day and night.
- **Vibrant Visuals**: `lighting/golden_grove_lighting.json` gives daylight a golden noon sun (255, 211, 163: halfway between the
  first version's 255, 195, 112 and vanilla's 255, 227, 215; morning and evening colours unchanged), normal brightness and a cool
  silver-blue moon. `color_grading/golden_grove_grading.json` is a 5600 K warm grade (vanilla 6500 K, its warm biomes 4800 K) with
  saturation 1.08; it also affects night, so watch that it does not overwhelm the blue moonlight. Biome settings blend at the
  boundary.
- If you revisit the look, compare noon and night with Vibrant Visuals on and off; the owner's acceptance did not name a graphics
  mode or time of day.
- Schema basis: Microsoft Learn Vibrant Visuals pages "Biome Customization" and "Light Sources" (per-biome lighting identifiers,
  smooth transitions); the look itself is judged in game.

## Coloured block light (Vibrant Visuals)

`lothlorien_rp/local_lighting/local_lighting.json` (format 1.21.120). Without Vibrant Visuals nothing changes; light levels and mob
spawning stay the same. Four colours only (Microsoft advises few). Type rules: `bedrock-blocks` `references/block-visuals.md`.

| Block | Type | Colour | Why |
| --- | --- | --- | --- |
| Elven Lantern (both woods), Elven Chandelier | `point_light` (highlights, moving shadows; costs more) | `#CE8133` | the vanilla lantern's documented colour |
| Firefly Jar | `static_light` (colour only) | `#F0E08A` | warm firefly yellow. The jar texture's own glow `#C8F03C` looked too green in a village beside the yellow fireflies (owner, in game) |
| Star Canopy | `static_light` | `#CED8EE` | its most common bright star texel |
| Phial light (`phial_light`) | `static_light` | `#F2FFFF` | the most common light texel of the Phial icon |

- **Great Mallorn sprout** (light 3): no colour entry, so a faint standard-colour glow. Owner decision, recorded in
  `block_materials.json`.
- **Village hidden lights** (`minecraft:light_block_*`) get no colour either: `VILLAGES.md`.
- A point light shines from the block's centre, 8 of 16 units up, and the models do not avoid it: the lantern's centre lies inside
  the glowing pane column (2-9), one unit under the roof plates (9-12), so light leaves sideways and down and the four corner
  posts may draw bars (standing and hanging share the model; no wall version); the chandelier's centre lies on the lower face of
  the metal cap above the middle light (glow 2-8, cap 8-9), so cap and antler arms may shadow it and its five lights act as one.
- **Open (tablet)**: villages hold many lanterns, so the frame rate with Vibrant Visuals on the weakest device is the question.
  Fallback: change the three `point_light` entries to `static_light`; the colour stays.

## Falling leaves

`particles/falling_leaf.json` (a 40x8 sheet of five sprites picked by Molang; art in `GRAPHICS_TASKS.md`), spawned by `fallLeaves`
in `scripts/main.js` every 12 ticks (`LEAF_INTERVAL_TICKS`) per player in the biome: one random column within 14 blocks
(`LEAF_RADIUS`) is checked, `leaf_fall.js` walks down to the first leaf with open air below. Sparse by design; the owner liked
the single falling leaf.
