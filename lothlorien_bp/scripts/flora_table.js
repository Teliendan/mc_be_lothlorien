// Pure: what bone meal grows in Lothlorien (tests/run.mjs imports this).
// Grass stays (the design keeps plain grass); flowers are ours. Athelas is scarce on purpose.
export const BONEMEAL_TABLE = [
  ["minecraft:short_grass", 58],
  ["tel_lothlorien:elanor", 14],
  ["tel_lothlorien:niphredil", 12],
  ["minecraft:fern", 6],
  ["tel_lothlorien:golden_fern", 8],
  ["tel_lothlorien:athelas", 4],
];

// Bone meal on one of our plants grows more of the same, like vanilla flowers: this many placement tries
// around it (a try fails on anything but grass with air above). Athelas gets fewer on purpose.
export const SPREAD_TRIES = {
  "tel_lothlorien:elanor": 4,
  "tel_lothlorien:niphredil": 4,
  "tel_lothlorien:golden_fern": 4,
  "tel_lothlorien:athelas": 2,
};

// r in [0, 1)
export function pickWeighted(table, r) {
  const total = table.reduce((sum, [, w]) => sum + w, 0);
  let x = r * total;
  for (const [id, w] of table) {
    if (x < w) return id;
    x -= w;
  }
  return table[table.length - 1][0];
}

// Where a plant stands in its cell, like vanilla's per-position flower offset: 0 = centre, 1-8 = moved (the shifts are
// in tools/make_flower_spots.py, the same count). From x and z only, so a plant broken and set again stands as before.
export const SPOT = "tel_lothlorien:spot";
export const SPOTS = 9;
export function spotAt(x, z) {
  let h = Math.imul(x, 73856093) ^ Math.imul(z, 19349663);
  h = Math.imul(h ^ (h >>> 13), 0x5bd1e995);
  return ((h ^ (h >>> 15)) >>> 0) % SPOTS;
}

// The permutation with its position's spot; unchanged for a block without the state (the ground covers).
export const withSpot = (permutation, { x, z }) =>
  SPOT in permutation.getAllStates() ? permutation.withState(SPOT, spotAt(x, z)) : permutation;
