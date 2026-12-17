# Elven village look: style guide

The rules village pieces, dressing and furnishing are judged by; accepted by the owner [in game]. Code comments cite the section numbers: keep them.
Related: `lothlorien_jigsaw_settlement.md`, `village_central.md`, `../VILLAGE_HOMES.md`, `elven_inhabitants.md` section 5.
Brief (owner): "the gem of our mod, so people see it and wonder": magical, immortal elves; existing blocks only; hidden light blocks and magic water in the trees allowed; the ground under the village is living forest, no built structures (one exception, owner: the harbour of a central tree in a lake, `VILLAGES.md`).

## 0. Owner decisions that bind every element

- **Nothing visible floats** (principle 10, rule 8). **Water always has a visible container**, the spring included (7.3). **Richer decoration** than the first mockups: more banners (also on trunks), furniture, pots (7.10; principle 6).
- Decks and bridges stay clean (no leaf drifts on paths); posts are whole logs from the deck up, never a log on a fence; fences link to log posts.
- **Banners:** the original watch banner is the main one, its light-blue and white variants are complementary; rim flags are standing banners on fence posts; up to one more per tree, 3-4 on the Hall; standing banners need two free cells above, never at outer corners.
- **Seats are cushions, never stair benches** (stairs link to rails and can be unreachable); under a slab seat roof two adjacent cushions face the view; seat roofs are fence posts to +3 with two top slabs; no jar between a cushion and its view; no lantern beside a fence.
- Stair rails run the whole way up; nothing hangs over a walk lane below +3.
- **Pots:** flower pots (mostly planted, about 1 in 5 empty) on rails; decorated pots only on the floor; a bridge pot stands beside a lamp post, bridge lamp posts in left-right pairs. About a quarter of flowers are pretty vanilla ones.
- **Spawning:** the biome has no hostile spawn rules (`../WORLDGEN.md`), so ground and roots need no light; but branch tops near decks and in crowns must not be dark, so a stray mob (a zombie met in a `/place`d village) cannot drop onto a deck.
- Count real lamps before hidden-light gap fill; lag matters in a loaded village, a slow first build is acceptable.

## 1. The idea

Caras Galadhon is grown *with* the trees, not built *on* them: branches bend down to roof a talan or rise to carry a lamp, the trunk is every home's back wall. Silver wood, gold and green leaves, light like stars in the branches.
Nothing boxy, heavy or closed. A visitor should feel **open space, quiet order, and light that belongs to the trees rather than to lamps**.

## 2. Principles

1. **Grown, not built.** Roofs, arches and lamp arms start at a trunk or branch; supports are logs/branches, never stacked planks.
2. **Open and light.** No solid plank walls; enclosure is a *screen* (open trapdoors on edge, a 1-high leaf hedge, hanging moss). Sight lines stay open at +2.
3. **Silver body, gold and green accents:** about 60 % silver wood, 30 % leaves, 10 % accents (heartwood gold, white, pale blue, leaf green). **No** red, orange, purple, black iron, cobblestone, bricks, terracotta, copper or vanilla lanterns.
4. **Every thing has a reason** (a lamp lights a path, door, seat or landmark; furniture belongs to a person); if it cannot be said in one line, leave it out.
5. **Curves over corners:** outlines in steps of 2, low dome roofs, stepped eaves; break every run of one block type longer than 5.
6. **Rich at the nodes, clear on the paths:** trunk foot, bridgeheads, homes, rim corners and lookouts look lived in; connector-to-ring paths and the ring stay clear (minimum: 7.10).
7. **Light is art; safety is invisible** (hidden `minecraft:light_block_*`).
8. **Each tree has a face** (section 6). 9. **The ground belongs to the forest** (7.8).
10. **Nothing floats.** Every visible block stands on a block, hangs from one above (lanterns, moss, vines, rope, chains) or is fixed to a wall or trunk beside it. Leaves carry only chains and our own lamps and ropes on a leaf blob a branch holds;
    glow berries, spore blossoms, pale hanging moss and vanilla lanterns need wood or planks above (Mallorn leaves give vanilla blocks no support; `NEEDS_FACE`, `village_checks.mjs`). Water is held on all sides and below.

## 3. Palette (anything else needs a reason)

- **Structure:** Mallorn planks, slab, stairs, log, wood, stripped log/wood, `mallorn_fence` (THE rail), gate, trapdoor. **Gold accent:** `mallorn_heartwood_*` (trim, inlays, workbench tops; never a whole surface).
- **Foliage:** `mallorn_leaves`, `mallorn_golden_leaves` (crown tips, ridges, central tree), `mallorn_leaf_carpet`, `mallorn_blossom`; mod flora (`elanor`, `niphredil`, `athelas`, `golden_fern`, `nectar_bloom`).
- **Vanilla flora:** hanging moss, leaf litter, wildflowers, `firefly_bush`, `moss_carpet`, azalea, ferns, lily of the valley, glow berries; `spore_blossom` on the central tree only.
- **Light:** `elven_lantern` (silver), `elven_lantern_heartwood` (gold), `elven_chandelier`, `firefly_jar`, froglights (only *inside* leaf blobs), glow berries, `end_rod` (spires on the highest points only); hidden `light_block_<n>`.
- **Cloth and goods:** banners, carpets, native cushions, beds, `elven_rope`, pots, barrels, shelves and the profession blocks of 6. **Water** contained (7.3); no stone (`calcite` only as a basin lip if wood cannot hold the shape).

## 4. Heights (deck surface = 0)

0 deck. +1 rails, cushions, planters, furniture tops. +2 eye level: keep open. +3 lowest ceiling, lintels. +4 roof eaves, hanging lamps. +5 roof ridge (golden leaves).
**Nothing above +5 on a deck** (the crown box starts at +6; a tower's upper deck is +8, so a home on a lower tower deck is also capped at +5).

## 5. Lighting

- **Hidden layer (safety):** `light_block_<n>` in air cells nobody walks through: +3 over the deck where it is not stair or walk headroom, in leaf-roof cavities, under decks. Target **light >= 8 on every walk cell**. They are walk- and light-transparent (checkers treat them as air).
  Real emitters count first; hidden blocks fill only the gaps.
- **Visible layer (art),** placed by design, never by the greedy:
  - *Hanging lamps* under branches, eaves and home roofs, on a cord 1-3 long (`minecraft:waxed_oxidized_copper_chain`: green, waxed; iron chains are out) or directly under a block. Silver on paths, gold at homes and the central tree.
    Branch-arm lamps: the arm leaves the trunk 1-2 blocks higher, lantern bottom at +3; rib-tip lanterns stay on the rib.
  - *Lamp posts* at bridgeheads: the outer rail post of each bridge end is 2 fences + a lantern (a "gate"), not every rail post. *Floor glow:* firefly jars, glow berries, `firefly_bush`.
  - *Crown stars:* `lothlorien_jigsaw_settlement.md`. *Hall:* one chandelier (`village_central.md`).
- **Budget:** visible lamps per tree deck 3-6 (central 8-12); a night render shows pools of warm light with soft darkness between.

## 6. Each tree has a face

| Tree | Signature (seen from a bridge) | Furnishing set |
|---|---|---|
| Central (Loremaster, Court) | biggest trunk, golden crown with the most stars, the stream, banners | reading circle |
| Healer | white and silver: white banner, white candles, a basin of clear water | cauldron, brewing stand, herb planters, white bed |
| Gardener | overflowing green: flowering azalea, a leaf arbour, rim planters | composter, planters, watering vessel |
| Woodwright | gold heartwood: a heartwood workbench, stripped-log stack, rope coils | fletching table, barrels, log stack |
| Lamplighter | the brightest home: a *lantern bough* hung with lamps of all three colours | firefly jars, lanterns, chandelier |

A warden tree that is also a home carries both. Layouts: `../VILLAGE_HOMES.md`.

## 7. Elements

### 7.1 The Court: central tree
- **Court (+16):** the rope arrives; the widest deck; heartwood ring round the trunk; a basin fed by 7.3; the Loremaster's reading circle on the west rim; four bridgeheads with lamp posts; banners on the trunk facing the rope.
- **Hall (+24):** spiral stair; an open pavilion of slender stripped-log posts under a low leaf dome, a chandelier, cushions, the **spring**, one lookout bay. **Crown:** golden leaves, stars, a `spore_blossom` or two. Why: the heart of a Galadhrim city is the high hall on the greatest tree: one obvious summit.

### 7.2 The home (talan house)
- **Shape:** a pavilion against the trunk on the home site (5x5..7x7; a 3x3/4x4 site gets the *open variant*: no roof, a screen, a lamp from a bent branch). Floor = deck, back = trunk, two or three stripped-log posts (3 high) at the outer corners.
  Roof: `mallorn_wood` branches from the trunk at +4 to the posts, a low leaf dome to +5 with golden leaves on the ridge, upside-down stair eaves.
- **Screen** on the outer rim side: open trapdoors between posts or a 1-high leaf hedge; a 3-wide opening toward the deck centre is the door (no door block); some homes have no screen (owner allows).
- **Inside:** a lamp at +3, a sleeping place (cushions on carpet, or a bed in 1 of 3 homes), the profession set (6).
- **Never** in a connector corridor, the stair ring, the walk ring or the 3-wide path between two connectors.

### 7.3 Water
- **Spring:** a *vessel in the trunk*: a source in a niche cut 1 deep at the Hall, trunk wood on three sides and below, a heartwood lip in front, a carved hood (upside-down stair or slab) above. It leaves over the lip and falls through a 1x1 railed hole into the Court basin; the column never crosses the stair or a walk path.
- **Basins are raised vessels:** water surface at deck +1 inside a one-block rim (stripped wood, inward heartwood stairs or a slab ring) at least as high as the water, on planks; lily pads and one `sea_pickle` in larger ones; never in a walk path; the rim is a seat edge.
- **Stair basin (one block):** a source with four `mallorn_stairs` round it (backs against the water, bottom half) on deck planks, a lily pad on half of them; about one node or tower in three. `waterCheck` rejects a stair beside a source whose steps face the water or that is upside down.
- **Rule:** every source has a non-water, non-air block on each side and below; the only flowing water is the stream column. A static flow check (down first, else spread up to 7) proves all water stays in its vessel or column.

### 7.4 Bridges
Straight slab arches plus lamp posts at both bridgeheads, moss and glow berries under the arch belly (every 3-4 cells, not on the shortest), leaf carpet in the end rail corners. Bridges >= 11 get a **gate arch** at the crown: two rail posts to +3, a heartwood slab lintel at +4 with a leaf crest,
two lanterns over the rail lines (never over the walk middle; headroom >= 2).

### 7.5 Balconies and lookouts
- **Balcony (on its pillar):** a "seat of song": two stairs facing outward under a leaf arbour, a firefly jar, a hanging lamp, a planter.
- **Lookout** (`lookout_01`, 11 x 11): seat bay with roof, flag, jar and two flower beds in the corner pockets; the near arbour post is a stripped log with the flag on its inner side, the far post stays a fence. The highest lookout gets an `end_rod` star-spire. A cushion actor cannot be turned: "facing the view" is by position only.
- **Tower lookout bays:** the upper deck of every tower fills one outer corner: rails, two cushions, a seat roof (posts to +3, top slabs), a jar, a flag pole; the rest stays keep-clear.

### 7.6 Deck dressing
- **Trunk ring:** heartwood planks in the deck round every trunk. **Leaf drifts:** leaf carpet and litter in rail corners and at trunk feet, never on a stair tread.
- **Planters:** grass/moss framed by trapdoors and planted, at the rim between rails.
- **Trunk dressing:** 1-2 wall banners per trunk (top cell at +4, facing the main approach), moss high on trunks, a lantern on a short branch arm.

### 7.7 Under the village
Under every deck: woven struts, leaf blobs, hanging moss (2-5 long) and glow berries.

### 7.8 The forest floor (runtime)
`planForestFloorGen` (`village_repair.js`) on the real ground after rope fit and flares: round each trunk foot and under the decks, leaf litter, leaf carpet, ferns, `golden_fern`, `elanor`, `niphredil`, `wildflowers`, `firefly_bush`, a few `moss_carpet` patches. Only into air on grass/dirt/moss/podzol; never on the rope foot; densest under the central tree.

### 7.10 Minimum dressing per deck
Every tree deck (and tower level) carries at least:
- **Trunk:** 1-2 wall banners, 1-2 branch-arm lamps, the heartwood ring, a leaf drift at the foot.
- **Each bridgehead:** two lamp posts plus one small thing beside a post (a potted plant on the neighbouring rail, or a planter).
- **Rim:** every 5-7 rail posts away from connectors one of: a potted flower, a planter box, a candle group, a decorated pot, a cushion facing the view.
- **Home cluster:** the profession set of 6 (at least 6 objects) plus a banner. **Corners and dead ends:** a small scene. Small things are 1 block high, never in a keep-clear cell (rule 8).

## 8. Rules every element must pass

- Existing checks stay green: connector standard, walkability, light >= 8, orphan leaves, bare branch ends, crown-box fit, elf posts, `node tools/village_sim.mjs 300 1` at 0 failures, `.\mods verify lothlorien`.
- **No collisions:** nothing in a connector corridor (3 wide, 4 deep), the walk ring round a trunk, a stair column, the 3-wide main path, an elf post or warden cell, or the rope column. A check lists these keep-clear cells per piece and fails on any non-air, non-carpet block in them.
- **Supported** (principle 10; checked on every piece): a block below that can carry it; for hanging things (lantern face `down`, `elven_rope_hanging`, chain, moss, vines, glow berries, spore blossom) the block above; for wall things (wall banner, trapdoor, ladder) the block behind;
  logs/wood/leaves follow the tree's own rules (`trimFarLeaves`). A lamp, pot or banner in the air fails; every post stands on a deck; every roof rests on branches.
- **Rotation-safe:** only vanilla-namespace states turn with a piece (check stairs, trapdoors, banners, beds rotated). **Box:** nothing outside it; nothing above deck + 5 except crown and Hall.

## 9. New-block proposals

None: the lamp cord is `waxed_oxidized_copper_chain` (`pillar_axis: "y"`), the silver basin is the stair basin (7.3), no leaf-roof block, no talan screen.
