// Execute production growth/decay/use handlers with bounded fake worlds; no village/worldgen simulation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as rules from '../lothlorien_bp/scripts/tree_interaction_rules.js';
import * as greatRules from '../lothlorien_bp/scripts/great_mallorn_rules.js';
import * as decayRules from '../lothlorien_bp/scripts/leaf_decay.js';
import * as worldUtil from '../lothlorien_bp/scripts/world_util.js';
import { SUPPORT_POLICIES } from '../lothlorien_bp/scripts/support_policies.js';
const read = p => JSON.parse(readFileSync(new URL('../lothlorien_bp/' + p, import.meta.url), 'utf8'));
const SOURCE = readFileSync(new URL('../lothlorien_bp/scripts/trees.js', import.meta.url), 'utf8')
  .replace(/^import \{([^}]+)\} from "[^"]+";/gm, 'const {$1} = globalThis.__tree;');
const DEFERRED = readFileSync(new URL('../lothlorien_bp/scripts/deferred_use.js', import.meta.url), 'utf8')
  .replace(/^import \{([^}]+)\} from "[^"]+";/gm, 'const {$1} = globalThis.__tree;');
const SAPLING = 'tel_lothlorien:mallorn_acorn', LEAF = 'tel_lothlorien:mallorn_leaves', PERSISTENT = 'tel_lothlorien:persistent', STAGE = 'tel_lothlorien:stage';
const DECAY = 'tel_lothlorien:decay';
let count = 0;
const perm = (id, states = {}) => ({ type: { id }, getState: k => states[k], getAllStates: () => ({ ...states }),
  matches: (other, values) => other === id && JSON.stringify(values) === JSON.stringify(states),
  withState: (k, v) => perm(id, { ...states, [k]: v }) });
const meal = (amount = 3, name = '') => ({ typeId: 'minecraft:bone_meal', amount, name,
  clone() { const copy = meal(this.amount, this.name); copy.typeId = this.typeId; return copy; },
  isStackableWith(o) { return o.typeId === this.typeId && o.name === this.name; } });
async function scenario(name, body, file = 'trees.js') {
  const blocks = new Map(), components = new Map(), handlers = [], queue = [], jobs = [], commands = [], particles = [], sounds = [];
  const intervals = new Map(), events = {};
  let nextRun = 1;
  let reads = 0, nwrites = 0, unloaded, thrown, rejectJob = false;
  const placements = [];
  const key = p => `${p.x},${p.y},${p.z}`;
  const dim = { id: 'overworld', getBlock(p) {
    reads++; if (thrown?.(p)) throw Error('unloaded'); if (unloaded?.(p)) return undefined;
    return blocks.get(key(p)) ?? block('minecraft:air', {}, p);
  }, runCommand(c) { commands.push(c); }, spawnParticle(...a) { particles.push(a); }, playSound(...a) { sounds.push(a); } };
  function block(id, states = {}, location = { x: 0, y: 64, z: 0 }, light = 15) {
    const b = { typeId: id, permutation: perm(id, states), location, ...location, dimension: dim, isAir: id === 'minecraft:air',
      getLightLevel: () => light, setPermutation(p) { this.permutation = p; this.typeId = p.type.id;
        this.isAir = this.typeId === 'minecraft:air'; this.writes = (this.writes ?? 0) + 1; nwrites++; } };
    blocks.set(key(location), b); return b;
  }
  const system = { currentTick: 0, beforeEvents: { startup: { subscribe(fn) { fn({ blockComponentRegistry: {
    registerCustomComponent(id, c) { components.set(id, c); } } }); } } }, run: fn => queue.push(fn),
    runJob(gen) { if (rejectJob) throw Error('job rejected'); jobs.push(gen); },
    runInterval(fn) { intervals.set(nextRun, fn); return nextRun++; }, clearRun(id) { intervals.delete(id); } };
  const tree = { logs: Array.from({ length: 7 }, (_, y) => ({ x: 0, y, z: 0, face: 'up' })),
    leaves: Array.from({ length: 230 }, (_, x) => ({ x: x + 1, y: 6, z: 0 })) };
  globalThis.__tree = { ...worldUtil, EquipmentSlot: { Mainhand: 'main' }, GameMode: { Creative: 'creative' } };
  const deferred = await import(`data:text/javascript;base64,${Buffer.from(DEFERRED).toString('base64')}#d${count}`);
  globalThis.__tree = { ...rules, ...greatRules, ...decayRules, ...worldUtil, ...deferred, swingArm: p => { p.swings = (p.swings ?? 0) + 1; }, message: () => 'localized', system, world: {
    beforeEvents: { playerInteractWithBlock: { subscribe: fn => handlers.push(fn) } },
    afterEvents: { playerPlaceBlock: { subscribe(fn, options) { events.playerPlace = { fn, options }; } },
      playerBreakBlock: { subscribe(fn, options) { events.playerBreak = { fn, options }; } },
      blockExplode: { subscribe(fn) { events.explode = fn; } } }, structureManager: {
      get: () => ({ getBlockPermutation: p => perm(p.x < 11 && p.y === 0 ? 'tel_lothlorien:mallorn_log' : 'minecraft:structure_void') }),
      place: (...args) => placements.push(args),
    } },
    BlockPermutation: { resolve: perm }, EquipmentSlot: { Mainhand: 'main' }, GameMode: { Creative: 'creative' },
    makeRandom() {}, buildSmallMallornGen: function* () { yield { height: tree.height ?? 7 }; return tree; }, buildBigMallornGen: function* () { yield { height: tree.height ?? 7 }; return tree; }, repeatedUse: () => false,
    hangBloom: () => false, treeBloomCount: () => 0 };
  const source = file === 'trees.js' ? SOURCE : readFileSync(new URL('../lothlorien_bp/scripts/' + file, import.meta.url), 'utf8')
    .replace(/^import \{([\s\S]*?)\} from "[^"]+";/gm, 'const {$1} = globalThis.__tree;');
  const runtime = await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}#${count}`);
  delete globalThis.__tree;
  const plant = (stage = 0) => { block('minecraft:grass_block', {}, { x: 0, y: 63, z: 0 }); return block(SAPLING, { [STAGE]: stage }); };
  const player = () => {
    const p = { held: meal(), selectedSlotIndex: 0, mode: 'survival', getGameMode() { return this.mode; },
      getComponent() { return { getEquipmentSlot: () => ({ getItem: () => p.held?.clone(),
        get amount() { return p.held.amount; }, set amount(n) { p.held.amount = n; }, setItem(i) { p.held = i; } }) }; } };
    return p;
  };
  const click = (b, p, first = true) => { const e = { block: b, player: p, itemStack: p.held.clone(), isFirstEvent: first }; handlers[0](e); return e; };
  const random = Math.random; Math.random = () => 0;
  try { await body({ block, plant, player, click, dim, system, runtime, commands, particles, sounds, jobs, tree, placements,
    tick: b => components.get('tel_lothlorien:sapling').onRandomTick({ block: b }),
    greatTick: b => components.get('tel_lothlorien:great_sprout').onRandomTick({ block: b }),
    place: p => components.get('tel_lothlorien:leaves').beforeOnPlayerPlace(p),
    // the engine destroyed a block: Mallorn leaves / Mallorn wood report through onBreak, vanilla parts through events
    leafBroken: (location, decay = 0) => components.get('tel_lothlorien:leaves').onBreak({ block: { location }, dimension: dim,
      brokenBlockPermutation: perm(LEAF, { [PERSISTENT]: false, [DECAY]: decay }) }),
    placed: location => events.playerPlace.fn({ block: { location }, dimension: dim }),
    // the native random tick of a marked leaf (tel_lothlorien:leaf_decaying lives only in DECAY 1/2 permutations)
    decayTick: b => components.get('tel_lothlorien:leaf_decaying').onRandomTick({ block: b, dimension: dim }),
    decayOf: location => dim.getBlock(location).permutation.getState(DECAY) ?? 0,
    woodBroken: location => components.get('tel_lothlorien:tree_part').onBreak({ block: { location }, dimension: dim }),
    vanillaBroken: location => events.playerBreak.fn({ block: { location }, dimension: dim }),
    exploded: (location, id) => events.explode({ block: { location }, dimension: dim, explodedBlockPermutation: perm(id) }),
    events, intervals, components,
    advance: n => { for (let i = 0; i < n; i++) { system.currentTick++; for (const fn of [...intervals.values()]) fn(); } },
    flush: () => { while (queue.length) queue.shift()(); }, finish: () => { for (const job of jobs) while (!job.next().done) {} },
    unload: fn => { unloaded = fn; }, throwRead: fn => { thrown = fn; }, rejectJob: value => { rejectJob = value; }, reads: () => reads, writeCount: () => nwrites,
  }); } finally { Math.random = random; }
  count++; console.log('ok   leaf/tree interactions: ' + name);
}

await scenario('random growth checks light above and valid soil; unreadable light postpones growth', e => {
  const b = e.plant(); e.block('minecraft:air', {}, { x: 0, y: 65, z: 0 }, 8);
  e.tick(b); assert.equal(b.permutation.getState(STAGE), 0);
  e.block('minecraft:air', {}, { x: 0, y: 65, z: 0 }, 9); e.tick(b); assert.equal(b.permutation.getState(STAGE), 1);
  e.block('minecraft:stone', {}, { x: 0, y: 63, z: 0 }); e.tick(b); assert.equal(e.jobs.length, 0);
  e.block('minecraft:mycelium', {}, { x: 0, y: 63, z: 0 });
  e.throwRead(p => p.y === 65); e.tick(b); assert.equal(e.jobs.length, 0);
});
await scenario('bone meal works in darkness and consumes once after a guarded completion', e => {
  const b = e.plant(), p = e.player(); e.block('minecraft:air', {}, { x: 0, y: 65, z: 0 }, 0);
  assert.equal(e.click(b, p).cancel, true); e.click(b, p, false); e.flush();
  assert.equal(p.held.amount, 2); assert.equal(b.permutation.getState(STAGE), 1); assert.equal(e.particles.length, 1);
  assert.deepEqual(e.sounds, [['item.bone_meal.use', { x: .5, y: 64.5, z: .5 }]]);
});
await scenario('a changed held item type or target cannot consume or grow', e => {
  for (const mutate of [p => { p.held.typeId = 'minecraft:diamond'; },
    () => { e.block('minecraft:stone'); }]) {
    const b = e.plant(), p = e.player(); e.click(b, p); mutate(p); e.flush();
    assert.equal(p.held.amount, 3); assert.equal(e.particles.length, 0); assert.equal(e.sounds.length, 0);
  }
});
await scenario('job scheduling failure releases ordinary growth reservations', e => {
  const b = e.plant(1); e.rejectJob(true); assert.equal(e.runtime.growTree(b, 1), false);
  e.rejectJob(false); assert.equal(e.runtime.growTree(b, 2), true); e.finish();
});
await scenario('creative meal is retained and two players cannot advance the same snapshot twice', e => {
  const b = e.plant(), p = e.player(); p.mode = 'creative'; e.click(b, p); e.click(b, e.player()); e.flush();
  assert.equal(p.held.amount, 3); assert.equal(e.particles.length, 1); assert.equal(b.permutation.getState(STAGE), 1);
});
await scenario('tree growth reserves saplings, rechecks job start and refuses obstructed trunks', e => {
  let b = e.plant(1); assert.equal(e.runtime.growTree(b, 1), true); assert.equal(e.runtime.growTree(b, 2), false);
  e.block('minecraft:stone'); e.finish(); assert.equal(b.writes, undefined);
  b = e.plant(1); e.block('minecraft:glass', {}, { x: 0, y: 67, z: 0 });
  assert.equal(e.runtime.growTree(b, 1), false); assert.equal(b.typeId, SAPLING);
});
await scenario('2x2 overlap and invalid member soil abort safely and release every reservation', e => {
  const b = e.plant(1), members = [b];
  for (const [x, z] of [[1, 0], [0, 1], [1, 1]]) {
    e.block('minecraft:dirt', {}, { x, y: 63, z }); members.push(e.block(SAPLING, { [STAGE]: 1 }, { x, y: 64, z }));
  }
  assert.equal(e.runtime.growTree(b, 1, true), true);
  for (const member of members) assert.equal(e.runtime.growTree(member, 2), false);
  e.block('minecraft:stone', {}, { x: 1, y: 63, z: 1 }); e.finish();
  for (const member of members) assert.equal(member.writes, undefined);
  const p = e.player(); e.click(b, p); e.flush(); assert.equal(p.held.amount, 2, 'bone meal is spent like on any sapling');
  for (const member of members) assert.equal(member.writes, undefined);
  e.block('minecraft:dirt', {}, { x: 1, y: 63, z: 1 });
  for (const member of members) assert.equal(e.runtime.growTree(member, 3), true, 'all reservations were released');
});
await scenario('growth accepts other species leaves, converts grass, protects later canopy construction', e => {
  const b = e.plant(1); e.block('minecraft:oak_leaves', {}, { x: 0, y: 67, z: 0 });
  assert.equal(e.runtime.growTree(b, 1), true); assert.equal(e.jobs[0].next().done, false);
  assert.equal(b.typeId, 'tel_lothlorien:mallorn_log'); assert.equal(e.dim.getBlock({ x: 0, y: 63, z: 0 }).typeId, 'minecraft:dirt');
  const house = e.block('minecraft:glass', {}, { x: 220, y: 70, z: 0 }); e.finish(); assert.equal(house.writes, undefined);
});
{
  // the cooperative generators: the first yield reports the trunk height, the result equals the sync builders', every other yield is a plain step
  const gens = await import('../lothlorien_bp/scripts/mallorn_tree.js');
  let yields = 0;
  for (let seed = 1; seed <= 120; seed++) for (const [gen, sync, cells] of [[gens.buildSmallMallornGen, gens.buildSmallMallorn, 1], [gens.buildBigMallornGen, gens.buildBigMallorn, 4]]) {
    const g = gen(gens.makeRandom(seed)), first = g.next();
    let r = first; while (!r.done) { r = g.next(); if (!r.done) yields++; }
    assert.equal(first.value.height * cells, r.value.logs.filter(c => c.face === 'up' && c.x >= 0 && c.x <= 1 && c.z >= 0 && c.z <= 1).length, `seed ${seed}: reported trunk height`);
    assert.deepEqual(r.value, sync(gens.makeRandom(seed)), `seed ${seed}: same tree as the sync builder`);
  }
  assert.ok(yields > 120 * 30, 'the crown is drawn in many small steps');
  count++; console.log('ok   leaf/tree interactions: Mallorn generators report the trunk first and draw the crown in small steps');
}
const at = x => ({ x, y: 64, z: 0 });
// Job step budget (owner rule, tablet target: no script call longer than a few ms): between two yields a trees.js job makes at most
// 128 native reads and 16 block writes. A counting dimension (reads = getBlock calls, writes = setPermutation calls) measures each step.
const STEP = { reads: 128, writes: 16 };
const budgeted = (e, job) => {
  const worst = { reads: 0, writes: 0, steps: 0 };
  for (;;) {
    const r0 = e.reads(), w0 = e.writeCount(), r = job.next();
    worst.steps++; worst.reads = Math.max(worst.reads, e.reads() - r0); worst.writes = Math.max(worst.writes, e.writeCount() - w0);
    if (r.done) return worst;
  }
};
for (const [name, logs, leaves, trunk, big] of [['small', 46, 348, 13, false], ['big', 172, 1740, 96, true]]) {
  await scenario(`job step budget: a grown ${name} Mallorn (${trunk} trunk cells, ${logs} logs, ${leaves} leaves) stays within 128 reads and 16 writes per step`, e => {
    e.tree.height = big ? 24 : 13;
    e.tree.logs = Array.from({ length: logs }, (_, i) => i < trunk ? (big ? { x: i % 2, y: i >> 2, z: (i >> 1) % 2, face: 'up' } : { x: 0, y: i, z: 0, face: 'up' }) : { x: 2 + (i % 9), y: 20 + Math.floor(i / 9), z: 3, face: 'x' });
    e.tree.leaves = Array.from({ length: leaves }, (_, i) => ({ x: (i % 20) - 10, y: 30 + Math.floor(i / 400), z: Math.floor(i / 20) % 20 - 10 }));
    const b = e.plant(1);
    if (big) for (const [x, z] of [[1, 0], [0, 1], [1, 1]]) { e.block('minecraft:dirt', {}, { x, y: 63, z }); e.block(SAPLING, { [STAGE]: 1 }, { x, y: 64, z }); }
    const r0 = e.reads();
    assert.equal(e.runtime.growTree(b, 1, big), true, name);
    assert.ok(e.reads() - r0 <= STEP.reads, `${name}: the synchronous room check made ${e.reads() - r0} reads (limit ${STEP.reads})`);
    const w = budgeted(e, e.jobs[0]);
    assert.ok(w.reads <= STEP.reads && w.writes <= STEP.writes, `${name}: a growth step made ${w.reads} reads / ${w.writes} writes (limit ${STEP.reads} / ${STEP.writes})`);
    assert.ok(w.steps >= leaves / STEP.writes / 2, `${name}: the growth ran in ${w.steps} steps`);
    console.log(`     tree growth ${name}: ${w.steps} steps, worst step ${w.reads} reads / ${w.writes} writes`);
  });
}
await scenario('job step budget: a leaf search over a 3,000-leaf crown (search, then marks) stays within 128 reads and 16 writes per step', e => {
  for (let x = 0; x < 30; x++) for (let y = 0; y < 10; y++) for (let z = 0; z < 10; z++) e.block(LEAF, { [PERSISTENT]: false }, { x: x + 1, y: 64 + y, z });
  e.woodBroken({ x: 0, y: 64, z: 0 });
  const w = budgeted(e, e.jobs[0]);
  assert.ok(w.reads <= STEP.reads && w.writes <= STEP.writes, `a search step made ${w.reads} reads / ${w.writes} writes (limit ${STEP.reads} / ${STEP.writes})`);
  assert.ok(w.steps > 20, `the search ran in ${w.steps} steps`);
  let marked = 0; for (let x = 0; x < 30; x++) for (let y = 0; y < 10; y++) for (let z = 0; z < 10; z++) if (e.decayOf({ x: x + 1, y: 64 + y, z }) > 0) marked++;
  assert.ok(marked > 100, `${marked} leaves marked`);
  console.log(`     leaf search: ${w.steps} steps, worst step ${w.reads} reads / ${w.writes} writes, ${marked} leaves marked`);
});
await scenario('1,000-block blast: the explosion callbacks only note positions (no native read), one search job at a time works through them in steps of <= 128 reads and 16 writes, marking only leaves a single search over all of them finds', e => {
  // an oak log block (x 0..9, y 64..73, z 0..9) was blown away; 2,100 natural Mallorn leaves hung on it (x 10..30)
  const origins = [], leaves = [];
  for (let x = 0; x < 10; x++) for (let y = 0; y < 10; y++) for (let z = 0; z < 10; z++) origins.push({ x, y: 64 + y, z });
  for (let x = 10; x <= 30; x++) for (let y = 0; y < 10; y++) for (let z = 0; z < 10; z++) { leaves.push({ x, y: 64 + y, z }); e.block(LEAF, { [PERSISTENT]: false }, { x, y: 64 + y, z }); }
  const classify = (x, y, z) => { const b = e.dim.getBlock({ x, y, z }); return b.typeId === LEAF ? decayRules.DECAYABLE : decayRules.OTHER; };
  const oracle = new Map(); // the marks one search over every origin would set (the old per-cell calls ended in the same decisions)
  { const g = decayRules.findDecay(classify, origins, 1e9); let r; while (!(r = g.next()).done); for (const l of r.value) oracle.set(`${l.x},${l.y},${l.z}`, l.frontier ? 2 : 1); }
  assert.equal(oracle.size, 1000, 'the 10 leaf columns within LEAF_REACH of the blast are decided');
  const r0 = e.reads(), w0 = e.writeCount();
  for (const location of origins) e.exploded(location, 'minecraft:oak_log');
  assert.equal(e.reads() - r0, 0, 'the callbacks read nothing');
  assert.equal(e.writeCount() - w0, 0, 'the callbacks write nothing');
  assert.equal(e.jobs.length, 1, 'one search job runs at a time');
  let worst = { reads: 0, writes: 0, steps: 0 };
  for (const job of e.jobs) { const w = budgeted(e, job); worst = { reads: Math.max(worst.reads, w.reads), writes: Math.max(worst.writes, w.writes), steps: worst.steps + w.steps }; }
  assert.ok(worst.reads <= STEP.reads && worst.writes <= STEP.writes, `a step made ${worst.reads} reads / ${worst.writes} writes (limit ${STEP.reads} / ${STEP.writes})`);
  // This is the per-cell behaviour of before (treePartChanged is unchanged), not the single search: batches decide leaves near
  // their own origins and mark a leaf next to an undecided one as frontier (2), whose own break starts the next search.
  // So nothing outside what the single search decides is marked, and the frontier carries the rest on.
  let marked = 0, frontier = 0;
  for (const l of leaves) {
    const v = e.decayOf(l);
    if (v > 0) { marked++; if (v === 2) frontier++; assert.ok(oracle.has(`${l.x},${l.y},${l.z}`), `leaf ${l.x},${l.y},${l.z} marked without being cut off`); }
  }
  assert.ok(marked >= 800 && frontier > 0, `${marked} leaves marked, ${frontier} frontier`);
  console.log(`     tree blast (1,000 exploded logs, ${marked} leaves marked): ${worst.steps} steps, worst step ${worst.reads} reads / ${worst.writes} writes`);
});
await scenario('mixed species bridge and stripped vanilla wood keep a leaf; breaking that wood marks it', e => {
  e.block(LEAF, { [PERSISTENT]: false });
  e.block('minecraft:oak_leaves', {}, at(1)); e.block('tel_lothlorien:mallorn_golden_leaves', {}, at(2));
  e.block('minecraft:stripped_birch_wood', {}, at(3));
  e.leafBroken(at(-1)); e.finish(); assert.equal(e.decayOf(at(0)), 0);
  assert.ok(e.events.playerBreak.options.blockTypes.includes('minecraft:stripped_birch_wood'), 'vanilla wood is filtered in');
  assert.ok(!e.events.playerBreak.options.blockTypes.some(id => id.startsWith('tel_lothlorien:')), 'Mallorn parts use onBreak');
  e.block('minecraft:air', {}, at(3)); e.vanillaBroken(at(3)); e.finish();
  assert.equal(e.decayOf(at(0)), 1, 'marked only: the native random tick breaks it later');
  assert.deepEqual(e.commands, []); assert.equal(e.intervals.size, 0, 'no script timer');
  e.decayTick(e.dim.getBlock(at(0))); assert.deepEqual(e.commands, ['setblock 0 64 0 air destroy']);
});
await scenario('persistent leaves are never marked, a lone natural one is, an unreadable neighbour keeps it', e => {
  const b = e.block(LEAF, { [PERSISTENT]: false }); const placement = { permutationToPlace: b.permutation };
  e.place(placement); assert.equal(placement.permutationToPlace.getState(PERSISTENT), true);
  b.permutation = placement.permutationToPlace; e.woodBroken(at(1)); e.finish(); assert.equal(e.decayOf(at(0)), 0);
  b.permutation = perm(LEAF, { [PERSISTENT]: false }); e.throwRead(p => p.x === -1); e.woodBroken(at(1)); e.finish();
  assert.equal(e.decayOf(at(0)), 0);
  e.throwRead(undefined); e.woodBroken(at(1)); e.finish(); assert.equal(e.decayOf(at(0)), 1);
});
await scenario('explosions of vanilla wood count, other blocks start nothing', e => {
  e.block(LEAF, { [PERSISTENT]: false });
  e.exploded(at(1), 'minecraft:stone'); e.finish(); assert.equal(e.jobs.length, 0, 'other blocks start no search');
  e.exploded(at(1), 'minecraft:oak_log'); e.finish(); assert.equal(e.jobs.length, 1); assert.equal(e.decayOf(at(0)), 1);
});
await scenario('a decided leaf breaking starts no new search; a frontier leaf continues a long cut-off branch', e => {
  for (let x = 1; x <= 25; x++) e.block(LEAF, { [PERSISTENT]: false }, at(x));
  e.woodBroken(at(0)); e.finish();
  const marked = x => e.decayOf(at(x));
  assert.deepEqual(Array.from({ length: 25 }, (_, i) => marked(i + 1)),
    [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0]);
  const jobs = e.jobs.length;
  for (let x = 1; x < 10; x++) { e.block('minecraft:air', {}, at(x)); e.leafBroken(at(x), 1); }
  assert.equal(e.jobs.length, jobs, 'decided leaves do not search again');
  e.block('minecraft:air', {}, at(10)); e.leafBroken(at(10), 2); e.finish();
  assert.equal(e.jobs.length, jobs + 1, 'the frontier leaf continues');
  assert.deepEqual(Array.from({ length: 15 }, (_, i) => marked(i + 11)), [1, 1, 1, 1, 1, 1, 1, 1, 1, 2, 0, 0, 0, 0, 0]);
});
await scenario('a placed log clears the marks over the whole reach; a placed leaf bridges; placement is filtered', e => {
  for (let x = 1; x <= 14; x++) e.block(LEAF, { [PERSISTENT]: false }, at(x));
  e.woodBroken(at(0)); e.finish();
  assert.ok([1, 2, 3, 4, 5, 6, 7, 8, 9, 10].every(x => e.decayOf(at(x)) > 0));
  e.block('tel_lothlorien:mallorn_log', {}, at(15)); e.placed(at(15)); e.finish();
  assert.deepEqual(Array.from({ length: 14 }, (_, i) => e.decayOf(at(i + 1))), [1, 1, 1, 1, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0],
    'leaves 5..14 are within 10 steps of the new log: all unmarked, through still-marked leaves');
  // a placed persistent leaf next to wood carries the connection one step shorter
  e.block('minecraft:oak_log', {}, at(-2)); e.block(LEAF, { [PERSISTENT]: true }, at(-1)); e.block(LEAF, { [PERSISTENT]: false, [DECAY]: 1 }, at(0));
  e.placed(at(-1)); e.finish();
  assert.deepEqual([0, 1, 2, 3, 4].map(x => e.decayOf(at(x))), [0, 0, 0, 0, 0]);
  const types = e.events.playerPlace.options.blockTypes;
  assert.ok(types.includes('tel_lothlorien:mallorn_log') && types.includes('minecraft:oak_leaves') && !types.includes('minecraft:stone'));
});
await scenario('Great sprout checks above-light and soil and preserves its no-bone-meal rule', e => {
  e.plant(); const b = e.block(greatRules.SPROUT_ID, { [STAGE]: 0 });
  e.block('minecraft:air', {}, { x: 0, y: 65, z: 0 }, 8); e.greatTick(b); assert.equal(b.writes, undefined);
  e.block('minecraft:air', {}, { x: 0, y: 65, z: 0 }, 9); e.greatTick(b); assert.equal(b.permutation.getState(STAGE), 1);
  e.block('minecraft:stone', {}, { x: 0, y: 63, z: 0 }); e.greatTick(b); assert.equal(e.jobs.length, 0);
  const p = e.player(); p.sendMessage = () => {}; assert.equal(e.click(b, p).cancel, true); e.flush(); assert.equal(p.held.amount, 3);
}, 'great_mallorn.js');
await scenario('Great placement rechecks soil, light and target after yielded structure reads', e => {
  for (const mutate of [() => e.block('minecraft:stone', {}, { x: 0, y: 63, z: 0 }),
    () => e.block('minecraft:air', {}, { x: 0, y: 65, z: 0 }, 0), () => e.block('minecraft:stone')]) {
    e.plant(); const b = e.block(greatRules.SPROUT_ID, { [STAGE]: 1 });
    e.block('minecraft:air', {}, { x: 0, y: 65, z: 0 }, 15); e.greatTick(b);
    const job = e.jobs.at(-1); assert.equal(job.next().done, false); mutate(); while (!job.next().done) {}
    assert.equal(e.placements.length, 0);
  }
}, 'great_mallorn.js');

for (const name of ['mallorn_leaves', 'mallorn_golden_leaves']) {
  const id = 'tel_lothlorien:' + name, item = read('items/' + name + '.json')['minecraft:item'], block = read('blocks/' + name + '.json')['minecraft:block'];
  assert.equal(item.description.identifier, id); assert.equal(item.components['minecraft:block_placer'].replace_block_item, true);
  assert.equal(item.components['minecraft:block_placer'].block, id); assert.equal(item.components['minecraft:icon'], undefined, 'retain cube rendering');
  assert.equal(item.components['minecraft:display_name'].value, 'tile.' + id + '.name');
  assert.equal(item.components['minecraft:compostable'].composting_chance, 30);
  assert.deepEqual(item.description.menu_category, block.description.menu_category);
  assert.equal(block.components['minecraft:chest_obstruction'].obstruction_rule, 'never');
  const recipe = read('recipes/furnace_' + name + '.json')['minecraft:recipe_furnace'];
  assert.equal(recipe.input, id); assert.equal(recipe.output, 'tel_lothlorien:mallorn_leaf_carpet'); assert.deepEqual(recipe.tags, ['furnace']);
  for (const locale of ['en_US', 'cs_CZ', 'es_ES', 'es_MX', 'pt_PT', 'pt_BR', 'de_DE', 'fr_FR', 'pl_PL']) {
    assert.ok(readFileSync(new URL('../lothlorien_rp/texts/' + locale + '.lang', import.meta.url), 'utf8').includes('tile.' + id + '.name='));
  }
}
assert.equal(read('items/mallorn_acorn.json')['minecraft:item'].components['minecraft:fuel'].duration, 5);
const nut = read('items/great_mallorn_nut.json')['minecraft:item'].components;
assert.equal(nut['minecraft:fuel'], undefined); assert.equal(nut['minecraft:compostable'], undefined);
for (const name of ['mallorn_acorn', 'great_mallorn_nut']) {
  const soils = read('blocks/' + name + '.json')['minecraft:block'].components['minecraft:placement_filter'].conditions[0].block_filter;
  assert.deepEqual(new Set(soils), rules.SAPLING_SOILS); assert.deepEqual(SUPPORT_POLICIES['tel_lothlorien:' + name].allowed, soils);
}
// Pottable, and the seed item is the block's own item: a pot, a break or a pick-block gives the acorn or nut back.
for (const name of ['mallorn_acorn', 'great_mallorn_nut']) {
  assert.ok(read('blocks/' + name + '.json')['minecraft:block'].components['minecraft:flower_pottable'], name);
  assert.deepEqual(read('items/' + name + '.json')['minecraft:item'].components['minecraft:block_placer'], { block: 'tel_lothlorien:' + name, replace_block_item: true });
}
assert.equal(read('blocks/mallorn_golden_leaves.json')['minecraft:block'].components['tel_lothlorien:leaves'], undefined);
// Event-driven decay: leaves have no random tick; every Mallorn wood form and golden leaves report destruction.
for (const name of ['mallorn_log', 'mallorn_wood', 'mallorn_stripped_log', 'mallorn_stripped_wood', 'mallorn_golden_leaves']) {
  assert.deepEqual(read('blocks/' + name + '.json')['minecraft:block'].components['tel_lothlorien:tree_part'], {}, name);
}
assert.deepEqual(read('blocks/mallorn_leaves.json')['minecraft:block'].components['tel_lothlorien:leaves'], {});
{
  const leaves = read('blocks/mallorn_leaves.json')['minecraft:block'];
  assert.deepEqual(leaves.description.states[DECAY], [0, 1, 2]);
  assert.equal(leaves.components['tel_lothlorien:leaf_decaying'], undefined, 'ordinary leaves have no random tick');
  // A permutation's custom components replace the base list: the marked states repeat tel_lothlorien:leaves, or its
  // onBreak (frontier continuation) never runs for a decaying leaf (configure_support.py).
  assert.deepEqual(leaves.permutations, [{ condition: "q.block_state('tel_lothlorien:decay') > 0",
    components: { 'tel_lothlorien:leaf_decaying': {}, 'tel_lothlorien:leaves': {} } }]);
}
assert.equal(read('blocks/mallorn_leaves.json')['minecraft:block'].components['tel_lothlorien:tree_part'], undefined);
console.log(`ok   leaf/tree interactions: native item/data/render/localization contracts (${++count} groups)`);
