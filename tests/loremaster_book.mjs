// The Loremaster's book: the layout (ui/server_form.json) and the script agree on every page, and no row leads to an empty page.
// A small reader of the layout plays the client: it shows the page of the selected toggle and the slots that have a text.
// How the game draws it needs the game (docs/design/elven_inhabitants.md 3).
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { register } from "node:module";
register(new URL("../../../.claude/skills/bedrock-scripting/scripts/mock_loader.mjs", import.meta.url));
const { __mock: mock } = await import("@minecraft/server");
const uiModule = `export class ActionFormData {
  constructor() { this.entries = []; }
  title(v) { this.heading = v; return this; }
  body(v) { this.content = v; return this; }
  label(text) { this.entries.push({ kind: "label", text }); return this; }
  button(text, icon) { this.entries.push({ kind: "button", text, icon }); return this; }
  show() { globalThis.__book.push(this); return new Promise((resolve) => { this.resolve = resolve; }); }
}`;
const uiUrl = `data:text/javascript,${encodeURIComponent(uiModule)}`;
register(`data:text/javascript,${encodeURIComponent(`export function resolve(s, c, next) {
  return s === "@minecraft/server-ui" ? { url: ${JSON.stringify(uiUrl)}, shortCircuit: true } : next(s, c);
}`)}`);
const S = "../lothlorien_bp/scripts/";
const { ELF_ID, PROFESSIONS } = await import(`${S}elf_rules.js`);
const { LESSONS, isTaskLesson, lessonDone } = await import(`${S}renown_rules.js`);
const { HOMES, PAGES } = await import(`${S}loremaster_pages.js`);
const { VOLUME, soundIdOf } = await import(`${S}voice_rules.js`);
const { renownOf } = await import(`${S}renown_game.js`);
const { harmonyOf } = await import(`${S}harmony_game.js`);
const { startLoremaster } = await import(`${S}loremaster.js`);
const ui = JSON.parse(readFileSync(new URL("../lothlorien_rp/ui/server_form.json", import.meta.url), "utf8"));

// ---- The layout as the client reads it ----
const named = (control) => Object.entries(control)[0];
const child = (control, name) => control.controls.map(named).find(([k]) => k.split("@")[0] === name)?.[1];
const part = (name) => ui[name.replace("server_form.", "")];
const sourcesOf = (c) => c.bindings.filter((b) => b.source_control_name).map((b) => b.source_control_name);
const contentOf = (pane) => part(Object.values(pane.controls[0])[0].$scrolling_content);

function readVariant(v) {
  const book = child(ui.tel_lothlorien_book, `variant_${v}`);
  const pages = PAGES.map(({ id }, index) => {
    const page = child(book, `page_${id}`);
    const words = contentOf(child(page, "words"));
    const slots = contentOf(child(page, "choices")).controls.map(named).map(([key, c]) => {
      const toggle = key.startsWith("row_") ? named(c.controls[0]) : undefined;
      return { key, entry: c.collection_index, button: key.endsWith("@common.button") ? c : undefined, row: c,
        toggle: toggle && { name: toggle[0].split("@")[0], ...toggle[1] } };
    });
    return { id, index, shownBy: sourcesOf(page), label: child(words, "text").collection_index, slots };
  });
  return { pages, home: named(child(book, "home").controls[0])[0].split("@")[0], leaves: child(book, "leaves").controls.map((c) => Object.values(c)[0]) };
}
const variants = HOMES.map((_, v) => readVariant(v));

variants.forEach((variant, v) => {
  let entry = 0;
  const toggles = variant.pages.flatMap((p) => p.slots).filter((s) => s.toggle);
  for (const [p, page] of variant.pages.entries()) {
    assert.equal(page.label, page.id === "main" ? undefined : entry++, `${page.id}: its text entry`);
    assert.equal(page.slots.length, PAGES[p].slots.length);
    for (const [i, slot] of page.slots.entries()) {
      const spec = PAGES[p].slots[i];
      assert.equal(slot.entry, entry++, `${page.id}/${spec.name}: entry order`);
      assert.equal(!!slot.toggle, "to" in spec, `${page.id}/${spec.name}: a row turns the page, a button answers`);
      assert.ok(slot.row.bindings.some((b) => b.target_property_name === "#visible"), "an empty slot hides");
      if (!slot.toggle) { assert.equal(slot.button.$pressed_button_name, "button.form_button_click"); continue; }
      const target = variant.pages[slot.toggle.$toggle_group_forced_index];
      assert.equal(target.id, spec.to);
      assert.ok(target.shownBy.includes(slot.toggle.name), `${slot.toggle.name} shows ${target.id}`);
      assert.equal(variant.leaves.filter((l) => sourcesOf(l).includes(slot.toggle.name)).length, 1, "one turning leaf per row");
      const voice = spec.to === "offer" || (spec.to.startsWith("lesson_") && !/^(back|keep)/.test(spec.name));
      assert.equal(slot.toggle.sound_name, voice ? soundIdOf("explain") : "item.book.page_turn");
      if (voice) assert.equal(slot.toggle.sound_volume, VOLUME.explain);
    }
  }
  const names = toggles.map((s) => s.toggle.name);
  assert.equal(new Set(names).size, names.length, "toggle names are unique");
  for (const page of variant.pages) for (const n of page.shownBy) assert.ok(names.includes(n) || n === variant.home, `${n} exists`);
  assert.deepEqual(variant.pages.filter((p) => p.shownBy.includes(variant.home)).map((p) => p.id), [HOMES[v]], "the home toggle opens one page");
});
const turn = ui.tel_lothlorien_leaf_turn;
const sheet = (name) => readFileSync(new URL(`../lothlorien_rp/textures/tel/lothlorien/book/${name}.png`, import.meta.url));
for (const name of ["leaf_next", "leaf_back"]) {
  const png = sheet(name);
  assert.deepEqual([png.readUInt32BE(16), png.readUInt32BE(20)], [turn.frame_count * turn.frame_step, ui.tel_lothlorien_leaf.uv_size[1]], "the sheet holds every frame");
  assert.ok(png.readUInt32BE(16) <= 4096, "texture width limit of weak devices");
}
console.log("ok   book: layout and page table agree");

// ---- A player reading the book ----
const keyOf = (text) => (text?.rawtext ? text.rawtext.map(keyOf).find(Boolean) : text?.translate)?.replace("tel_lothlorien.message.lore.", "");
const allKeys = (text) => (text?.rawtext ? text.rawtext.flatMap(allKeys) : text?.translate ? [text.translate.replace("tel_lothlorien.message.lore.", "")] : []).concat(
  (text?.with?.rawtext ?? []).flatMap(allKeys));
class Reader {
  constructor(form) {
    this.form = form;
    const digit = Number(/^§t§n§d§m§b§q§(\d)§r/.exec(form.heading.rawtext[0].text)[1]);
    this.variant = variants[digit]; this.page = this.variant.pages.find((p) => p.id === HOMES[digit]);
  }
  slots(page = this.page) {
    return page.slots.map((s) => ({ ...s, name: s.key.replace(/^(row|act)_|@.*$/g, ""), item: this.form.entries[s.entry] })).filter((s) => s.item.text !== "");
  }
  names() { return this.slots().map((s) => s.name); }
  text(page = this.page) { return page.label === undefined ? this.form.content : this.form.entries[page.label].text; }
  turn(name) {
    const slot = this.slots().find((s) => s.name === name && s.toggle);
    assert.ok(slot, `${this.page.id} has a row ${name}: ${this.names()}`);
    this.page = this.variant.pages[slot.toggle.$toggle_group_forced_index];
    return this;
  }
  async press(name) {
    const slot = this.slots().find((s) => s.name === name && s.button);
    assert.ok(slot, `${this.page.id} has a button ${name}: ${this.names()}`);
    const selection = this.form.entries.slice(0, slot.entry).filter((e) => e.kind === "button").length; // the game counts buttons only
    this.form.resolve({ canceled: false, selection });
    await mock.advance(1);
    return latest(this.form);
  }
  // Every page reachable from here has a text and a way on.
  walk() {
    const seen = new Set(), todo = [this.page];
    while (todo.length) {
      const page = todo.pop();
      if (seen.has(page.id)) continue;
      seen.add(page.id);
      assert.ok(allKeys(this.text(page)).length, `${page.id} has a text`);
      assert.ok(this.slots(page).length, `${page.id} has a way on`);
      for (const s of this.slots(page)) if (s.toggle) todo.push(this.variant.pages[s.toggle.$toggle_group_forced_index]);
    }
    return seen;
  }
}
const latest = (old) => { const form = globalThis.__book.at(-1); return form === old ? undefined : new Reader(form); };

let elf, player;
async function open(setup = () => {}) {
  mock.reset(); globalThis.__book = []; startLoremaster();
  mock.dimension().playSound = () => {};
  elf = mock.addEntity(ELF_ID, { x: 2, y: 70, z: 0 }, { components: { "minecraft:variant": { value: PROFESSIONS.indexOf("loremaster") } } });
  player = mock.addEntity("minecraft:player", { x: 0, y: 70, z: 0 });
  player.sent = []; player.sendMessage = (m) => player.sent.push(m); player.getTags = () => [];
  const items = [];
  player.components.inventory = { container: { size: 9, getItem: (i) => items[i], setItem: (i, v) => { items[i] = v; }, addItem: (v) => { items.push(v); } } };
  player.items = items; mock.players.push(player);
  harmonyOf(player).harmony = 5;
  setup(renownOf(player), player);
  return click();
}
async function click() {
  const before = globalThis.__book.at(-1);
  await mock.advance(10); // the click guard (use_guard.js)
  mock.fire("playerInteractWithEntity", { player, target: elf, cancel: false }, "before");
  await mock.advance(1);
  return latest(before);
}
async function scenario(name, body) {
  await body();
  assert.deepEqual(mock.errors, [], "no uncaught error");
  console.log(`ok   book: ${name}`);
}
const learnAll = (state, chapters) => { for (const l of LESSONS) if (chapters.includes(l.chapter)) state.done[l.id] = true; };

await scenario("a new guest reads the chapter without the form closing, and learns a lesson", async () => {
  let book = await open();
  assert.deepEqual(book.names(), ["teaching", "farewell"]);
  const seen = book.walk(), shown = globalThis.__book.length;
  assert.ok(seen.has("teaching") && seen.has("lesson_harmony") && seen.has("lesson_elves") && !seen.has("offer") && !seen.has("task"));
  book.turn("teaching").turn("lesson_elves");
  assert.deepEqual(book.names(), ["learn", "back_teaching"]);
  book.turn("back_teaching").turn("back").turn("teaching").turn("lesson_elves");
  assert.equal(globalThis.__book.length, shown, "turning pages shows no new form");
  book = await book.press("learn");
  assert.ok(lessonDone(renownOf(player), "elves"));
  assert.equal(book.page.id, "teaching", "opens again on the chapter"); assert.ok(allKeys(book.text()).includes("result.learned"));
  book.turn("earlier").turn("lesson_elves");
  assert.deepEqual(book.names(), ["back_earlier"], "a finished lesson is only read");
  book.walk();
  assert.equal(await book.turn("back_earlier").turn("back").press("farewell"), undefined, "farewell ends the talk");
});

await scenario("a task is taken, kept, set aside", async () => {
  let book = await open();
  book = await book.turn("teaching").turn("lesson_dew").press("take");
  assert.equal(renownOf(player).task.id, "dew"); assert.equal(book.page.id, "main");
  assert.deepEqual(book.names(), ["task", "teaching", "farewell"]);
  assert.ok(!book.walk().has("lesson_dew"), "deed lessons hide while a task is held");
  book.turn("task"); assert.deepEqual(book.names(), ["set_aside", "back"]);
  book.turn("set_aside").turn("keep"); assert.equal(book.page.id, "task");
  book = await book.turn("set_aside").press("set_aside");
  assert.equal(renownOf(player).task, null); assert.equal(book.page.id, "main");
  const keys = allKeys(book.text()); assert.ok(keys.indexOf("greet.guest") === 0 && keys.includes("abandon.done"), "the greeting stays first, for its gold initial");
});

await scenario("a finished task opens the book on its page and is turned in", async () => {
  let book = await open((state) => { state.task = { kind: "lesson", id: "dew", ready: true, since: 0 }; });
  assert.equal(book.page.id, "task"); assert.deepEqual(book.names(), ["done", "set_aside", "back"]); book.walk();
  book = await book.press("done");
  assert.ok(lessonDone(renownOf(player), "dew")); assert.equal(book.page.id, "main");
});

await scenario("a request is offered, kept by Not now, accepted, and refused when the goods are gone", async () => {
  let book = await open((state) => learnAll(state, [1, 2]));
  assert.ok(book.names().includes("offer")); book.walk();
  const offer = renownOf(player).offer; assert.ok(offer);
  book.turn("offer").turn("not_now"); book.form.resolve({ canceled: true, cancelationReason: "UserClosed" }); await mock.advance(1);
  book = await click(); assert.equal(renownOf(player).offer, offer, "the same offer next time");
  book = await book.turn("offer").press("accept");
  assert.equal(renownOf(player).task.id, offer); book.walk();
  book = await open((state, p) => { learnAll(state, [1, 2]); state.task = { kind: "request", id: "g_bonemeal", spots: [] }; p.items[0] = { typeId: "minecraft:bone_meal", amount: 16 }; });
  assert.equal(book.page.id, "task", "no gardener near: the Loremaster takes it");
  player.items[0] = undefined;
  book = await book.press("done");
  assert.equal(book.page.id, "task"); assert.equal(renownOf(player).task.id, "g_bonemeal");
});

await scenario("the last lesson learned leaves only the earlier lessons", async () => {
  const last = LESSONS.filter((l) => !isTaskLesson(l)).at(-1).id;
  let book = await open((state) => { learnAll(state, [1, 2, 3]); delete state.done[last]; });
  book = await book.turn("teaching").turn(`lesson_${last}`).press("learn");
  assert.deepEqual([book.page.id, ...book.names()], ["teaching", "earlier", "back"]);
  assert.equal(book.walk().size, 4 + LESSONS.length, "main, chapter, earlier lessons, offer and every lesson");
  assert.ok(book.turn("back").names().includes("earlier"));
});

await scenario("Uneasy reads the Harmony lesson only; an answer given after the fall changes nothing; Shunned gets no book", async () => {
  let book = await open((_, p) => { harmonyOf(p).harmony = -10; });
  assert.deepEqual(book.names(), ["lesson_harmony", "farewell"]);
  assert.deepEqual(book.turn("lesson_harmony").names(), ["back_main"]); book.walk();
  book = await open(); book.turn("teaching").turn("lesson_dew");
  harmonyOf(player).harmony = -10; book = await book.press("take");
  assert.equal(renownOf(player).task, null); assert.deepEqual(book.names(), ["lesson_harmony", "farewell"]);
  assert.equal(await open((_, p) => { harmonyOf(p).harmony = -40; }), undefined);
});

await scenario("an answer from too far away is told and applied to nothing", async () => {
  const book = await open(); book.turn("teaching").turn("lesson_dew");
  player.location = { x: 40, y: 70, z: 0 };
  assert.equal(await book.press("take"), undefined); assert.equal(renownOf(player).task, null);
  assert.equal(keyOf(player.sent.at(-1)), "too_far");
});
delete globalThis.__book;
