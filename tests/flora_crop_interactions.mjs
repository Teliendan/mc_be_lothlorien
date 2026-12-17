// Production handlers in small fake worlds: no worldgen or village simulation.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import * as rules from '../lothlorien_bp/scripts/crop_rules.js';
import * as flora from '../lothlorien_bp/scripts/flora_table.js';
import * as nectar from '../lothlorien_bp/scripts/nectar_rules.js';
import * as worldUtil from '../lothlorien_bp/scripts/world_util.js';
import { SUPPORT_POLICIES } from '../lothlorien_bp/scripts/support_policies.js';
import { createNeighborSupport } from '../lothlorien_bp/scripts/support_neighbor.js';
import { coverSurface, hasCollisionBelow } from '../lothlorien_bp/scripts/cover_rules.js';
import { supportOffset } from '../lothlorien_bp/scripts/antler_rules.js';
let serial = 0, tests = 0;
const read = path => JSON.parse(readFileSync(new URL('../lothlorien_bp/' + path, import.meta.url), 'utf8'));
const FLOWERS = ['elanor', 'niphredil', 'athelas', 'golden_fern'];
const DEFAULTS = Object.fromEntries(FLOWERS.map(name => ['tel_lothlorien:' + name, // a block set by id: the first value of each state
  Object.fromEntries(Object.entries(read(`blocks/${name}.json`)['minecraft:block'].description.states).map(([k, v]) => [k, v[0]]))]));
const perm = (id, states = {}) => ({ type: { id }, getState: key => states[key], getAllStates: () => ({ ...states }),
  matches: (other, values) => other === id && JSON.stringify(values) === JSON.stringify(states),
  withState: (key, value) => perm(id, { ...states, [key]: value }) });
function stack(typeId, amount = 3, name = '') {
  return { typeId, amount, name, clone() { return stack(this.typeId, this.amount, this.name); },
    isStackableWith(other) { return this.typeId === other.typeId && this.name === other.name; } };
}
async function load(file, context) {
  globalThis.__flora = context;
  const source = readFileSync(new URL('../lothlorien_bp/scripts/' + file, import.meta.url), 'utf8')
    .replace(/^import \{([\s\S]*?)\} from "[^"]+";/gm, 'const {$1} = globalThis.__flora;');
  try { return await import(`data:text/javascript;base64,${Buffer.from(source).toString('base64')}#${serial++}`); }
  finally { delete globalThis.__flora; }
}
async function scenario(name, test) {
  const cells = new Map(), queue = [], handlers = [], components = new Map(), drops = [], deeds = [], sounds = [];
  const key = p => `${p.x},${p.y},${p.z}`;
  let unloaded = () => false, badCosmetic = false;
  const dim = { id: 'overworld', getBlock(p) { if (unloaded(p)) throw Error('unloaded');
    return cells.get(key(p)) ?? block('minecraft:air', {}, p); },
    getBiome: () => ({ id: 'tel_lothlorien:lothlorien' }), playSound(...args) { if (badCosmetic) throw Error('sound'); sounds.push(args); },
    spawnParticle() { if (badCosmetic) throw Error('particle'); }, spawnItem(item) { drops.push(item); },
    runCommand(command) { drops.push(command); } };
  function block(id, states = {}, location = { x: 0, y: 64, z: 0 }) {
    const b = { typeId: id, permutation: perm(id, states), location, ...location, dimension: dim,
      isAir: id === 'minecraft:air', isLiquid: false, light: 15, getLightLevel() { return this.light; },
      setPermutation(p) { this.permutation = p; this.typeId = p.type.id; this.writes = (this.writes ?? 0) + 1; },
      setType(id) { this.setPermutation(perm(id, DEFAULTS[id])); }, center() { return this.location; },
      above() { return dim.getBlock({ ...location, y: location.y + 1 }); },
      below() { return dim.getBlock({ ...location, y: location.y - 1 }); } };
    cells.set(key(location), b); return b;
  }
  const system = { currentTick: 0, run: fn => queue.push(fn), runTimeout: fn => queue.push(fn), runJob(job) { for (const _ of job); }, beforeEvents: { startup: {
    subscribe: fn => fn({ blockComponentRegistry: { registerCustomComponent: (id, c) => components.set(id, c) } }) } } };
  const context = { ...rules, ...flora, ...nectar, ...worldUtil, SUPPORT_POLICIES, supportOffset, createNeighborSupport, coverSurface, hasCollisionBelow,
    permFace: () => undefined, queueRopeRemoval() {}, world: { beforeEvents: { playerInteractWithBlock: { subscribe: fn => handlers.push(fn) } },
      afterEvents: new Proxy({}, { get: () => ({ subscribe() {} }) }) }, system,
    EquipmentSlot: { Mainhand: 'main' }, GameMode: { Creative: 'creative' }, ItemStack: function(id, amount) { return stack(id, amount); },
    repeatedUse: () => false, swingArm: p => { p.swings = (p.swings ?? 0) + 1; }, noteDeed: (p, id) => deeds.push(id) };
  Object.assign(context, await load('deferred_use.js', context));
  Object.assign(context, await load('bottles.js', context));
  Object.assign(context, await load('crop.js', context));
  const support = await load('support_motion.js', context);
  Object.assign(context, await load('grass_overlay.js', context));
  await load('bonemeal.js', context); await load('nectar.js', context);
  function player(id = 'minecraft:bone_meal') {
    const p = { held: stack(id), selectedSlotIndex: 0, dimension: dim, location: { x: 0, y: 64, z: 0 }, mode: 'survival',
      inventory: [], full: false, getGameMode() { return this.mode; }, getComponent(name) {
        if (name === 'inventory') return { container: { addItem(item) { if (p.full) return item; p.inventory.push(item); } } };
        return { getEquipmentSlot: () => ({ getItem: () => p.held?.clone(), hasItem: () => !!p.held,
          get amount() { return p.held.amount; }, set amount(n) { p.held.amount = n; }, setItem(item) { p.held = item; } }) };
      } };
    return p;
  }
  const click = (b, p) => { const event = { block: b, player: p, itemStack: p.held.clone(), isFirstEvent: true }; handlers.forEach(fn => fn(event)); return event; };
  const plant = (id = 'tel_lothlorien:elanor', states = {}) => { block('minecraft:grass_block', {}, { x: 0, y: 63, z: 0 }); return block(id, states); };
  const bloom = () => { block('tel_lothlorien:mallorn_leaves', {}, { x: 0, y: 65, z: 0 }); return block('tel_lothlorien:nectar_bloom', { 'tel_lothlorien:nectar': 3 }); };
  const random = Math.random; Math.random = () => 0;
  try { await test({ block, plant, bloom, player, click, support, context, dim, drops, deeds, components,
    flush: () => { while (queue.length) queue.shift()(); }, unload: fn => { unloaded = fn; }, badCosmetic: () => { badCosmetic = true; } }); }
  finally { Math.random = random; }
  tests++; console.log('ok   flora/crop interactions: ' + name);
}

await scenario('bone meal preserves plant spreading and ignores both fallen covers at every count', e => {
  let b = e.plant(), p = e.player(); e.click(b, p); e.flush(); assert.equal(p.held.amount, 2);
  for (const id of ['tel_lothlorien:mallorn_leaf_carpet', 'tel_lothlorien:mallorn_blossom']) for (const amount of [1,2,3,4]) {
    b = e.plant(id, { 'tel_lothlorien:amount': amount }); p = e.player();
    const before = e.drops.length, event = e.click(b, p); e.flush();
    assert.equal(event.cancel, undefined); assert.equal(b.writes, undefined);
    assert.equal(p.held.amount, 3); assert.equal(e.drops.length, before);
  }
});
await scenario('placed and spread plants stand off-centre by position, with the grass top only over grass', e => {
  const SPOT = 'tel_lothlorien:spot', GRASS_TOP = 'tel_lothlorien:on_grass', place = e.components.get('tel_lothlorien:grass_overlay').beforeOnPlayerPlace;
  for (const name of FLOWERS) for (const soil of ['grass_block', 'podzol']) for (const [x, z] of [[0, 0], [1, 0], [-7, 12]]) {
    const id = 'tel_lothlorien:' + name, at = { x, y: 64, z };
    e.block('minecraft:' + soil, {}, { x, y: 63, z });
    const event = { block: e.block('minecraft:air', {}, at), permutationToPlace: perm(id, DEFAULTS[id]) }; place(event);
    assert.deepEqual(event.permutationToPlace.getAllStates(), { [GRASS_TOP]: soil === 'grass_block', [SPOT]: flora.spotAt(x, z) });
  }
  const cover = perm('tel_lothlorien:mallorn_blossom', { [GRASS_TOP]: false }), event = { block: e.block('minecraft:air'), permutationToPlace: cover };
  e.block('minecraft:podzol', {}, { x: 0, y: 63, z: 0 }); place(event); assert.equal(event.permutationToPlace, cover, 'covers have no spot');
  // Random 0 sends every try 3 blocks north-west of the plant.
  const b = e.plant('tel_lothlorien:niphredil', DEFAULTS['tel_lothlorien:niphredil']), p = e.player();
  e.block('minecraft:grass_block', {}, { x: -3, y: 63, z: -3 }); const grown = e.block('minecraft:air', {}, { x: -3, y: 64, z: -3 });
  e.click(b, p); e.flush(); assert.equal(grown.typeId, 'tel_lothlorien:niphredil'); assert.equal(grown.writes, 2);
  assert.deepEqual(grown.permutation.getAllStates(), { [GRASS_TOP]: true, [SPOT]: flora.spotAt(-3, -3) });
});
await scenario('deferred bone meal rejects a changed held item type, target and soil', e => {
  for (const mutate of [(p) => { p.held.typeId = 'minecraft:diamond'; },
    () => e.block('minecraft:stone'), () => e.block('minecraft:stone', {}, { x: 0, y: 63, z: 0 })]) {
    const b = e.plant(), p = e.player(); e.click(b, p); mutate(p); const amount = p.held.amount; e.flush();
    assert.equal(p.held.amount, amount); assert.equal(b.writes, undefined);
  }
  const b = e.plant(), p = e.player(); e.click(b, p); e.unload(() => true); e.flush(); assert.equal(p.held.amount, 3);
});
await scenario('concurrent corn uses cannot commit the same changed snapshot twice', e => {
  for (const [id, states] of [['tel_lothlorien:western_corn', { 'tel_lothlorien:growth': 0, 'tel_lothlorien:wild': false }]]) {
    const b = e.plant(id, states); e.block('minecraft:farmland', {}, { x: 0, y: 63, z: 0 });
    const p = e.player(), second = e.player(); e.click(b, p); e.click(b, second); e.flush();
    assert.equal(p.held.amount, 2); assert.equal(second.held.amount, 3); assert.equal(b.writes, 1);
  }
});
await scenario('nectar delivers once, including single bottle, stacked/full inventory and Creative', e => {
  let b = e.bloom(), p = e.player('minecraft:glass_bottle'), second = e.player('minecraft:glass_bottle');
  p.held.amount = 1; e.click(b, p); e.click(b, second); e.flush();
  assert.equal(p.held.typeId, 'tel_lothlorien:mallorn_nectar'); assert.equal(second.held.amount, 3); assert.deepEqual(e.deeds, ['nectar']);
  b = e.bloom(); p = e.player('minecraft:glass_bottle'); p.full = true; e.click(b, p); e.flush();
  assert.equal(p.held.amount, 2); assert.equal(e.drops.at(-1).typeId, 'tel_lothlorien:mallorn_nectar');
  b = e.bloom(); p = e.player('minecraft:glass_bottle'); p.mode = 'creative'; e.click(b, p); e.flush();
  assert.equal(p.held.amount, 3); assert.equal(p.inventory[0].typeId, 'tel_lothlorien:mallorn_nectar');
  b = e.bloom(); e.block('tel_lothlorien:mallorn_planks', {}, { x: 0, y: 65, z: 0 });
  p = e.player('minecraft:glass_bottle'); e.click(b, p); e.flush();
  assert.equal(p.held.amount, 2); assert.equal(b.permutation.getState('tel_lothlorien:nectar'), 0);
});
await scenario('nectar rechecks bottle type and target before stage, item or deed changes', e => {
  for (const mutate of [p => { p.held.typeId = 'minecraft:diamond'; }, () => e.block('minecraft:stone')]) {
    const b = e.bloom(), p = e.player('minecraft:glass_bottle'); e.click(b, p); mutate(p); const amount = p.held.amount; e.flush();
    assert.equal(p.held.amount, amount); assert.equal(b.writes, undefined); assert.equal(e.deeds.length, 0);
  }
  const b = e.bloom(), p = e.player('minecraft:glass_bottle'); e.click(b, p); e.unload(() => true); e.flush();
  assert.equal(b.writes, undefined); assert.equal(e.deeds.length, 0);
});
await scenario('every growth stage uses state-aware support and bone meal', e => {
  for (let growth = 0; growth <= 7; growth++) for (const wild of [false, true]) {
    const b = e.plant('tel_lothlorien:western_corn', { 'tel_lothlorien:growth': growth, 'tel_lothlorien:wild': wild });
    const info = e.support.describeSupport(b), soil = e.dim.getBlock({ x: 0, y: 63, z: 0 });
    assert.equal(info.supports[0].valid(soil), wild); assert.ok(info.identity.endsWith(`wild=${wild}`));
    const p = e.player(); e.click(b, p); e.flush(); assert.equal(p.held.amount, wild && growth < 7 ? 2 : 3);
  }
});
await scenario('crop random ticks use plant light and reject dirt for farmed plants', e => {
  const b = e.plant('tel_lothlorien:western_corn', { 'tel_lothlorien:growth': 0, 'tel_lothlorien:wild': false });
  e.block('minecraft:farmland', { moisturized_amount: 7 }, { x: 0, y: 63, z: 0 });
  const tick = () => e.components.get('tel_lothlorien:crop').onRandomTick({ block: b });
  b.light = 3; tick(); assert.equal(b.writes, undefined);
  b.getLightLevel = () => 4; tick(); assert.equal(b.permutation.getState('tel_lothlorien:growth'), 1);
  e.block('minecraft:dirt', {}, { x: 0, y: 63, z: 0 }); tick(); assert.equal(b.writes, 1);
});
await scenario('neighbour change removes farmed corn after farmland reverts and preserves wild corn on dirt', e => {
  const component = e.components.get('tel_lothlorien:motion_support');
  for (const wild of [false, true]) {
    e.drops.length = 0;
    const b = e.plant('tel_lothlorien:western_corn', { 'tel_lothlorien:growth': 7, 'tel_lothlorien:wild': wild });
    e.block('minecraft:farmland', {}, { x: 0, y: 63, z: 0 }); component.onPlace({ block: b });
    assert.equal(e.drops.length, 0, 'valid support at placement');
    e.block('minecraft:dirt', {}, { x: 0, y: 63, z: 0 });
    component.onNeighborChanged({ block: b, dimension: e.dim, getChanges: () => [{ direction: 'Down',
      previousPermutation: { type: { id: 'minecraft:farmland' } }, blockPermutation: { type: { id: 'minecraft:dirt' } } }] });
    assert.equal(e.drops.length, wild ? 0 : 1, wild ? 'wild support remains valid' : 'farmed crop removed once');
  }
});

const soil = wet => ({ typeId: 'minecraft:farmland', permutation: { getState: () => wet ? 7 : 0 } });
const air = { typeId: 'minecraft:air' }, corn = { typeId: 'tel_lothlorien:western_corn' };
assert.equal(rules.cropLayout(() => soil(true), () => air), 10);
assert.equal(rules.cropLayout(() => soil(false), () => air), 4);
assert.equal(rules.cropLayout((x,z) => x || z ? air : soil(true), () => air), 4);
assert.equal(rules.cropLayout(() => soil(true), (x,z) => x && z ? corn : air), 5);
assert.equal(rules.cropLayout(() => soil(true), (x,z) => !x || !z ? corn : air), 5);
assert.equal(rules.cropLayout(() => soil(true), (x,z) => !z ? corn : air), 10);
assert.equal(rules.cropLayout(() => undefined, () => air), 0);
for (const flower of FLOWERS) {
  const body = read('blocks/' + flower + '.json')['minecraft:block'];
  for (const id of ['mycelium', 'pale_moss_block', 'muddy_mangrove_roots']) {
    assert.ok(body.components['minecraft:placement_filter'].conditions[0].block_filter.includes('minecraft:' + id));
    assert.ok(SUPPORT_POLICIES['tel_lothlorien:' + flower].allowed.includes('minecraft:' + id));
  }
}
const cornBlock = read('blocks/western_corn.json')['minecraft:block'];
assert.ok(cornBlock.components['tel_lothlorien:motion_support'] && !cornBlock.components['tel_lothlorien:motion_support_native']);
assert.deepEqual(cornBlock.components['minecraft:neighbor_change'], { neighbor_directions: ['down'] });
assert.deepEqual(cornBlock.description.states['tel_lothlorien:wild'], [false, true]);
assert.equal(read('features/western_corn_feature.json')['minecraft:single_block_feature'].places_block.states['tel_lothlorien:wild'], true);
assert.deepEqual(cornBlock.permutations.find(p => p.condition.includes('tel_lothlorien:wild')).components['minecraft:placement_filter'].conditions[0].block_filter, ['minecraft:farmland']);
assert.equal(read('items/nectar_bloom.json')['minecraft:item'].components['minecraft:compostable'].composting_chance, 65);
for (const [flower, data] of [['elanor',5], ['niphredil',0], ['athelas',8]]) {
  const recipe = read(`recipes/suspicious_stew_from_${flower}.json`)['minecraft:recipe_shaped'];
  assert.deepEqual(recipe.result, { item: 'minecraft:suspicious_stew', data });
  assert.equal(recipe.key.M.tag, 'minecraft:mushrooms_for_stew'); assert.equal(recipe.key.F.item, 'tel_lothlorien:' + flower);
}
for (const [flower,dye] of [['elanor','yellow_dye'],['niphredil','white_dye']]) {
  assert.equal(read(`recipes/${dye}_from_${flower}.json`)['minecraft:recipe_shaped'].result.item, 'minecraft:' + dye);
}
console.log(`ok   flora/crop interactions: ${tests} production scenarios, soil/crowding matrix and native data routes`);
