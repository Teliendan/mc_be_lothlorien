# The central tree of the Elven village

Court, stair, Hall, stream, reading circle. Accepted [in game] with the finished villages. Style rules: `village_style.md` sections 0, 7.1, 7.3, 7.6, 7.10. Pieces, pools and crowns: `lothlorien_jigsaw_settlement.md`. Runtime: `../VILLAGES.md`.

Code: `tools/village_central.mjs` (Hall, stream, Court furniture), `tools/village_mallorn.mjs` (`buildTree` with the round-trunk stair and the `hooks.structure` hook, `SHAPES.octagon23`), `tools/village_dress.mjs` (all dressing; options `lampBudget`, `arms`, `bannerFaces`, `rimStep`, `rimMax`, `gardenR`, `islands`),
`tools/build_village.mjs` (the central block: levels, hook, elf cells, markers). Test: `tests/village_central.mjs`. Piece `central_mallorn_01` (23 x 48 x 23); its crowns come from the pool `crowns_central` (crown box starts at Hall + 6).

## Layout (tree coordinates: trunk axis 0,0; x east, z south; Court deck y 16, Hall deck y 24)

- **Court** (`SHAPES.octagon23`, 23 x 23, corners cut in 2-cell steps): connectors N (x -3), E (z +2), S (x -5), W (z +2 -> -11 side); the Elven rope at (0, -3) on the trunk's north face with its anchor jigsaw below; heartwood ring at Chebyshev 5; walk ring (kept clear) at 4; main paths from each connector straight to the ring.
  Why 23: the stair ring (3), walk ring (4), heartwood ring (5) and the 5 x 5 rail-free window that 7 elf cells need (2 wardens, Loremaster, 4 reserves) left no room on 21; a smaller Court cannot host 7 posts (only the band at Chebyshev 6..7 and a few ring cells stay open deck).
- **Trunk:** round 5 x 5 (corners missing). Between the Court and Hall + 4 the four missing corner cells are logs (the stair's inner wall: no pit between ring and trunk); above that the trunk is round again into the crown piece.
- **Stair:** slab spiral on the 24-cell ring at Chebyshev 3 (`RING7`); the climb uses 16 cells (0.5 block each = 8 blocks, `STAIR7`), clockwise from the east side (3, -2), exit on the west side at (-3, 0) / (-3, -1); the other 8 ring cells are flat deck on the north side with the rope.
  Same rules as the towers: headroom per tread (`STAIR_FULL / TOP / CUT`), outer stair rails at 4, walk ring outside on both decks, exit cells and the two cells outside them without rail.
- **Hall** (`HALL_ROWS` 15 x 15, corners cut in 2 steps, plus the lookout bay x 8..9, |z| <= 2 on the east): stair opening railed, walk ring at 5 (kept clear, 2 high), 17 stripped-log posts on the rim rails (2 + 3 high), a stripped-log ring beam at +4, bark ribs from the trunk at +4 (N, W, E; the south rib is the trough),
  a leaf dome (+4 inside Chebyshev ~5.4, lattice to 6.4, +5 crest with golden spokes, windows in the cut corners), a leaf fringe outside the beam, 4 banners on posts looking inward, 5 candle groups, firefly jars on the rim rails.
  Seats at 6 on a heartwood ring are **native cushion entities** (Hall, bay bench and reading circle: at least 20), not stairs: the engine links fences to stairs, and cushions are entities so the structure holds none.
  Lights: a chandelier under the east rib at (5, 0), gold lanterns under the N and W rib tips and the bay's gate beam, 2 spore blossoms under ribs, glow berries hanging only from stripped-log rafter tails over posts (Mallorn leaves carry no berries or moss: owner kept "some rafters where they look right").
  **No froglights on the crest** (they read as bare white cubes on the dome: owner); golden leaf knots on three ribs instead.
  Bay: three cushions looking east over the bridge, two gate posts with a beam, a lantern, a banner, a jar and a pot.
- **Stream (7.3):** spring = a niche at (1, 2, Hall + 4) cut into the trunk's south face (heartwood on both sides and below, trunk behind, an upside-down heartwood stair as the hood at +5, replacing a trunk log; the cell above, Hall + 6, belongs to the crown piece);
  trough along x = 1 from z = 3 to 8 (heartwood floor at +3, stripped-wood walls at +4, water sources at +4, carried by the rim post (1, 7)); the fall at (1, 9) from Hall + 4 down to the **basin** on the Court: raised vessel x 0..2, z 8..10 (stripped-wood walls and log corners at Court + 1, floor = the deck, water at Court + 1),
  3 lily pads, a waterlogged sea pickle, a firefly jar on each corner post. The basin replaces the Court's south rim rail. Water: 15 sources + 11 falling cells (`flowing_water`, `liquid_depth` 8); `waterCheck` passes without declared extra cells (the fall lands on the basin source).
- **Reading circle** (Court, west rim, x -10..-7, z -4..0; `READING`): chiseled and plain bookshelves against the west rim rail x = -11 (facing east), the lectern at (-9, -1) in front, a firefly jar on the shelf behind it at (-10, Court + 3, -1), 4 native cushions in a half ring (the u 5 pair would stand in the west connector lane),
  a light-blue rug beside the lectern, a candle group, a decorated pot, a banner on a stripped-log pole at (-10, -4). The jar is deliberate: it keeps the Loremaster from climbing lectern -> shelves (owner); it is not a lantern, the lamps are at 12.
  **Loremaster's post** `READING_POST` (-7, -1): two cells in front of the lectern between the two front seats, Chebyshev 7 from the rope hole (0, -3), outside his `home_lore` radius 6 (`ROPE_CLEARANCE` = radius + 1). Owner: it was on the north rim, "further away from the hole"; the north rim is open deck with a loop marker.
- **Court trunk:** 2 banners on the north face either side of the rope (watch + ivory design), one gold arm lamp (west face: the other faces are under the stair's keep-clear columns or beside the rope), heartwood ring, garden islands, rim scenes (denser than on a node: `rimStep` 3),
  6 gold lamp posts (one per bridgehead, a second on two of them), all through `dressTree`. The Court also has two cushions and a decorated pot at its rest corner (owner fix, not re-tested).
- **Elves:** 2 wardens, the Loremaster (nearest open cell to the rope not on a bridge path), 4 reserve posts; computed in the `structure` hook from the finished structure and reserved (3 x 3 x 3) before the dressing.
  Loop markers: Court rim runs only (the Hall has none), never a run whose five rails include a connector rail post (a joined bridge deck lies outside it).

## Lamps

Visible lamps (lanterns + chandelier) stay within the style guide's 8-12 (test); the lamp budget moved from the default 8 posts to 6 posts so the total stays <= 12. Further warmth: glow-berry strands from rafter tails round the Hall eaves (the halo seen from the Court and at night), jars (basin corners, Hall rim rails, bay), lit candle groups.
Hidden safety lights never stand in the keep-clear columns.

## Decisions and traps

- The stream is the trough variant: it needs 2 free blocks under its floor (+3), so the Hall walk ring and the south seats pass under it at 2.0 blocks of headroom (walk checker needs 1.9). It stays within Hall + 5.
- The Hall hangs no woven struts or leaf blobs into the Court's air (towers do): the Court stays open and visible from the Hall.
- The rope hole (0, -3) exists on the Court only: `buildTree` gives the Hall deck its own `inner` set without it.
- Heartwood planks count as a walking surface in the sim: no lone heartwood blocks on the deck (basin corners are stripped logs). A slab with a candle is a "low ceiling step" for the walk checker: candles stand on the deck.
- Waterlogged blocks: `bedrock-worldgen` `09-structures.md` (layer 1, marker state `__water`).
