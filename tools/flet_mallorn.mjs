// Giant Mallorn with a flet (docs/GIANT_MALLORN.md): a 4x4 trunk 30-38 high, a plank platform with a fence rim on
// level branches under the crown, a ladder up the north face of the trunk through a hole in the
// platform, and a loot chest. Pure (no Minecraft imports): tools/build_structures.mjs turns the result
// into a .mcstructure for world generation.
//
// Coordinates are relative to the north-west trunk cell at ground level: the trunk fills x,z 0..3,
// y 0 is the first block above the ground, roots go down to y -ROOT_DEPTH.
import { makeBuilder, makeRandom, DIRS8 } from "../lothlorien_bp/scripts/mallorn_tree.js";

export const ROOT_DEPTH = 5;
export const LADDER = { x: 0, z: -1 }; // ladder column: north face of the trunk, facing north
export const ROUND_LADDER = { x: 1, z: -1 }; // round trunk: the corner cell (0,0) is gone, so the ladder moves to the first face cell
// Leaf decay (trees.js) breaks a leaf more than 10 steps through leaves from Mallorn wood. Generated
// leaves farther than this are dropped, keeping a margin, so no crown thins out after generation.
export const LEAF_KEEP = 8;

const NS = "tel_lothlorien";
export const B = {
  log: `${NS}:mallorn_log`,
  wood: `${NS}:mallorn_wood`, // bark on every face: the round trunk's foot above ground
  leaves: `${NS}:mallorn_leaves`,
  planks: `${NS}:mallorn_planks`,
  fence: `${NS}:mallorn_fence`,
  rope: `${NS}:elven_rope`, // Elven rope replaced the vanilla ladder; players place this one
  // structure-only twin: same look and use, but its side is `minecraft:cardinal_direction`, which Bedrock turns with a
  // rotated piece (the custom `tel_lothlorien:face` of `rope` stays put, so the rope would hang on the empty side)
  ropeHanging: `${NS}:elven_rope_hanging`,
  chest: "minecraft:chest",
};
export const FLET_LOOT = "loot_tables/tel/lothlorien/chests/mallorn_flet.json";

const key = (x, y, z) => `${x},${y},${z}`;
// The trunk's four corner cells; a round trunk leaves them out (12 cells instead of 16).
const isCorner = (x, z) => (x === 0 || x === 3) && (z === 0 || z === 3);
const fromCentre = (x, z) => Math.hypot(x + 0.5 - 2, z + 0.5 - 2);
// A branch leaves the trunk edge cell nearest its direction; straight N/S/E/W branches start from one of
// the two middle cells, so no branch runs up the ladder column (x 0 on the north face).
const startCell = (d, random) => (d > 0 ? 3 : d < 0 ? 0 : 1 + (random() < 0.5 ? 1 : 0));

// Options (both off = the original flet design; the defaults must keep producing the same trees per seed):
//   woven  the support branches run at floor level, through the platform, and the planks fill the gaps
//          between them; the branch ends still reach past the rim and carry the leaves
//   flet   false = a plain giant: the same tree without platform, ladder and chest (default true)
//   round  a rounder 4x4 trunk: the four corner cells are left out (12 cells). Branches start on the face cells
//          next to the missing corner, the ladder moves to x 1 (the corner x 0 has no trunk behind it), and the
//          the foot is rebuilt as a flare (roundFoot). Same seed = same height, floor, radius and branch directions.
//   lush   more foliage below the platform: longer low branches that always carry leaves, plus one or two
//          whorls of leafy level branches on the bare trunk
// Returns { height, floorY, blocks: Map<"x,y,z", { name, states, loot? }>, trimmed }.
export function buildFletMallorn(random, { woven = false, lush = false, flet = true, round = false } = {}) {
  const b = makeBuilder(random);
  const ladder = round ? ROUND_LADDER : LADDER;
  const TRUNK = [];
  for (let x = 0; x < 4; x++) for (let z = 0; z < 4; z++) if (!(round && isCorner(x, z))) TRUNK.push([x, z]);
  const isTrunk = (x, z) => x >= 0 && x <= 3 && z >= 0 && z <= 3 && !(round && isCorner(x, z));
  // Where a branch towards (dx, dz) leaves the trunk: [x, z] of the trunk cell it grows from (its first step is
  // along x). Round: a diagonal branch cannot start at the missing corner, so it starts on the face cell beside
  // it; a straight north branch keeps off the ladder column.
  const start = (dx, dz) => {
    const sx = startCell(dx, random);
    const sz = startCell(dz, random);
    if (!round) return [sx, sz];
    if (dx !== 0 && dz !== 0) return [sx, sz - dz];
    return dx === 0 && dz < 0 && sx === ladder.x ? [ladder.x + 1, sz] : [sx, sz];
  };
  const height = b.between([30, 38]);
  const floorY = height - b.between([9, 12]);
  const radius = 5.5 + random() * 1.5;

  // trunk, sunk into the ground so it stands on slopes; the top narrows to 2x2
  for (let y = -ROOT_DEPTH; y < height; y++) for (const [x, z] of TRUNK) b.addLog(x, y, z, "up");
  const top = 3 + Math.floor(random() * 3);
  for (let y = height; y < height + top; y++) for (const [x, z] of [[1, 1], [2, 1], [1, 2], [2, 2]]) b.addLog(x, y, z, "up");

  // buttress roots around the base. The round trunk has its own foot (roundFoot); the square one's slots are still
  // drawn, unused, so the rest of the tree stays the same for a seed.
  for (let i = 0; i < 4; i++) {
    const [ox, oz] = [[-1, 0], [4, 0], [0, -1], [0, 4]][i];
    for (let j = 0; j < 4; j++) {
      const x = ox === 0 ? j : ox, z = oz === 0 ? j : oz;
      if (x === LADDER.x && z === LADDER.z) continue;
      if (random() < 0.55) {
        const h = b.between([-1, 3]);
        if (!round) for (let y = -ROOT_DEPTH; y <= h; y++) b.addLog(x, y, z, "up");
      }
    }
  }
  if (round) roundFoot(b, makeRandom(Math.round(radius * 1e6) + height), flet ? ladder : undefined);

  // platform support: level branches just under the floor (woven: in it), poking out past its edge, leaves
  // hanging below
  // A plain giant (no flet) gets fewer of these branches, at different heights, tilted and sometimes bent.
  const branchY = woven ? floorY : floorY - 1;
  if (!flet) {
    b.shuffled().slice(0, 3 + Math.floor(random() * 4)).forEach(([dx, dz]) =>
      bentBranch(b, random, ...start(dx, dz), dx, dz, floorY + b.between([-4, 3]),
        Math.round(radius) - 1 + b.between([1, 3]), 0.2 + random() * 0.35, 2.4 + random() * 0.8));
  } else b.shuffled().slice(0, 6 + Math.floor(random() * 3)).forEach(([dx, dz]) => {
    let [x, z] = start(dx, dz);
    const len = Math.round(radius) - 1 + b.between([1, 3]);
    for (let i = 1; i <= len; i++) {
      const stepX = dx !== 0 && (dz === 0 || i % 2 === 1);
      if (stepX) x += dx; else z += dz;
      b.addLog(x, branchY, z, stepX ? "east" : "south");
    }
    b.blob(x, branchY - 1, z, 2.2 + random() * 0.8, 1.8, floorY - 5, 0.7);
  });

  // low branches on the bare trunk
  const low = 3 + Math.floor(random() * 3);
  for (let i = 0; i < low && floorY > 14; i++) {
    const [dx, dz] = DIRS8[Math.floor(random() * 8)];
    b.branch(...start(dx, dz), dx, dz, b.between([6, floorY - 8]), b.between([3, 6]), 0.3,
      random() < 0.5 ? 1.8 : 0);
  }

  // lush: whorls of level branches on the bare trunk, each with a leaf blob, and longer leafy low branches
  if (lush) {
    const whorls = floorY > 20 ? 2 : 1;
    for (let w = 0; w < whorls; w++) {
      const y = Math.round(6 + ((floorY - 10) * (w + 1)) / (whorls + 1)) + b.between([-1, 1]);
      b.shuffled().slice(0, 3 + Math.floor(random() * 3)).forEach(([dx, dz]) =>
        b.branch(...start(dx, dz), dx, dz, y, b.between([3, 6]), flet ? 0.2 : 0.35, 2.0 + random() * 0.8));
    }
    for (let i = 0, n = b.between([3, 5]); i < n; i++) {
      const [dx, dz] = DIRS8[Math.floor(random() * 8)];
      b.branch(...start(dx, dz), dx, dz, b.between([5, floorY - 6]), b.between([4, 7]), 0.35,
        1.8 + random() * 0.7);
    }
  }

  // crown: rising branches round the trunk, each with a leaf blob, a blob hugging the trunk, and a cap
  const rising = b.between([8, 11]);
  const dirs = b.shuffled();
  for (let i = 0; i < rising; i++) {
    const [dx, dz] = dirs[i % 8];
    b.branch(...start(dx, dz), dx, dz, b.between([floorY + (flet ? 4 : 1), height - 3]), b.between([5, 9]), 0.45,
      2.6 + random());
  }
  b.blob(2, height - 1, 2, 5.5, 3.5, floorY + 5, 1.0);
  b.blob(2, height + top, 2, 4.5, 3.5, height, 0.8);

  const tree = b.result(height + top);
  const blocks = new Map();
  for (const c of tree.leaves) blocks.set(key(c.x, c.y, c.z), { name: B.leaves, states: { [`${NS}:persistent`]: false } });
  for (const c of tree.logs) {
    blocks.set(key(c.x, c.y, c.z), c.face === "wood" ? { name: B.wood, states: {} } : { name: B.log, states: { "minecraft:block_face": c.face } });
  }

  // the flet: platform, rim, ladder and chest (a plain giant has none of them)
  if (flet) {
    // room to stand and to look out: no leaves from the floor to three blocks above it, well past the rim
    for (const [k, v] of blocks) {
      const [x, y, z] = k.split(",").map(Number);
      if (v.name === B.leaves && y > floorY && y <= floorY + 3 && fromCentre(x, z) <= radius + 4) blocks.delete(k);
    }

    // platform and rim (a rim cell has an 8-neighbour that is neither floor nor trunk, so the ring is 4-connected)
    const floor = new Set();
    const span = Math.ceil(radius) + 2;
    for (let x = -span; x <= span + 3; x++) {
      for (let z = -span; z <= span + 3; z++) if (!isTrunk(x, z) && fromCentre(x, z) <= radius) floor.add(`${x},${z}`);
    }
    const rim = new Set();
    for (const c of floor) {
      const [x, z] = c.split(",").map(Number);
      if (DIRS8.some(([dx, dz]) => !floor.has(`${x + dx},${z + dz}`) && !isTrunk(x + dx, z + dz))) rim.add(c);
    }
    for (const c of floor) {
      const [x, z] = c.split(",").map(Number);
      if (blocks.get(key(x, floorY, z))?.name !== B.log) blocks.set(key(x, floorY, z), { name: B.planks, states: {} });
    }
    const conn = { north: [0, -1], south: [0, 1], west: [-1, 0], east: [1, 0] };
    for (const c of rim) {
      const [x, z] = c.split(",").map(Number);
      const states = {};
      for (const [side, [dx, dz]] of Object.entries(conn)) states[`minecraft:connection_${side}`] = rim.has(`${x + dx},${z + dz}`);
      blocks.set(key(x, floorY + 1, z), { name: B.fence, states });
    }

    // rope from the ground through a hole in the floor; its column and the space in front stay clear
    for (let y = 0; y <= floorY + 3; y++) {
      const front = key(ladder.x, y, ladder.z - 1);
      if ([B.leaves, B.log, B.wood].includes(blocks.get(front)?.name)) blocks.delete(front);
      blocks.delete(key(ladder.x, y, ladder.z));
      if (y <= floorY) blocks.set(key(ladder.x, y, ladder.z), { name: B.ropeHanging, states: { "minecraft:cardinal_direction": "north" } });
    }

    // loot chest against the east face of the trunk, opening away from it
    blocks.set(key(4, floorY + 1, 1), { name: B.chest, states: { "minecraft:cardinal_direction": "east" }, loot: FLET_LOOT });
  }

  const tufted = tuftBareEnds(blocks, (x, y, z) => flet && y > floorY && y <= floorY + 3 && fromCentre(x, z) <= radius + 4);
  return { height: height + top, floorY, radius, blocks, tufted, trimmed: trimFarLeaves(blocks) };
}

// The foot of a round trunk (cells 0..3, centre 1.5, 1.5): the trunk is every cell within 1.9 of the centre (the 12-cell
// shape). Round it off with a flare, the way a real trunk meets the ground:
// Above ground it is mallorn_wood (bark on every face); below ground, logs.
//  - a skirt hugging the trunk, 2 high, widest at ground level, uneven round the trunk (it fills the cut corners
//    where it is wide), and
//  - 5-7 buttress ridges fanning out in jittered directions, 1-3 cells beyond the trunk and up to 4 high at the
//    trunk. A ridge narrows and drops with every step out, so it leaves the ground as a tapering spur, not a column.
// Below ground the ground-level footprint goes down ROOT_DEPTH as anchor. `ladder` (flet trees) keeps its column
// and the cell in front of it free, above and below ground; a root that joined the trunk only through them is left out. rng is private to the foot, so it cannot disturb the tree's own sequence.
// `o` (defaults = the giants' foot, so their trees stay as they were; the village trees pass their own):
//   C trunk centre (x = z), R0 trunk radius, depth logs below ground, scale ridge reach / skirt multiplier, extra ridge height.
export function roundFoot(b, rng, ladder, o = {}) {
  const { C = 1.5, R0 = 1.9, depth = ROOT_DEPTH, scale = 1, extra = 0 } = o;
  const lobes = [];
  const n = 5 + Math.floor(rng() * 3);
  for (let i = 0; i < n; i++) {
    const reach = 1 + rng() * 2;
    lobes.push({
      angle: ((i + (rng() - 0.5) * 0.7) * 2 * Math.PI) / n,
      reach: reach * scale, // cells beyond the trunk at ground level
      high: (reach > 2.2 ? 2 + Math.floor(rng() * 2) : 3 + Math.floor(rng() * 2)) + extra, // longer ridges stay lower
      wide: 0.5 + rng() * 0.4, // half-width at the trunk
    });
  }
  const skirt = (0.5 + rng() * 0.4) * scale, skirtPhase = rng() * 2 * Math.PI;
  const inFoot = (x, z, y) => {
    const dx = x - C, dz = z - C, d = Math.hypot(dx, dz), th = Math.atan2(dz, dx);
    if (d <= R0) return true;
    if (y < 2 && d <= R0 + skirt * (0.55 + 0.45 * Math.sin(3 * th + skirtPhase)) * (1 - y / 2) + 0.15) return true;
    for (const l of lobes) {
      const along = d * Math.cos(th - l.angle), across = Math.abs(d * Math.sin(th - l.angle));
      if (along <= 0 || y >= l.high) continue;
      const reachY = l.reach * (1 - y / l.high); // shorter with height
      const t = Math.max(0, (along - R0) / reachY);
      if (t <= 1 && across <= l.wide * (1 - 0.6 * t) + 0.1) return true;
    }
    return false;
  };
  const cells = [], put = (x, y, z, kind) => cells.push([x, y, z, kind]);
  const lo = Math.floor(C) - 8, hi = Math.floor(C) + 9, top = 4 + extra;
  for (let x = lo; x <= hi; x++) {
    for (let z = lo; z <= hi; z++) {
      if (ladder && x === ladder.x && z <= ladder.z && z >= ladder.z - 1) { // ladder column and the cell in front
        continue; // no roots below either: on lower ground the rope is hung down the trunk here (rail_mender.js)
      }
      for (let y = 0; y < top; y++) if (inFoot(x, z, y)) put(x, y, z, "wood"); // bark on top too, not log rings
      if (inFoot(x, z, 0)) for (let y = -depth; y < 0; y++) put(x, y, z, "up");
    }
  }
  const at = (x, y, z) => `${x},${y},${z}`, all = new Set(cells.map(([x, y, z]) => at(x, y, z)));
  const queue = cells.filter(([x, , z]) => Math.hypot(x - C, z - C) <= R0), joined = new Set(queue.map(([x, y, z]) => at(x, y, z)));
  for (const [x, y, z] of queue) for (let dx = -1; dx <= 1; dx++) for (let dy = -1; dy <= 1; dy++) for (let dz = -1; dz <= 1; dz++) {
    const n = at(x + dx, y + dy, z + dz);
    if (Math.abs(dx) + Math.abs(dy) + Math.abs(dz) <= 2 && all.has(n) && !joined.has(n)) { joined.add(n); queue.push([x + dx, y + dy, z + dz]); }
  }
  for (const [x, y, z, kind] of cells) if (joined.has(at(x, y, z))) b.addLog(x, y, z, kind);
}

// A branch that rises with chance `rise` per step and may turn 45 degrees once or twice on the way (never
// back towards the trunk); leaves grow along its top and a leaf blob sits on its tip.
export function bentBranch(b, random, sx, sz, dx, dz, y0, len, rise, blobR, maxY = Infinity) {
  const RING = [[1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0], [-1, -1], [0, -1], [1, -1]]; // 45 degrees apart
  const r0 = RING.findIndex(([ex, ez]) => ex === dx && ez === dz);
  let x = sx, z = sz, y = y0, r = r0;
  for (let i = 1; i <= len; i++) {
    if (i > 2 && random() < 0.18) {
      const next = (r + (random() < 0.5 ? 1 : 7)) % 8;
      if ([0, 1, 7].includes((next - r0 + 8) % 8)) r = next; // at most 45 degrees off the first direction
    }
    const [cx, cz] = RING[r];
    const stepX = cx !== 0 && (cz === 0 || i % 2 === 1);
    if (stepX) x += cx; else z += cz;
    if (random() < rise && y < maxY) y += 1; // random() is always drawn, so callers without maxY keep their output
    b.addLog(x, y, z, stepX ? "east" : "south");
    // leaves along the top of the branch: a leaf on most steps, now and then a small tuft
    if (i > 1 && random() < 0.7) b.addLeaf(x, y + 1, z);
    if (i > 2 && random() < 0.25) b.blob(x, y + 1, z, 1.4, 1.2, y + 1, 0.5);
  }
  b.blob(x, y + 1, z, blobR, blobR * 0.8, y - 2, 0.8);
}

// Generator check (defect 3, owner screenshot bare_branch.png): a branch end (a horizontal mallorn log with at most one log or wood among its 26
// neighbours) must carry at least `min` leaves within Chebyshev distance 2, or it looks bare. blocks: Map "x,y,z" -> { name, states }.
// Returns [{ x, y, z, leaves }] of the failing ends.
export function bareBranchEnds(blocks, min = 6) {
  const bad = [], isWood = (v) => v && (v.name === B.log || v.name === B.wood);
  for (const [k, v] of blocks) {
    if (v.name !== B.log || v.states?.["minecraft:block_face"] === "up") continue;
    const [x, y, z] = k.split(",").map(Number);
    let woods = 0, leaves = 0;
    for (let dx = -2; dx <= 2; dx++) for (let dy = -2; dy <= 2; dy++) for (let dz = -2; dz <= 2; dz++) {
      if (!dx && !dy && !dz) continue;
      const n = blocks.get(`${x + dx},${y + dy},${z + dz}`);
      if (!n) continue;
      if (n.name === B.leaves) leaves++;
      else if (isWood(n) && Math.abs(dx) <= 1 && Math.abs(dy) <= 1 && Math.abs(dz) <= 1) woods++;
    }
    if (woods <= 1 && leaves < min) bad.push({ x, y, z, leaves });
  }
  return bad;
}

// Gives every bare branch end (bareBranchEnds) a small leaf tuft above and beside its last log, without touching the random stream: the trees
// that have no bare end stay byte-identical. `skip(x, y, z)` says a cell must stay clear. Returns the number of leaves added.
export function tuftBareEnds(blocks, skip = () => false, min = 6) {
  let added = 0;
  for (const e of bareBranchEnds(blocks, min)) {
    const cells = [];
    for (let dx = -1; dx <= 1; dx++) for (let dy = 0; dy <= 2; dy++) for (let dz = -1; dz <= 1; dz++) {
      if (dx * dx + (dy - 1) * (dy - 1) + dz * dz > 2) continue; // a small ball centred one above the log
      const k = key(e.x + dx, e.y + dy, e.z + dz);
      if (!blocks.has(k) && !skip(e.x + dx, e.y + dy, e.z + dz)) cells.push(k);
    }
    for (const k of cells) { blocks.set(k, { name: B.leaves, states: { [`${NS}:persistent`]: false } }); added++; }
  }
  return added;
}

// Drops leaves more than LEAF_KEEP steps (through leaves) from a log; returns how many went.
export function trimFarLeaves(blocks) {
  const dist = new Map();
  let frontier = [];
  for (const [k, v] of blocks) if (v.name === B.log || v.name === B.wood) { dist.set(k, 0); frontier.push(k); }
  for (let d = 1; d <= LEAF_KEEP && frontier.length; d++) {
    const next = [];
    for (const k of frontier) {
      const [x, y, z] = k.split(",").map(Number);
      for (const [dx, dy, dz] of [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]]) {
        const n = key(x + dx, y + dy, z + dz);
        if (dist.has(n) || blocks.get(n)?.name !== B.leaves) continue;
        dist.set(n, d);
        next.push(n);
      }
    }
    frontier = next;
  }
  let trimmed = 0;
  for (const [k, v] of blocks) if (v.name === B.leaves && !dist.has(k)) { blocks.delete(k); trimmed++; }
  return trimmed;
}

// Village support pillars (balcony_braced, lookout_01): bare log pillars under a deck get a living look in the same box: leaves that hug
// the pillar like ivy (patches climbing the faces, 1 deep, sometimes 2, uneven per side), a canopy under the deck with leaf strands hanging
// from it, a few thin branches (out, diagonal, up) with a leaf tuft at the tip. Everything is derived from the
// piece (the deck is the lowest planks layer, the pillar the lowest layer of logs), stays inside `box` ({ x0, x1, y0, y1, z0, z1 }, piece
// coordinates, inclusive) and below the deck, so deck, headroom and walk cells are never touched. `amount` scales the foliage (0.7 lighter,
// 1.4 fuller).
// The result keeps the leaf-decay reach (trimFarLeaves) and the bare-branch-end rule. Returns counts of what was added.
export function decoratePillar(blocks, box, { amount = 1, seed = 1 } = {}) {
  let deckY = Infinity, baseY = Infinity;
  for (const [k, v] of blocks) {
    const y = Number(k.split(",")[1]);
    if (v.name === B.planks) deckY = Math.min(deckY, y);
    if (v.name === B.log) baseY = Math.min(baseY, y);
  }
  if (!Number.isFinite(deckY) || !Number.isFinite(baseY) || baseY >= deckY) return { logs: 0, leaves: 0, twigs: 0 };
  const base = [...blocks].filter(([k, v]) => v.name === B.log && Number(k.split(",")[1]) === baseY).map(([k]) => k.split(",").map(Number));
  const cell = base.find(([x, , z]) => [[1, 0], [-1, 0], [0, 1], [0, -1]].every(([dx, dz]) => base.some(([bx, , bz]) => bx === x + dx && bz === z + dz)));
  if (!cell) return { logs: 0, leaves: 0, twigs: 0 };
  const [cx, , cz] = cell;
  const rng = makeRandom(seed);
  const inBox = (x, y, z) => x >= box.x0 && x <= box.x1 && z >= box.z0 && z <= box.z1 && y >= box.y0;
  const free = (x, y, z) => inBox(x, y, z) && y < deckY && !blocks.has(key(x, y, z));
  const leaf = { name: B.leaves, states: { [`${NS}:persistent`]: false } };
  const added = new Set();
  const put = (x, y, z, v) => { blocks.set(key(x, y, z), v); added.add(key(x, y, z)); };
  const putLeaf = (x, y, z) => { if (!free(x, y, z)) return false; put(x, y, z, leaf); return true; };
  const isPillar = (x, z) => (x === cx && Math.abs(z - cz) <= 1) || (z === cz && Math.abs(x - cx) <= 1);
  const at = (x, y, z) => blocks.get(key(x, y, z));
  
  // 1. ivy: the 8 cells touching the plus-shaped pillar, in ring order; a strand climbs one ring column, runs 2-8 cells (a few much longer,
  // reaching well down), may shift to the next column, has gaps, and sometimes a second leaf outside the first. Each side has its own weight.
  const RING = [[2, 0], [1, 1], [0, 2], [-1, 1], [-2, 0], [-1, -1], [0, -2], [1, -1]];
  const OUT = [[1, 0], [0, 1], [0, 1], [-1, 0], [-1, 0], [0, -1], [0, -1], [1, 0]]; // direction of the second leaf of each ring cell
  const weight = RING.map(() => 0.25 + rng() * 1.1);
  const lowest = Math.max(baseY + 1, deckY - 34);
  for (let i = 0; i < 8; i++) {
    let col = i, run = 0;
    for (let y = deckY - 1; y >= lowest; y--) {
      const d = deckY - y;
      if (run <= 0) {
        const near = d <= 4 ? 1.7 : Math.exp(-(d - 4) / 14);
        if (rng() < weight[i] * amount * 0.34 * near * (d <= 4 ? 1 : 0.55)) {
          const long = rng() < 0.1 * amount;
          run = 2 + Math.floor(rng() * (5 + 2 * amount)) + (long ? 8 + Math.floor(rng() * 12) : 0);
        } else continue;
      }
      run--;
      if (rng() < 0.2) col = (col + (rng() < 0.5 ? 1 : 7)) % 8;
      if (rng() < 0.14) continue; // a gap
      const [rx, rz] = RING[col];
      if (!putLeaf(cx + rx, y, cz + rz)) continue;
      if (rng() < (d <= 8 ? 0.4 : 0.2) * (0.6 + 0.4 * amount)) putLeaf(cx + rx + OUT[col][0], y, cz + rz + OUT[col][1]);
    }
  }

  // 2. canopy under the deck (thick round the pillar, ragged outwards) and strands hanging from it, longer towards the rim
  const canopy = [];
  for (let x = box.x0; x <= box.x1; x++) for (let z = box.z0; z <= box.z1; z++) {
    if (at(x, deckY, z)?.name !== B.planks || isPillar(x, z)) continue;
    const r = Math.hypot(x - cx, z - cz);
    if (rng() < Math.max(0.12, 1.05 - r * 0.2) * (0.55 + 0.35 * amount) && putLeaf(x, deckY - 1, z)) canopy.push([x, z, r]);
  }
  for (const [x, z, r] of canopy) {
    if (r < 1.5 || rng() > (0.22 + 0.1 * r) * amount) continue;
    const len = 1 + Math.floor(rng() * (3 + Math.min(2, amount)));
    for (let k = 1; k <= len; k++) if (!putLeaf(x, deckY - 1 - k, z)) break;
  }
  for (const [x, z, r] of canopy) if (r <= 2.3 && rng() < 0.4 * amount) putLeaf(x, deckY - 2, z); // a second layer near the pillar

  // 3. branches: thin one-block paths only (no wood masses): out from a pillar arm (sideways log), then usually one diagonal step out-and-up,
  // then 1-3 logs straight up, ending in a small ragged leaf tuft. Variants: out + up, out + diagonal + up, out + up + diagonal + up. Branches are spread
  // over the height and never touch each other (a cell next to another branch is refused).
  const nBranches = Math.max(2, Math.round(2 * amount + 1));
  const isNewWood = (x, y, z) => added.has(key(x, y, z)) && at(x, y, z)?.name === B.log;
  let twigs = 0;
  for (let n = 0; n < nBranches * 6 && twigs < nBranches; n++) {
    const d = 5 + Math.floor((twigs + rng()) * (20 / nBranches)), y = deckY - d;
    if (y < baseY + 4) continue;
    const [dx, dz] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rng() * 4)];
    const sideFace = dx ? "east" : "south", variant = Math.floor(rng() * 3);
    const path = []; // [x, y, z, face]
    let x = cx + dx, z = cz + dz, yy = y;
    const out = () => { x += dx; z += dz; path.push([x, yy, z, sideFace]); };
    out();
    if (variant === 2) { yy += 1; path.push([x, yy, z, "up"]); x += dx; z += dz; yy += 1; path.push([x, yy, z, sideFace]); } // out, up, then diagonal
    if (variant === 1) { x += dx; z += dz; yy += 1; path.push([x, yy, z, sideFace]); } // diagonal: one out and one up at once
    for (let k = 1 + Math.floor(rng() * 3); k > 0; k--) { yy += 1; path.push([x, yy, z, "up"]); }
    const mine = new Set(path.map(([px, py, pz]) => key(px, py, pz)));
    const crowded = path.some(([px, py, pz]) => {
      for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) for (let az = -1; az <= 1; az++) {
        const nk = key(px + ax, py + ay, pz + az);
        if (!mine.has(nk) && blocks.get(nk)?.name === B.log && !isPillar(px + ax, pz + az)) return true;
      }
      return false;
    });
    if (crowded || !path.every(([px, py, pz]) => free(px, py, pz) && py < deckY - 1)) continue;
    for (const [px, py, pz, face] of path) put(px, py, pz, { name: B.log, states: { "minecraft:block_face": face } });
    const [tx, ty, tz] = path[path.length - 1];
    const tb = makeBuilder(rng);
    tb.blob(tx, ty + 1, tz, 1.4 + rng() * 0.4, 1.2 + rng() * 0.3, ty, 1.5);
    for (const c of tb.result(0).leaves) if (rng() < 0.85) putLeaf(c.x, c.y, c.z);
    putLeaf(tx, ty + 1, tz);
    twigs++;
  }

  // 5. rules: every new horizontal log end carries >= 6 leaves within 2 (tuft, else cut the stub back); nothing out of reach of wood
  for (let guard = 0; guard < 20; guard++) {
    tuftBareEnds(blocks, (x, y, z) => !free(x, y, z));
    const bad = bareBranchEnds(blocks).filter((e) => added.has(key(e.x, e.y, e.z)));
    if (!bad.length) break;
    for (const e of bad) { blocks.delete(key(e.x, e.y, e.z)); added.delete(key(e.x, e.y, e.z)); }
  }
  // generator assertion: every wood cell added here has at most 2 wood neighbours (26-neighbourhood, the pillar itself not counted): thin paths only
  for (const k of added) {
    if (blocks.get(k)?.name !== B.log) continue;
    const [x, y, z] = k.split(",").map(Number);
    let woods = 0;
    for (let ax = -1; ax <= 1; ax++) for (let ay = -1; ay <= 1; ay++) for (let az = -1; az <= 1; az++) {
      if ((ax || ay || az) && [B.log, B.wood].includes(blocks.get(key(x + ax, y + ay, z + az))?.name) && !isPillar(x + ax, z + az)) woods++;
    }
    if (woods > 2) throw new Error(`pillar branch wood mass at ${k} (${woods} wood neighbours)`);
  }
  trimFarLeaves(blocks);
  let logs = 0, leaves = 0;
  for (const k of added) { const v = blocks.get(k); if (v?.name === B.leaves) leaves++; else if (v) logs++; }
  return { logs, leaves, twigs };
}
