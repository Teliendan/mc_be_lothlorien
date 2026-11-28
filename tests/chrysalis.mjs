// Chrysalis: block JSON, rules, the real growth and Golden Dandelion handlers in a small fake world, the hatched
// butterfly and the squirrel gift table. Run independently or via tests/run.mjs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { bp } from './test_helpers.mjs';
import * as rules from '../lothlorien_bp/scripts/chrysalis_rules.js';
import * as worldUtil from '../lothlorien_bp/scripts/world_util.js';

const R = (path) => new URL(`../lothlorien_rp/${path}`, import.meta.url);
const block = () => bp('blocks/chrysalis.json')['minecraft:block'];
const butterfly = () => bp('entities/butterfly.json')['minecraft:entity'];
const ID = 'lothlorien:chrysalis';
let failed = 0;
async function test(name, body) {
  try { await body(); console.log(`ok   ${name}`); }
  catch (error) { failed++; console.log(`FAIL ${name}\n     ${error.stack ?? error.message}`); }
}

// ---- fakes ----
const perm = (id, states = {}) => ({ type: { id }, getState: key => states[key], getAllStates: () => ({ ...states }),
  withState: (key, value) => perm(id, { ...states, [key]: value }) });
let serial = 0;
async function load(file, context) {
  globalThis.__chrysalis = context;
  const source = readFileSync(new URL('../lothlorien_bp/scripts/' + file, import.meta.url), 'utf8')
    .replace(/^import \{([\s\S]*?)\} from "[^"]+";/gm, 'const {$1} = globalThis.__chrysalis;');
  try { return await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}#${serial++}`); }
  finally { delete globalThis.__chrysalis; }
}
async function scenario(body) {
  const components = new Map(), spawns = [], sounds = [], particles = [], invalidated = [];
  let tick = 0, timeOfDay = 6000, badSound = false, badParticle = false;
  const dim = { id: 'overworld',
    spawnEntity(id, at, options) { spawns.push({ id, at, options }); },
    playSound(...args) { if (badSound) throw Error('sound'); sounds.push(args); },
    spawnParticle(...args) { if (badParticle) throw Error('particle'); particles.push(args); } };
  const system = { get currentTick() { return tick; }, beforeEvents: { startup: {
    subscribe: fn => fn({ blockComponentRegistry: { registerCustomComponent: (id, c) => components.set(id, c) } }) } } };
  const world = { getTimeOfDay: () => timeOfDay, afterEvents: { playerLeave: { subscribe() {} } } };
  const context = { ...rules, ...worldUtil, world, system, EquipmentSlot: { Mainhand: 'main' }, GameMode: { Creative: 'creative' },
    supportMotion: { invalidate: (d, l) => invalidated.push(l) } };
  Object.assign(context, await load('deferred_use.js', context));
  Object.assign(context, await load('use_guard.js', context));
  await load('chrysalis.js', context);
  const makeBlock = (states = { 'lothlorien:stage': 0, 'lothlorien:paused': false, 'minecraft:block_face': 'up' }) => {
    const b = { typeId: ID, permutation: perm(ID, states), location: { x: 1, y: 64, z: 2 }, dimension: dim, writes: 0,
      setPermutation(p) { this.permutation = p; this.typeId = p.type.id; this.writes++; },
      setType(id) { this.permutation = perm(id); this.typeId = id; this.writes++; },
      center() { return { x: 1.5, y: 64.5, z: 2.5 }; } };
    return b;
  };
  const player = (item = 'minecraft:golden_dandelion', amount = 3, mode = 'survival') => {
    const p = { id: 'p1', held: item ? { typeId: item, amount } : undefined, mode, getGameMode() { return this.mode; },
      getComponent: () => ({ getEquipmentSlot: () => ({
        getItem: () => p.held, hasItem: () => !!p.held, get typeId() { return p.held?.typeId; },
        get amount() { return p.held.amount; }, set amount(n) { p.held.amount = n; },
        setItem(item) { p.held = item; } }) }) };
    return p;
  };
  await body({ components, spawns, sounds, particles, invalidated, makeBlock, player, dim,
    setTime: t => { timeOfDay = t; }, advance: n => { tick += n; }, breakSound: () => { badSound = true; }, breakParticle: () => { badParticle = true; } });
}
const state = (b, key) => b.permutation.getState(`lothlorien:${key}`);

// ---- 1. block JSON ----
await test('block JSON: states, trait, one growth tick in the unpaused permutation, placements, drops', () => {
  const b = block();
  assert.deepEqual(b.description.states, { 'lothlorien:stage': [0, 1, 2, 3], 'lothlorien:paused': [false, true] });
  assert.deepEqual(b.description.traits, { 'minecraft:placement_position': { enabled_states: ['minecraft:block_face'] } });
  assert.equal(b.components['minecraft:tick'], undefined, 'no base tick: the timer lives in a permutation');
  const ticking = b.permutations.filter(p => p.components['minecraft:tick']);
  assert.equal(ticking.length, 1);
  assert.equal(ticking[0].condition, "!q.block_state('lothlorien:paused')");
  assert.deepEqual(ticking[0].components['minecraft:tick'], { interval_range: rules.STAGE_TICKS, looping: true });
  assert.deepEqual(ticking[0].components['lothlorien:chrysalis_growth'], {});
  const geo = (cond) => b.permutations.find(p => p.condition.includes(cond)).components;
  assert.equal(geo("== 'down'")['minecraft:geometry'], 'geometry.lothlorien.chrysalis_ceiling');
  for (const [face, rot] of [['north', 0], ['west', 90], ['south', 180], ['east', 270]]) {
    const c = geo(`== '${face}'`);
    assert.equal(c['minecraft:geometry'], 'geometry.lothlorien.chrysalis_wall');
    assert.deepEqual(c['minecraft:transformation'].rotation, [0, rot, 0]);
  }
  assert.equal(b.components['minecraft:geometry'], 'geometry.lothlorien.chrysalis_floor');
  for (const s of [1, 2, 3])
    assert.equal(geo(`stage') == ${s}`)['minecraft:material_instances']['*'].texture, `lothlorien:chrysalis_${s}`);
  assert.ok(b.components['lothlorien:chrysalis'] && b.components['lothlorien:motion_support']);
  assert.equal(b.components['minecraft:movable'].movement_type, 'popped');
  assert.equal(b.components['minecraft:liquid_detection'].detection_rules[0].on_liquid_touches, 'popped');
  assert.equal(b.components['minecraft:loot'], undefined, 'default self-drop');
  assert.equal(b.components['minecraft:tags'], undefined, 'no flower tag: bone meal leaves it alone');
  for (const n of ['ceiling', 'floor', 'wall']) assert.ok(existsSync(R(`models/blocks/chrysalis_${n}.geo.json`)), n);
  for (const n of ['blocks/chrysalis_0', 'blocks/chrysalis_1', 'blocks/chrysalis_2', 'blocks/chrysalis_3', 'items/chrysalis'])
    assert.ok(existsSync(R(`textures/${n}.png`)), n);
  const item = bp('items/chrysalis.json')['minecraft:item'];
  assert.deepEqual(item.components['minecraft:block_placer'], { block: ID, replace_block_item: true });
  assert.equal(item.description.menu_category.category, 'nature');
});

// ---- 2. rules ----
await test('rules: daylight window, growth steps, Golden Dandelion pause and reset', () => {
  assert.equal(rules.isDaylight(22999), false); assert.equal(rules.isDaylight(23000), true);
  assert.equal(rules.isDaylight(11999), true); assert.equal(rules.isDaylight(12000), false);
  for (const s of [0, 1, 2]) assert.deepEqual(rules.growthStep(s, 18000), { action: 'advance', stage: s + 1 }, 'development goes on at night');
  assert.equal(rules.growthStep(3, 6000).action, 'hatch');
  assert.equal(rules.growthStep(3, 13000).action, 'wait');
  assert.deepEqual(rules.dandelionUse(false, 2), { paused: true, stage: 2, particle: 'minecraft:pause_mob_growth', sound: 'mob.pause_growth' });
  assert.deepEqual(rules.dandelionUse(true, 2), { paused: false, stage: 0, particle: 'minecraft:reset_mob_growth', sound: 'mob.reset_growth' });
});

// ---- 3. onTick ----
await test('onTick: advance keeps face and paused; hatch removes the block and spawns one butterfly; night waits', async () => {
  await scenario(async e => {
    const grow = e.components.get('lothlorien:chrysalis_growth');
    const b = e.makeBlock({ 'lothlorien:stage': 1, 'lothlorien:paused': false, 'minecraft:block_face': 'north' });
    grow.onTick({ block: b });
    assert.equal(state(b, 'stage'), 2); assert.equal(state(b, 'paused'), false); assert.equal(b.permutation.getState('minecraft:block_face'), 'north');
    const ready = e.makeBlock({ 'lothlorien:stage': 3, 'lothlorien:paused': false, 'minecraft:block_face': 'up' });
    e.setTime(18000); grow.onTick({ block: ready });
    assert.equal(ready.writes, 0); assert.equal(e.spawns.length, 0);
    e.setTime(6000); grow.onTick({ block: ready });
    assert.equal(ready.typeId, 'minecraft:air');
    assert.equal(e.spawns.length, 1);
    assert.deepEqual(e.spawns[0], { id: 'lothlorien:butterfly', at: { x: 1.5, y: 64.5, z: 2.5 }, options: { spawnEvent: 'lothlorien:hatched' } });
    assert.equal(e.sounds.length, 1); assert.equal(e.sounds[0][0], rules.HATCH_SOUND.id);
    assert.deepEqual(e.invalidated, [{ x: 1, y: 64, z: 2 }]);
  });
  await scenario(async e => {
    e.breakSound();
    const ready = e.makeBlock({ 'lothlorien:stage': 3, 'lothlorien:paused': false, 'minecraft:block_face': 'up' });
    e.components.get('lothlorien:chrysalis_growth').onTick({ block: ready });
    assert.equal(ready.typeId, 'minecraft:air'); assert.equal(e.spawns.length, 1, 'a throwing sound leaves the butterfly');
  });
});

// ---- 4. Golden Dandelion ----
await test('onPlayerInteract: pause then reset, Creative keeps the stack, other items do nothing, same-tick repeat once', async () => {
  await scenario(async e => {
    const use = e.components.get(ID);
    const b = e.makeBlock({ 'lothlorien:stage': 2, 'lothlorien:paused': false, 'minecraft:block_face': 'up' });
    const p = e.player();
    use.onPlayerInteract({ block: b, player: p });
    assert.equal(state(b, 'paused'), true); assert.equal(state(b, 'stage'), 2); assert.equal(p.held.amount, 2);
    assert.equal(e.particles[0][0], 'minecraft:pause_mob_growth'); assert.equal(e.sounds[0][0], 'mob.pause_growth');
    use.onPlayerInteract({ block: b, player: p });           // same tick: held-button repeat
    assert.equal(p.held.amount, 2); assert.equal(b.writes, 1);
    e.advance(11);
    use.onPlayerInteract({ block: b, player: p });
    assert.equal(state(b, 'paused'), false); assert.equal(state(b, 'stage'), 0); assert.equal(p.held.amount, 1);
    assert.equal(e.particles[1][0], 'minecraft:reset_mob_growth'); assert.equal(e.sounds[1][0], 'mob.reset_growth');
    assert.equal(b.permutation.getState('minecraft:block_face'), 'up');
    e.advance(11);
    const creative = e.player('minecraft:golden_dandelion', 3, 'creative');
    use.onPlayerInteract({ block: b, player: creative });
    assert.equal(state(b, 'paused'), true); assert.equal(creative.held.amount, 3);
    e.advance(11);
    for (const other of [e.player('minecraft:dandelion'), e.player('minecraft:bone_meal'), e.player(null)]) {
      const before = b.writes, amount = other.held?.amount;
      use.onPlayerInteract({ block: b, player: other });
      assert.equal(b.writes, before); assert.equal(other.held?.amount, amount);
    }
    use.onPlayerInteract({ block: b, player: undefined });
  });
  await scenario(async e => {                                // a failing particle or sound keeps the state change
    e.breakParticle(); e.breakSound();
    const b = e.makeBlock(); const p = e.player();
    e.components.get(ID).onPlayerInteract({ block: b, player: p });
    assert.equal(state(b, 'paused'), true); assert.equal(p.held.amount, 2);
  });
});

// ---- 5. butterfly ----
await test('butterfly: hatched variant with a home, re-homing on release, wild butterflies unchanged', () => {
  const e = butterfly();
  assert.deepEqual(e.description.properties['lothlorien:hatched'], { type: 'bool', default: false });
  const home = e.component_groups['lothlorien:home_birth'];
  assert.equal(home['minecraft:home'].restriction_radius, rules.HOME_RADIUS);
  assert.equal(home['minecraft:home'].restriction_type, 'random_movement');
  assert.ok(home['minecraft:behavior.move_towards_home_restriction']);
  assert.equal(e.components['minecraft:home'], undefined); assert.equal(e.components['minecraft:behavior.move_towards_home_restriction'], undefined);
  assert.deepEqual(e.events['minecraft:entity_spawned'], { trigger: 'lothlorien:pick_wing' });
  const [pick, set] = e.events['lothlorien:hatched'].sequence;
  assert.deepEqual(pick, { trigger: 'lothlorien:pick_wing' });
  assert.deepEqual(set.set_property, { 'lothlorien:hatched': true }); assert.deepEqual(set.set_home_position, {});
  assert.deepEqual(set.add.component_groups, ['lothlorien:kept', 'lothlorien:home_birth']);
  const wings = e.events['lothlorien:pick_wing'].randomize;
  assert.equal(wings.length, 8);
  wings.forEach((w, i) => { assert.equal(w.weight, 1); assert.equal(w.set_property['lothlorien:wing'], i); });
  assert.deepEqual(e.components['minecraft:leashable'], { on_leash: { event: 'lothlorien:leashed', target: 'self' },
    on_unleash: { event: 'lothlorien:rehome', target: 'self' } });
  assert.deepEqual(e.events['lothlorien:leashed'], { remove: { component_groups: ['lothlorien:home_birth'] } });
  const rehome = e.events['lothlorien:rehome'].sequence[0];
  assert.deepEqual(rehome.filters, { test: 'bool_property', domain: 'lothlorien:hatched' });
  assert.ok(rehome.set_home_position && rehome.add.component_groups.includes('lothlorien:home_birth'));
  assert.equal(e.components['minecraft:behavior.tempt'].items.length, 31);
  assert.equal(e.components['minecraft:healable'].items.length, 31);
  assert.ok(e.events['lothlorien:fed']);
});

// ---- 6. gift table ----
await test('squirrel gift table: chrysalis, nectar bloom, blossoms, athelas, corn seeds; no leaf litter', () => {
  const entries = bp('loot_tables/gifts/squirrel.json').pools[0].entries;
  assert.deepEqual(entries.map(x => [x.name, x.weight]), [['lothlorien:chrysalis', 25], ['lothlorien:nectar_bloom', 20],
    ['lothlorien:mallorn_blossom', 30], ['lothlorien:athelas', 15], ['lothlorien:western_corn_seeds', 10]]);
  assert.equal(entries.reduce((n, x) => n + x.weight, 0), 100);
  const count = (n) => entries.find(x => x.name === n).functions[0].count;
  assert.equal(count('lothlorien:chrysalis'), 1); assert.equal(count('lothlorien:nectar_bloom'), 1);
  assert.deepEqual(count('lothlorien:mallorn_blossom'), { min: 2, max: 4 });
  assert.deepEqual(count('lothlorien:athelas'), { min: 1, max: 2 });
  assert.deepEqual(count('lothlorien:western_corn_seeds'), { min: 1, max: 3 });
  assert.ok(!entries.some(x => x.name === 'lothlorien:mallorn_leaf_carpet'));
});

if (failed) { console.log(`${failed} test(s) failed`); process.exitCode = 1; } else console.log('all tests passed');
