// The central tree over water (village_harbor.js): a pond is filled, a lake gets the harbour. Simulated villages on water of every shape, then the job that places the things.
import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import { test, finish } from "./test_helpers.mjs";
import { loadVillageData, runSeeds, planLoops, wkey } from "../tools/village_sim.mjs";
import { ROOTS } from "../tools/village_mallorn.mjs";
import { lightField } from "../tools/village_light.mjs";
import { planPond, planHarbor, POND } from "../lothlorien_bp/scripts/village_harbor.js";
import { placeThingsGen } from "../lothlorien_bp/scripts/village_populate.js";

const W = ROOTS - 1, data = loadVillageData(), WATER = "minecraft:water", AIR = "minecraft:air";
function village(seed, T) {
  const row = runSeeds(data, 1, seed)[0], world = new Map(row.ck.world), states = new Map(row.ck.states);
  const r = planLoops(row.res, world, states, { terrain: T, water: W, start: 0 });
  const at = (x, y, z) => world.get(wkey(x, y, z)) ?? (y > T(x, z) ? (y <= W ? WATER : AIR) : y === T(x, z) ? "minecraft:grass_block" : "minecraft:dirt");
  return { at, r, harbor: r.repairs.find((p) => p.kind === "harbor"), pond: r.repairs.find((p) => p.kind === "pond") };
}

test("lake of any depth: the whole harbour; the rope ends on it, every pile stands on the bed, the boat floats on free water, walk cells are lit", () => {
  for (const depth of [1, 2, 3, 7, 20]) for (const seed of [1, 2, 3, 4]) {
    const v = village(seed, () => W - depth), h = v.harbor, tag = `depth ${depth} seed ${seed}`;
    assert.ok(h && h.jetty && !v.pond, `${tag}: harbour with jetty`);
    assert.deepEqual(h.things.map((t) => t.kind), ["pot", "pot", "cushion", "cushion", "boat"], tag);
    const { x, z } = h;
    assert.match(v.at(x, W + 1, z), /planks$/, tag); assert.match(v.at(x, W + 2, z), /rope/, `${tag}: no gap under the rope`);
    let piles = 0;
    const cells = [];
    for (let a = -16; a <= 16; a++) for (let b = -16; b <= 16; b++) {
      const n = v.at(a, W + 1, b);
      if (!/planks$|mallorn_slab$/.test(n)) continue;
      if (/log$/.test(v.at(a, W, b)) && Math.hypot(a, b) > 5.5) { piles++; for (let y = W; y > W - depth; y--) assert.match(v.at(a, y, b), /log$|wood$/, `${tag}: pile ${a},${y},${b}`); }
      if (/air|light_block|rope/.test(v.at(a, W + 2, b)) && /air|light_block|rope/.test(v.at(a, W + 3, b))) cells.push([a, b]);
    }
    assert.ok(piles >= 2, `${tag}: piles`);
    assert.ok(cells.length >= 35, `${tag}: ${cells.length} walk cells`);
    const L = lightField(v.at, { x0: -22, x1: 22, y0: W - 1, y1: W + 12, z0: -22, z1: 22 });
    for (const [a, b] of cells) assert.ok((L.get(`${a},${W + 2},${b}`) ?? 0) >= 8, `${tag}: light ${L.get(`${a},${W + 2},${b}`)} at ${a},${b}`);
    for (const t of h.things) {
      if (t.kind === "boat") { assert.equal(v.at(Math.floor(t.x), W, Math.floor(t.z)), WATER, tag); assert.match(v.at(Math.floor(t.x), W + 1, Math.floor(t.z)), /air/, tag); continue; }
      assert.match(v.at(t.x, t.y, t.z), /air/, `${tag}: ${t.kind} in a free cell`); assert.match(v.at(t.x, t.y - 1, t.z), t.kind === "pot" ? /fence$/ : /planks$/, tag);
      assert.ok(existsSync(new URL(`../lothlorien_bp/structures/${t.structure.replace(":", "/")}.mcstructure`, import.meta.url)), t.structure);
    }
  }
});

test("the bow points away from the landing on all four sides", () => {
  const seen = new Set();
  for (let seed = 1; seed <= 8; seed++) {
    const h = village(seed, () => W - 5).harbor, b = h.things.find((t) => t.kind === "boat"), yaw = b.yaw * Math.PI / 180;
    const left = [Math.cos(yaw), Math.sin(yaw)], d = Math.hypot(h.x, h.z); // the bow lies left of the yaw; the rope stands straight out from the trunk
    assert.ok(Math.abs(left[0] - h.x / d) < 1e-6 && Math.abs(left[1] - h.z / d) < 1e-6, `rope ${h.x},${h.z} yaw ${b.yaw}`);
    seen.add(`${h.x},${h.z}`);
  }
  assert.equal(seen.size, 4);
});

test("pond: filled with ground up to its rim, no water left, no harbour; the trunk stands on it", () => {
  for (const [r, depth] of [[4.5, 1], [6.5, 3]]) for (const seed of [1, 2, 3, 4]) {
    const v = village(seed, (x, z) => (Math.hypot(x, z) <= r ? W - depth : W));
    assert.ok(v.pond && !v.harbor, `radius ${r}`);
    for (let a = -9; a <= 9; a++) for (let b = -9; b <= 9; b++) for (let y = W - depth; y <= W + 1; y++) assert.notEqual(v.at(a, y, b), WATER, `${a},${y},${b}`);
    assert.equal(v.at(v.pond.x, W, v.pond.z), "minecraft:grass_block");
  }
});

test("dry land: neither", () => {
  const v = village(1, () => W);
  assert.ok(!v.pond && !v.harbor);
});

test("shore: the jetty takes the free side; nothing of the ground or of a pillar is replaced", () => {
  const { x } = village(1, () => W - 5).harbor, along = x ? "z" : "x"; // the shore runs beside the rope
  for (const s of [1, -1]) {
    const T = (a, b) => ((along === "z" ? b : a) * s > 2 ? W + 1 : W - 5), v = village(1, T);
    assert.ok(v.harbor?.jetty, `shore on side ${s}`);
    for (let a = -16; a <= 16; a++) for (let b = -16; b <= 16; b++) if (T(a, b) === W + 1) assert.doesNotMatch(v.at(a, W + 1, b), /planks|slab/, `${a},${b}`);
  }
});

// a bare trunk with its rope: planner limits
const pool = (inside) => (x, y, z) => (Math.abs(x) <= 2 && Math.abs(z) <= 2 ? "tel_lothlorien:mallorn_log" : x === 3 && z === 0 && y > 0 ? "tel_lothlorien:elven_rope_hanging" : y > 0 ? AIR : inside(x, z) && y > -4 ? WATER : "minecraft:dirt");
const TOP = { x: 3, y: 16, z: 0 };
test("pond limit: one cell more than POND.area is a lake; the edge of the loaded area counts as a lake; a lily pad on a pond goes", () => {
  const strip = (n) => pool((x, z) => x >= 3 && x < 13 && z >= 0 && (z * 10 + x - 3) < n);
  assert.equal(planPond(strip(POND.area), TOP).area, POND.area);
  assert.deepEqual(planPond(strip(POND.area + 1), TOP), { lake: true, water: 0 });
  const w = strip(60);
  assert.ok(planPond((x, y, z) => (z > 4 ? undefined : w(x, y, z)), TOP).lake);
  const pad = planPond((x, y, z) => (x === 5 && y === 1 && z === 1 ? "minecraft:waterlily" : w(x, y, z)), TOP);
  assert.ok(pad.blocks.some((b) => b.x === 5 && b.y === 1 && b.z === 1 && b.id === AIR));
  assert.equal(planPond(pool(() => false), TOP), null);
});
test("a pillar in the way between rope and edge: no harbour", () => {
  const w = pool(() => true);
  assert.match(planHarbor((x, y, z) => (x === 5 && z === 0 ? "tel_lothlorien:mallorn_log" : w(x, y, z)), TOP, 0).skip, /blocked/);
});

test("things: one per step, the boat once with its yaw, nothing twice on a second run, a failed one does not stop the rest", () => {
  const things = [{ kind: "pot", x: 1, y: 2, z: 3, structure: "p" }, { kind: "cushion", x: 2, y: 2, z: 3, structure: "c" }, { kind: "boat", id: "b", x: 5.5, y: 2, z: 3.5, yaw: 90 }];
  const ents = [], calls = [];
  const dim = { getEntities: (q) => ents.filter((e) => e.type === q.type && Math.hypot(e.x - q.location.x, e.z - q.location.z) <= q.maxDistance), spawnEntity: (type, p, o) => { ents.push({ type, ...p }); calls.push(["spawn", type, o.initialRotation]); } };
  const engine = { world: { structureManager: { place: (s, d, p, o) => { if (s === "bad") throw new Error("x"); calls.push(["place", s, o.includeEntities]); if (s === "c") ents.push({ type: "minecraft:cushion", x: p.x + 0.5, z: p.z + 0.5 }); } } } };
  const run = (list) => { const g = placeThingsGen(dim, list, engine); for (;;) { const n = calls.length, r = g.next(); assert.ok(calls.length - n <= 1); if (r.done) return r.value; } };
  assert.equal(run(things), 3);
  assert.deepEqual(calls, [["place", "p", false], ["place", "c", true], ["spawn", "b", 90]]);
  assert.equal(run(things.slice(1)), 0);
  const warn = console.warn; console.warn = () => {};
  try { assert.equal(run([{ ...things[0], structure: "bad" }, things[0]]), 1); } finally { console.warn = warn; }
});

finish();
