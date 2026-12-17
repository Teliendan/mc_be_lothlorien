// Production event glue with a fake camera/scheduler. Native shooting and rendering need Minecraft.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import * as rules from "../lothlorien_bp/scripts/gift_rules.js";
import * as ids from "../lothlorien_bp/scripts/ids.js";

const source = readFileSync(new URL("../lothlorien_bp/scripts/archery.js", import.meta.url), "utf8")
  .replace(/^import \{([^}]+)\} from "[^"]+";/gm, "const {$1} = globalThis.__archery;");
let serial = 0;
async function scenario(name, body) {
  const handlers = new Map(), timers = new Map(), players = [], drops = [], warnings = [];
  let tick = 0, next = 0, queued = [];
  const system = { get currentTick() { return tick; },
    run(fn) { queued.push(fn); },
    runInterval(fn, ticks) { const id = ++next; timers.set(id, { fn, ticks, at: tick + ticks }); return id; },
    clearRun: id => timers.delete(id) };
  const world = { getPlayers: () => players, afterEvents: new Proxy({}, { get: (_, name) => ({
    subscribe(fn) { if (!handlers.has(name)) handlers.set(name, []); handlers.get(name).push(fn); }
  }) }) };
  const dimension = { id: "overworld", spawnItem: (item, location) => drops.push({ item, location }) };
  globalThis.__archery = { ...rules, ...ids, system, world, EasingType: { Linear: "Linear" },
    message: key => ({ translate: "tel_lothlorien.message." + key }),
    ItemStack: class { constructor(typeId, amount) { Object.assign(this, { typeId, amount }); } } };
  const { startArchery } = await import(`data:text/javascript;base64,${Buffer.from(source).toString("base64")}#${++serial}`);
  delete globalThis.__archery;
  const fire = (name, event) => { for (const fn of handlers.get(name) || []) fn(event); };
  const advance = n => { for (let i = 0; i < n; i++) {
    tick++;
    const runs = queued; queued = []; for (const fn of runs) fn();
    for (const [id, t] of [...timers]) if (timers.has(id) && t.at <= tick) { t.at += t.ticks; t.fn(); }
  } };
  function player() {
    const props = new Map(), cameraCalls = [], hand = { typeId: rules.BOW_ID }, hp = { currentValue: 20 };
    const slots = [], offhand = {}, chat = [];
    const p = { id: `p${++next}`, typeId: "minecraft:player", isValid: true, dimension,
      selectedSlotIndex: 0, hand, hp, cameraCalls, slots, offhand, chat,
      sendMessage: text => chat.push(text),
      getDynamicProperty: key => props.get(key),
      setDynamicProperty(key, value) { if (value === undefined) props.delete(key); else props.set(key, value); },
      camera: { setFov(options) {
        if (options?.easeOptions?.easeType !== undefined && options.easeOptions.easeType !== "Linear") {
          throw new TypeError("Invalid EasingType; Script API requires 'Linear', not command syntax 'linear'");
        }
        if (p.cameraBroken) throw Error("camera unavailable"); cameraCalls.push(options);
      } },
      getComponent(key) { return key === "minecraft:health" ? hp : key === "minecraft:equippable" ? {
        getEquipmentSlot(slot) { assert.ok(slot === "Mainhand" || slot === "Offhand"); return slot === "Mainhand" ? hand : offhand; }
      } : key === "minecraft:inventory" ? { container: { size: 36, getItem: i => slots[i] } } : undefined; } };
    players.push(p); return p;
  }
  const begin = p => fire("itemStartUse", { source: p, itemStack: { typeId: rules.BOW_ID } });
  const originalWarn = console.warn;
  console.warn = message => warnings.push(message);
  try { await body({ startArchery, fire, advance, player, begin, timers, drops, dimension, handlers, warnings }); }
  finally { console.warn = originalWarn; }
  console.log(`ok   archery: ${name}`);
}

await scenario("only bow draws zoom; release/stop restore defaults; no idle timer", async e => {
  const p = e.player(); e.startArchery(); e.startArchery();
  assert.equal(e.handlers.get("itemStartUse").length, 1);
  assert.equal(e.timers.size, 0);
  e.fire("itemStartUse", { source: p, itemStack: { typeId: "minecraft:bow" } });
  assert.equal(p.cameraCalls.length, 0);
  e.begin(p); e.begin(p);
  assert.equal(e.timers.size, 1); assert.equal(p.cameraCalls.length, 1);
  assert.deepEqual(p.cameraCalls[0], { fov: rules.BOW.zoomFov,
    easeOptions: { easeTime: rules.BOW.zoomEaseSeconds, easeType: "Linear" } });
  assert.equal(rules.BOW.zoomEaseSeconds, rules.BOW.drawSeconds, "zoom progresses across the native draw");
  e.advance(rules.BOW.watchTicks); assert.equal(p.cameraCalls.length, 1);
  e.fire("itemReleaseUse", { source: p }); assert.equal(p.cameraCalls.at(-1), undefined);
  assert.equal(e.timers.size, 0);
  e.begin(p); e.fire("itemStopUse", { source: p });
  assert.equal(p.cameraCalls.at(-1), undefined); assert.equal(e.timers.size, 0);
  const count = p.cameraCalls.length; e.fire("itemStopUse", { source: p });
  assert.equal(p.cameraCalls.length, count, "unowned FOV is never cleared");
});

await scenario("separate players share one timer; slot, hand, death, dimension and leave clean up", async e => {
  e.startArchery(); const a = e.player(), b = e.player(); e.begin(a); e.begin(b);
  a.selectedSlotIndex = 1; e.advance(rules.BOW.watchTicks);
  assert.equal(a.cameraCalls.at(-1), undefined); assert.equal(e.timers.size, 1);
  b.hand.typeId = "minecraft:stick"; e.advance(rules.BOW.watchTicks); assert.equal(e.timers.size, 0);
  a.selectedSlotIndex = 0; e.begin(a); a.hp.currentValue = 0;
  e.advance(rules.BOW.watchTicks); assert.equal(e.timers.size, 0);
  a.hp.currentValue = 20; e.begin(a); a.dimension = { id: "nether" };
  e.advance(rules.BOW.watchTicks); assert.equal(e.timers.size, 0);
  e.begin(a); e.fire("playerDimensionChange", { player: a }); assert.equal(e.timers.size, 0);
  e.begin(a); e.fire("entityDie", { deadEntity: a }); assert.equal(e.timers.size, 0);
  e.begin(a); e.fire("playerLeave", { playerId: a.id }); assert.equal(e.timers.size, 0);
  e.fire("playerSpawn", { player: a }); assert.equal(a.cameraCalls.at(-1), undefined);
});

await scenario("reload marker is cleared; unavailable camera is retried on spawn", async e => {
  const p = e.player(); p.setDynamicProperty("tel_lothlorien:bow_zoom", true);
  e.startArchery(); assert.deepEqual(p.cameraCalls, [undefined]);
  p.cameraBroken = true; e.begin(p); assert.equal(e.timers.size, 0);
  assert.equal(e.warnings.length, 2, "zoom and failed cleanup each warn once");
  e.begin(p); e.begin(p);
  assert.equal(e.warnings.length, 2, "repeated failures do not spam Content Log");
  assert.equal(p.getDynamicProperty("tel_lothlorien:bow_zoom"), true);
  p.cameraBroken = false; e.fire("playerSpawn", { player: p });
  assert.equal(p.getDynamicProperty("tel_lothlorien:bow_zoom"), undefined);
  e.begin(p); p.isValid = false; e.advance(rules.BOW.watchTicks); assert.equal(e.timers.size, 0);
});

await scenario("camera mock rejects command-style lowercase easing so the original bug cannot pass", async e => {
  const p = e.player(); e.startArchery();
  assert.throws(() => p.camera.setFov({ fov: 60, easeOptions: { easeType: "linear" } }), /Invalid EasingType/);
  e.begin(p);
  assert.equal(p.cameraCalls.length, 1);
  assert.equal(p.getDynamicProperty("tel_lothlorien:bow_zoom"), true);
  assert.equal(e.warnings.length, 0, "supported enum successfully applies camera FOV");
});

await scenario("a missing native stop event cannot hold zoom past the item use duration", async e => {
  e.startArchery(); const p = e.player(); e.begin(p);
  e.advance(rules.BOW.useSeconds * 20);
  assert.equal(p.cameraCalls.at(-1), undefined); assert.equal(e.timers.size, 0);
});

await scenario("entity hits recover exactly one custom arrow at hit position, without stale entity reads", async e => {
  e.startArchery();
  const location = { x: 4.25, y: 70.4, z: -9.1 };
  const projectile = { id: "shot1", typeId: rules.ARROW_ID, isValid: false,
    get location() { throw Error("stale location"); }, getComponent() { throw Error("stale component"); } };
  const hit = { projectile, dimension: e.dimension, location };
  e.fire("projectileHitEntity", hit); e.fire("projectileHitEntity", hit);
  assert.equal(e.drops.length, 1); assert.deepEqual(e.drops[0].location, location);
  assert.equal(e.drops[0].item.typeId, rules.ARROW_ID); assert.equal(e.drops[0].item.amount, 1);
  e.fire("projectileHitEntity", { ...hit, projectile: { id: "vanilla", typeId: "minecraft:arrow", isValid: false } });
  e.fire("projectileHitEntity", { ...hit, projectile: { id: "bounce", typeId: rules.ARROW_ID, isValid: true } });
  e.fire("projectileHitBlock", hit);
  assert.equal(e.drops.length, 1, "vanilla arrows, bouncing arrows and ground pickup remain native");
  assert.equal(e.timers.size, 0, "recovery never creates a polling loop");
});

await scenario("vanilla bow that cannot draw hints in chat only when Galadhrim arrows are carried", async e => {
  e.startArchery(); const p = e.player();
  const hint = { translate: "tel_lothlorien.message.archery.normal_bow" };
  const use = typeId => e.fire("itemUse", { source: p, itemStack: { typeId } });
  const cooldown = () => e.advance(200);
  // Observed in game: a refused vanilla bow fires itemUse but no itemStartUse.
  p.slots[5] = { typeId: rules.ARROW_ID };
  use("minecraft:bow"); assert.equal(p.chat.length, 0, "hint waits one tick for a possible draw start");
  e.advance(1); assert.deepEqual(p.chat, [hint]);
  // Chat stays on screen, so repeated clicks within 10 s add nothing.
  use("minecraft:bow"); e.advance(1); assert.equal(p.chat.length, 1);
  cooldown();
  // A normal draw fires itemStartUse in the same tick: no hint.
  use("minecraft:bow"); e.fire("itemStartUse", { source: p, itemStack: { typeId: "minecraft:bow" } });
  e.advance(1); assert.equal(p.chat.length, 1);
  // Off-hand Galadhrim arrows count; no Galadhrim arrows at all means no hint.
  p.slots[5] = undefined; p.offhand.typeId = rules.ARROW_ID;
  use("minecraft:bow"); e.advance(1); assert.equal(p.chat.length, 2);
  cooldown(); p.offhand.typeId = undefined;
  use("minecraft:bow"); e.advance(1); assert.equal(p.chat.length, 2);
  // Other items and the elven bow never hint; a player who left is skipped.
  p.slots[0] = { typeId: rules.ARROW_ID };
  use(rules.BOW_ID); use("minecraft:crossbow"); e.advance(1); assert.equal(p.chat.length, 2);
  use("minecraft:bow"); p.isValid = false; e.advance(1); assert.equal(p.chat.length, 2);
  assert.equal(e.timers.size, 0, "the hint never creates a polling loop");
});

const json = (pack, file) => JSON.parse(readFileSync(new URL(`../${pack}/${file}`, import.meta.url)));
const bow = json("lothlorien_bp", "items/bow.json")["minecraft:item"];
assert.equal(bow.description.identifier, rules.BOW_ID);
assert.equal(bow.components["minecraft:shooter"].max_draw_duration, rules.BOW.drawSeconds);
assert.equal(bow.components["minecraft:durability"].max_durability, rules.BOW.durability);
assert.deepEqual(bow.components["minecraft:repairable"].repair_items, [
  { items: [rules.BOW_ID], repair_amount: "context.other->query.remaining_durability" }
], "same elven bow contributes its remaining durability; no material or vanilla-bow repair");
assert.equal(bow.components["minecraft:fuel"].duration, 10, "Bedrock bow fuel: one furnace smelt");
assert.deepEqual(bow.components["minecraft:shooter"].ammunition.map(x => x.item), [rules.ARROW_ID, "minecraft:arrow"]);
assert.equal(bow.components["minecraft:enchantable"].slot, "bow");
const customAmmo = json("lothlorien_bp", "items/galadhrim_arrow.json")["minecraft:item"];
assert.equal(customAmmo.components["minecraft:allow_off_hand"], true,
  "custom ammo is equipable in the offhand searched by the native shooter");
assert.equal(customAmmo.components["minecraft:projectile"].minimum_critical_power, rules.BOW.drawSeconds,
  "custom ammo critical threshold matches the quicker native charge");
const arrow = json("lothlorien_bp", "entities/galadhrim_arrow.json")["minecraft:entity"];
const vanilla = JSON.parse(readFileSync(new URL("../../../reference/vanilla/current/behavior_packs/vanilla_1.26.70/entities/arrow.json", import.meta.url)))["minecraft:entity"];
assert.deepEqual(arrow.components, vanilla.components, "same native flight and damage");
for (const [name, group] of Object.entries(arrow.component_groups)) assert.deepEqual(group, vanilla.component_groups[name]);
assert.deepEqual(arrow.events["minecraft:entity_spawned"].first_valid,
  vanilla.events["minecraft:entity_spawned"].first_valid.filter(e => !e.add.component_groups[0].includes("crossbow")));
const attachable = json("lothlorien_rp", "attachables/bow.json")["minecraft:attachable"].description;
assert.equal(attachable.identifier, rules.BOW_ID);
assert.ok(attachable.scripts.pre_animation[0].includes(`/ ${rules.BOW.drawSeconds * 20}.0,`));
// Evaluate the emitted Molang charge/frame expressions at tick boundaries:
// checking only the item charge does not catch a stale visual denominator.
const chargeExpression = attachable.scripts.pre_animation[0]
  .replace(/^variable\.charge_amount\s*=\s*/, "").replace(/;$/, "")
  .replaceAll("query.main_hand_item_max_duration", "maximum")
  .replaceAll("query.main_hand_item_use_duration", "remaining")
  .replaceAll("query.frame_alpha", "alpha").replaceAll("math.clamp", "clamp");
const charge = new Function("maximum", "remaining", "alpha", "clamp", `return ${chargeExpression};`);
const frameExpression = attachable.scripts.pre_animation[1]
  .replace(/^variable\.bow_tex_idx\s*=\s*/, "").replace(/;$/, "")
  .replaceAll("query.main_hand_item_use_duration", "remaining")
  .replaceAll("variable.charge_amount", "charge");
const frame = new Function("remaining", "charge", `return ${frameExpression};`);
const maximum = rules.BOW.useSeconds * 20;
const atTick = ticks => charge(maximum, maximum - ticks, 1, (value, min, max) => Math.max(min, Math.min(max, value)));
assert.equal(rules.BOW.drawSeconds * 20, 12, "owner-requested stronger speed improvement: 12 ticks");
assert.equal(atTick(6), 0.5);
assert.equal(atTick(12), 1, "full visual draw reaches the native 12-tick charge");
assert.equal(atTick(20), 1);
assert.equal(frame(0, 0), 0, "idle frame when not drawing");
assert.equal(frame(maximum - 6, atTick(6)), 1);
assert.equal(frame(maximum - 9, atTick(9)), 2);
assert.equal(frame(maximum - 12, atTick(12)), 3);
assert.equal(attachable.animations.wield_first_person_pull, "animation.bow.wield_first_person_pull",
  "native pull pose/shake reads the same variable.charge_amount");
assert.equal(Object.keys(attachable.geometry).length, 4);
assert.equal(new Set(Object.values(attachable.geometry)).size, 4);
console.log("ok   archery: native projectile parity, balance and four pull frame bindings");
