# Lothlórien atmosphere

**Accepted by the owner on 2026-10-03** after an in-game look; the first, subtler pass was rejected. **Toned down 2026-12-15** (owner: "still visible, but less aggressive"; option A, values below; accepted in game 2026-12-15, 1.26.70). Pack verification passed on the 1.26.52 workspace. Commit: `Golden Lothlorien atmosphere`.

- Standard graphics: the client biome uses a pale, slightly warm sky (`#C3C6C0`) and a pale gold air fog (`#EAD2A0`, before 2026-12-15 `#F3CC83`) starting at 50% of render distance (before: 40%). This is a distance haze, not local light or visible sunbeams. It is fixed through the day and night.
- Vibrant Visuals: `lothlorien_rp/lighting/golden_grove_lighting.json` gives daylight a golden noon sun (255, 211, 163, halfway between the first version's 255, 195, 112 and vanilla's 255, 227, 215; the morning and evening colours are unchanged), while keeping normal brightness and a cool silver-blue moon. `lothlorien_rp/color_grading/golden_grove_grading.json` adds a 5600 K warm grade (before 2026-12-15: 5000 K; vanilla 6500 K, its warm biomes 4800 K) and slightly more saturation. The grade also affects night, so check whether it overwhelms the blue moonlight. Biome settings should blend at the boundary.
- Falling leaves and sounds were not changed in this pass.

The owner's acceptance covers the overall look; the response did not specify graphics mode or time of day. If revisiting the effect, compare noon and night with Vibrant Visuals both on and off. These are client visuals, so an already generated biome should show them; no new world is needed for this change.

Schema basis: installed vanilla 1.21.90 `lighting/global.json`; Microsoft Learn, [Biome Customization](https://learn.microsoft.com/en-us/minecraft/creator/documents/vibrantvisuals/biomecustomization) and [Light Sources](https://learn.microsoft.com/en-us/minecraft/creator/documents/vibrantvisuals/lightingcustomization). Those describe per-biome lighting identifiers and smooth biome transitions; the exact appearance is judged by the owner in game.

## Falling leaves

`rp/particles/falling_leaf.json` spawned by `fallLeaves` in `main.js` every 12 ticks per player inside the biome in a random column within 14 blocks (`leaf_fall.js` walks down to the
first leaf with open air below); sparse by design; the texture is a 40x8 sheet picked by Molang (`tools/make_falling_leaf.py`). Rendering status unverified.
