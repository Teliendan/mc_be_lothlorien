// The shared native-neighbour support module (scripts/support_neighbor.js, canonical copy tools/shared/ in the workspace):
// each rule of its header, with fake events shaped like the engine's: { block, dimension, getChanges }.
import assert from "node:assert/strict";
import { createNeighborSupport } from "../lothlorien_bp/scripts/support_neighbor.js";

const key = (p) => `${p.x},${p.y},${p.z}`;
const MOVING = "minecraft:moving_block";
function rig({ maxRemovals, maxReads, valid = (s) => !s.isAir } = {}) {
  const cells = new Map(), removed = [], reads = [], steps = [];
  const dimension = { id: "overworld" };
  const put = (p, typeId) => cells.set(key(p), { typeId, location: { ...p }, dimension, isAir: typeId === "minecraft:air" });
  const read = (d, p) => { reads.push(key(p)); return cells.get(key(p)); };
  const describe = (b) => b?.typeId === "x:thing" ? { identity: "x:thing", supports: [{ position: { x: b.location.x, y: b.location.y - 1, z: b.location.z }, valid }] }
    : b?.typeId === "x:door_top" ? { identity: "x:door_top", supports: [{ position: { x: b.location.x, y: b.location.y - 2, z: b.location.z }, valid }] } : undefined;
  let queued = [];
  const support = createNeighborSupport({ describe, read, maxRemovals, maxReads, runJob: (job) => queued.push(job),
    remove: (b, reason) => { removed.push([key(b.location), reason]); put(b.location, "minecraft:air"); } });
  const drain = () => { while (queued.length) { const job = queued.shift(); let n = 0; while (!job.next().done) n++; steps.push(n); } };
  const at = { x: 1, y: 1, z: 0 }, below = { x: 1, y: 0, z: 0 };
  put(below, "minecraft:stone"); put(at, "x:thing");
  const event = (before, after, direction = "Down", block = cells.get(key(at))) => ({ block, dimension,
    getChanges: () => [{ direction, previousPermutation: { type: { id: before } }, blockPermutation: { type: { id: after } } }] });
  return { support, put, cells, removed, reads, steps, drain, at, below, event, pending: () => support.pending() };
}
const tests = [];
const test = (name, run) => tests.push({ name, run });

test("stone -> moving block below: one removal, reason support-departed, even when stone replaces it", () => {
  const r = rig(); r.put(r.below, MOVING);
  r.support.onNeighborChanged(r.event("minecraft:stone", MOVING));
  r.put(r.below, "minecraft:stone"); r.drain();
  assert.deepEqual(r.removed, [["1,1,0", "support-departed"]]);
});
test("stone -> piston head: departure; head -> head: nothing; head -> air: invalid support", () => {
  for (const head of ["minecraft:piston_arm_collision", "minecraft:sticky_piston_arm_collision"]) {
    const r = rig(); r.put(r.below, head); r.support.onNeighborChanged(r.event("minecraft:stone", head)); r.drain();
    assert.deepEqual(r.removed, [["1,1,0", "support-departed"]], head);
  }
  { const r = rig(); r.put(r.below, "minecraft:piston_arm_collision");
    r.support.onNeighborChanged(r.event("minecraft:piston_arm_collision", "minecraft:piston_arm_collision")); r.drain();
    assert.deepEqual(r.removed, []); }
  { const r = rig(); r.put(r.below, "minecraft:air"); r.support.onNeighborChanged(r.event("minecraft:piston_arm_collision", "minecraft:air")); r.drain();
    assert.deepEqual(r.removed, [["1,1,0", "invalid-support"]]); }
});
test("a valid replacement keeps the attachment; air removes it", () => {
  { const r = rig(); r.put(r.below, "minecraft:dirt"); r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:dirt")); r.drain();
    assert.deepEqual(r.removed, []); }
  for (const after of ["minecraft:air"]) {
    const r = rig(); r.put(r.below, after); r.support.onNeighborChanged(r.event("minecraft:stone", after)); r.drain();
    assert.deepEqual(r.removed, [["1,1,0", "invalid-support"]], after);
  }
});
test("a change on a non-support side costs no read and removes nothing", () => {
  const r = rig(); r.put(r.below, "minecraft:air"); r.reads.length = 0;
  for (const direction of ["Up", "North", "South", "East", "West"]) r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air", direction));
  r.drain(); assert.deepEqual(r.removed, []); assert.deepEqual(r.reads, []);
});
test("an event for a block with no description reads nothing", () => {
  const r = rig(); r.put(r.at, "minecraft:stone"); r.reads.length = 0;
  r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air")); assert.deepEqual(r.reads, []); assert.equal(r.pending(), 0);
});
test("unknown support (unloaded cell or moving block) does nothing", () => {
  { const r = rig(); r.cells.delete(key(r.below)); r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air")); r.drain(); assert.deepEqual(r.removed, []); }
  { const r = rig(); r.put(r.below, MOVING); r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air")); r.drain(); assert.deepEqual(r.removed, []); }
});
test("a block replaced meanwhile is never removed (live handle shows another identity)", () => {
  const r = rig(); r.put(r.below, "minecraft:air"); const event = r.event("minecraft:stone", "minecraft:air");
  r.support.onNeighborChanged(event); r.put(r.at, "minecraft:stone"); r.drain(); assert.deepEqual(r.removed, []);
});
test("the same event twice, or a departure and an invalid report, remove once", () => {
  const r = rig(); r.put(r.below, "minecraft:air");
  r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air")); r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air"));
  r.support.onNeighborChanged(r.event("minecraft:stone", MOVING)); r.drain();
  assert.equal(r.removed.length, 1); assert.equal(r.removed[0][1], "support-departed", "the stronger reason wins");
});
test("200 queued removals are removed by one job that yields every 16 removals (12 yields)", () => {
  const r = rig({ maxRemovals: 16, maxReads: 128 });
  for (let x = 0; x < 200; x++) {
    r.put({ x, y: 0, z: 5 }, "minecraft:air"); r.put({ x, y: 1, z: 5 }, "x:thing");
    r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air", "Down", r.cells.get(key({ x, y: 1, z: 5 }))));
  }
  assert.equal(r.pending(), 200); r.drain();
  assert.equal(r.removed.length, 200); assert.equal(r.steps.length, 1, "one job"); assert.equal(r.steps[0], 12, "13 steps of <= 16 removals");
});
test("the read budget also ends a step: 4 reads per step with 1 read per entry yields every 4 entries", () => {
  const r = rig({ maxRemovals: 100, maxReads: 4 });
  for (let x = 0; x < 20; x++) {
    r.put({ x, y: 0, z: 5 }, "minecraft:air"); r.put({ x, y: 1, z: 5 }, "x:thing");
    r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air", "Down", r.cells.get(key({ x, y: 1, z: 5 }))));
  }
  r.drain(); assert.equal(r.removed.length, 20); assert.equal(r.steps[0], 4);
});
test("a door's upper half, whose support is two cells down, ignores every neighbour event", () => {
  const r = rig(); const top = { x: 1, y: 2, z: 0 }; r.put(top, "x:door_top"); r.put(r.at, "x:thing");
  r.put(r.below, "minecraft:air"); r.reads.length = 0;
  r.support.onNeighborChanged({ block: r.cells.get(key(top)), dimension: r.cells.get(key(top)).dimension,
    getChanges: () => [{ direction: "Down", previousPermutation: { type: { id: "x:thing" } }, blockPermutation: { type: { id: "minecraft:air" } } }] });
  r.drain(); assert.deepEqual(r.removed, []); assert.deepEqual(r.reads, []);
});
test("check(block) is the stateless rule: invalid support pops at placement, valid or unknown does not", () => {
  { const r = rig(); r.put(r.below, "minecraft:air"); r.support.check(r.cells.get(key(r.at))); r.drain(); assert.deepEqual(r.removed, [["1,1,0", "invalid-support"]]); }
  { const r = rig(); r.support.check(r.cells.get(key(r.at))); r.drain(); assert.deepEqual(r.removed, []); }
  { const r = rig(); r.put(r.below, MOVING); r.support.check(r.cells.get(key(r.at))); r.drain(); assert.deepEqual(r.removed, []); }
});
test("a valid() of undefined means unknown: nothing happens", () => {
  const r = rig({ valid: () => undefined }); r.put(r.below, "minecraft:air");
  r.support.onNeighborChanged(r.event("minecraft:stone", "minecraft:air")); r.support.check(r.cells.get(key(r.at))); r.drain();
  assert.deepEqual(r.removed, []);
});

for (const { name, run } of tests) { run(); console.log(`PASS ${name}`); }
console.log(`${tests.length} shared support_neighbor regressions passed.`);
