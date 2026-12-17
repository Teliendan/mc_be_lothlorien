import { test, finish, readJson } from './test_helpers.mjs';
import assert from "node:assert/strict";
import * as R from "../lothlorien_bp/scripts/deer_rules.js";

const deerEntity = () => readJson("../lothlorien_bp/entities/deer.json")["minecraft:entity"];
const G = (e, name) => e.component_groups[`tel_lothlorien:${name}`];
const events = (ev) => [ev, ...(ev.sequence ?? [])];

test("deer: native band-tag flight in state_wild, state_tame, state_alarmed", () => {
  const e = deerEntity();
  assert.deepEqual(Object.keys(e.component_groups).filter((n) => n.includes("state_")), ["tel_lothlorien:state_wild", "tel_lothlorien:state_tame", "tel_lothlorien:state_alarmed"]);
});

test("deer: the alarm hands back through alarm_over", () => {
  const e = deerEntity();
  assert.ok(!G(e, "state_alarmed")["minecraft:behavior.tempt"]);
  assert.equal(G(e, "state_alarmed")["minecraft:timer"].time_down_event.event, "tel_lothlorien:alarm_over");
  const over = e.events["tel_lothlorien:alarm_over"].sequence;
  assert.deepEqual(over.map((s) => s.add?.component_groups?.[0]), [undefined, "tel_lothlorien:state_wild", "tel_lothlorien:state_tame"]);
  assert.deepEqual(over.map((s) => s.filters?.value), [undefined, false, true], "wild unless tame");
  assert.deepEqual(over[0].remove.component_groups, ["tel_lothlorien:state_wild", "tel_lothlorien:state_tame", "tel_lothlorien:state_alarmed"]);
  assert.equal(over[0].set_property["tel_lothlorien:alarmed"], false);
  const alarm = e.events["tel_lothlorien:alarm"];
  assert.deepEqual([alarm.set_property["tel_lothlorien:alarmed"], alarm.add.component_groups], [true, ["tel_lothlorien:state_alarmed"]]);
  assert.deepEqual(alarm.remove.component_groups, ["tel_lothlorien:state_wild", "tel_lothlorien:state_tame", "tel_lothlorien:state_alarmed"]);
  const tame = e.events["tel_lothlorien:become_tame"].sequence;
  assert.deepEqual([tame[1].filters.domain, tame[1].filters.value, tame[1].remove.component_groups, tame[1].add.component_groups],
    ["tel_lothlorien:alarmed", false, ["tel_lothlorien:state_wild"], ["tel_lothlorien:state_tame"]], "an alarmed deer stays alarmed until alarm_over");
});

test("deer: every way in adds state_wild (spawn, summon, birth); nothing else adds it but the alarm and tame events", () => {
  const e = deerEntity();
  for (const name of ["minecraft:entity_spawned", "minecraft:entity_born"]) {
    assert.ok(events(e.events[name]).some((s) => s.add?.component_groups?.includes("tel_lothlorien:state_wild")), name);
  }
  for (const [name, ev] of Object.entries(e.events)) {
    if (!["minecraft:entity_spawned", "minecraft:entity_born", "tel_lothlorien:alarm_over"].includes(name)) assert.ok(!events(ev).some((s) => s.add?.component_groups?.includes("tel_lothlorien:state_wild")), name);
  }
});

test("deer: bucks drop antlers, does do not; babies drop nothing", () => {
  const e = deerEntity();
  assert.equal(e.component_groups["tel_lothlorien:adult_buck"]["minecraft:loot"].table, "loot_tables/tel/lothlorien/entities/deer_buck.json");
  assert.equal(e.component_groups["tel_lothlorien:adult_doe"]["minecraft:loot"].table, "loot_tables/tel/lothlorien/entities/deer.json");
  assert.ok(!e.component_groups["tel_lothlorien:baby"]["minecraft:loot"]);
  assert.ok(!e.components["minecraft:loot"]);
  const names = (t) => readJson(`../lothlorien_bp/${t}`).pools.flatMap((p) => p.entries.map((x) => x.name));
  assert.ok(!names("loot_tables/tel/lothlorien/entities/deer.json").includes("tel_lothlorien:deer_antler"));
  assert.ok(names("loot_tables/tel/lothlorien/entities/deer_buck.json").includes("tel_lothlorien:deer_antler"));
});

test("deer: biome-only spawn rule with density limit, standard despawn, not persistent", () => {
  const rules = readJson("../lothlorien_bp/spawn_rules/deer.json")["minecraft:spawn_rules"];
  assert.equal(rules.description.identifier, R.DEER_ID);
  for (const c of rules.conditions) {
    assert.equal(c["minecraft:biome_filter"].value, "tel_lothlorien");
    assert.ok(c["minecraft:density_limit"].surface > 0);
  }
  const comps = deerEntity().components;
  assert.deepEqual(comps["minecraft:despawn"], { despawn_from_distance: {} });
  assert.ok(!comps["minecraft:persistent"]);
});

finish();
