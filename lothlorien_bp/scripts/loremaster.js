import { message } from "./messages.js";
// The Loremaster's dialog: using the Loremaster elf opens his book. Rules and values: renown_rules.js; state, inventory and
// feedback: renown_game.js. One form carries every page (loremaster_pages.js, drawn by tools/make_loremaster_book.py): main, teaching (a chapter),
// earlier (finished lessons), task (the current task), abandon (confirm), offer (a request on offer) and one page per lesson. Turning pages
// happens in the client, so reading never closes the form and the script sees none of it. Only a button that changes something answers; the book
// then opens again on the page that follows (HOMES), with its news on top. Turn-ins are told in chat lines (renown_game.js).
// The Loremaster only GIVES requests. They are handed over to the trader of the profession (a small form on that elf, below), or to the
// Loremaster himself when no elf of that profession lives within SEARCH_RADIUS (deliveryPlace in renown_rules.js). The offer and the task screen
// say in which direction the trader lives.
// The before event only decides and cancels (read-only mode); the forms open next tick, because show() is not allowed in read-only mode.
// All form text is RawMessage { translate }. Selections are mapped through an array filled only by button() calls: labels do not count.
import { system, world } from "@minecraft/server";
import { ActionFormData } from "@minecraft/server-ui";
import { ELF_ID, PROFESSIONS } from "./elf_rules.js";
import { say, traderProfession } from "./entity_util.js";
import { nativeElfUse } from "./elf_native_use.js";
import { greet, speak } from "./voice.js";
import { HOMES, PAGES } from "./loremaster_pages.js";
import { bandOf, statusLine } from "./harmony.js";
import { harmonyOf, showStatus } from "./harmony_game.js";
import { repeatedUse } from "./use_guard.js";
import {
  SEARCH_RADIUS, abandonTask, accept, completeLore, currentOffer, deliveryPlace, deliveryPlan, elfAccepts, isTaskLesson, lessonById, lessonDone,
  menuFor, rankOf, requestById, requestsLeft, takeLesson, taskStatus,
} from "./renown_rules.js";
import { baselineHarmonyNudge, celebrate, handOver, inventoryCounts, rankProgress, renownOf, saveRenown, saplingsPlanted, turnInLesson } from "./renown_game.js";

const LOREMASTER_VARIANT = PROFESSIONS.indexOf("loremaster");
const MAX_DISTANCE = 12; // the Loremaster must still be this close when an answer is applied (he strolls up to 6 blocks from home)
const BUSY_RETRIES = 10;
const BUSY_WAIT_TICKS = 10;
const MAX_ANSWERS = 100;

const ICON = {
  ready: "textures/ui/confirm", done: "textures/ui/check", offered: "textures/items/book_writable", lore: "textures/items/book_normal",
  teaching: "textures/items/book_enchanted", kin: "textures/items/bundle", setAside: "textures/ui/trash_default", back: "textures/tel/lothlorien/book/icon_back",
  farewell: "textures/items/nether_star",
};
// Icon of the task: its item in this pack (lessons) or the profession's typical item (requests).
const LESSON_ICON = {
  harmony: "mallorn_blossom", dew: "morning_dew", nectar: "mallorn_nectar", lembas: "lembas_wrapped", fireflies: "bottle_of_fireflies",
  rope: "elven_rope", gifts: "mallorn_acorn",
};
const PROFESSION_ICON = { gardener: "mallorn_acorn", healer: "mallorn_nectar", woodwright: "elven_rope", lamplighter: "bottle_of_fireflies" };
const itemIcon = (name) => `textures/tel/lothlorien/items/${name}`;

const open = new Map(); // player ids -> dialog token (an old answer cannot affect a rejoined player's dialog)
const BUSY = Symbol("busy");
// Styled forms (tools/make_loremaster_book.py writes the RP layout): the title markers are formatting codes, so a
// plain form never shows them; they pick the Loremaster's book or a trader's note. CAP in front of "Mae govannen"
// (the same in every language) lets the book draw the gold initial M. Text colours are dark for the cream page.
// Markers only, never prose: spelled as code letters (FAMILY tnd + mbq book + opening page / mnq note, then r; CAP rcpr).
const codes = (letters) => [...letters].map((c) => `§${c}`).join("");
const bookTitle = (home) => codes(`tndmbq${HOMES.indexOf(home)}r`); // the digit picks the page the book opens on
const NOTE_TITLE = codes("tndmnqr");
const CAP = codes("rcpr");

const t = (key, ...values) => message(key, ...values);
const join = (...parts) => ({ rawtext: parts.map((p) => (typeof p === "string" ? { text: p } : p)) });
const lines = (list) => join(...list.flatMap((x, i) => (i ? ["\n\n", x] : [x])));
// Information in a window (status, renown, progress, task lines, headings) is dark grey on the book's cream page; the
// Loremaster's own words stay in the page's ink (dark since the book). §r ends it: a colour code would otherwise carry into the following text.
const info = (x) => join("§8", x, "§r");

function isLoremaster(entity) {
  try {
    return entity.typeId === ELF_ID && entity.getComponent("minecraft:variant")?.value === LOREMASTER_VARIANT;
  } catch {
    return false;
  }
}

// Living, loaded elves of the four professions around the Loremaster: [{ profession, x, z }] (live positions).
function tradersAround(loremaster) {
  try {
    return loremaster.dimension.getEntities({ type: ELF_ID, location: loremaster.location, maxDistance: SEARCH_RADIUS })
      .map((e) => ({ profession: traderProfession(e), x: e.location.x, z: e.location.z }))
      .filter((e) => e.profession);
  } catch {
    return [];
  }
}

// Where the request of `profession` is handed over, seen from this Loremaster (see deliveryPlace).
const placeFor = (ctx, profession) => deliveryPlace(profession, tradersAround(ctx.elf), ctx.elf.location);

// The "where" line under a request text: the trader's direction, or "I ask in their place" when none lives near.
function whereLine(profession, place) {
  if (place.who !== "trader") return t(`lore.where.none.${profession}`);
  if (place.direction === "nearby") return info(t("lore.where.near", t(`lore.who.${profession}`)));
  return info(t("lore.where.dir", t(`lore.who.${profession}`), t(`lore.dir.${place.direction}`)));
}

const wait = (ticks) => new Promise((resolve) => system.runTimeout(resolve, ticks));

// The opening of one dialog session (Loremaster or a trader's delivery form); never on retries or when the book opens again.
function greetOnce(player, elf) {
  try { greet(elf, player, bandOf(harmonyOf(player).harmony)); } catch { /* speech is decoration */ }
}

// Shows a form; "UserBusy" (another screen open, or the interaction itself still closing) is retried.
// Resolves to the response, undefined (closed) or BUSY (gave up).
async function show(player, form) {
  for (let i = 0; i < BUSY_RETRIES; i++) {
    const res = await form.show(player);
    if (!res.canceled) return res;
    if (res.cancelationReason !== "UserBusy") return undefined;
    await wait(BUSY_WAIT_TICKS);
  }
  return BUSY;
}

// Shows a form and resolves to the entry of `actions` (one per button() call) that was pressed, or undefined.
// A dropped answer (the player walked away, or the busy retries ran out) is told in chat instead of closing silently.
async function ask(ctx, form, actions) {
  const res = await show(ctx.player, form);
  if (res === BUSY) {
    say(ctx.player, t("lore.busy"));
    return undefined;
  }
  if (!res) return undefined;
  if (!ctx.ok()) { // the world went on while the form was open: apply nothing if it changed
    say(ctx.player, t("lore.too_far"));
    return undefined;
  }
  return actions[res.selection];
}

function makeContext(player, elf, token) {
  const nameTag = elf.nameTag;
  return {
    player,
    elf,
    name: nameTag ? { text: nameTag } : t("lore.title"),
    ok() {
      try {
        return open.get(player.id) === token && player.isValid && elf.isValid && elf.dimension.id === player.dimension.id
          && Math.hypot(elf.location.x - player.location.x, elf.location.z - player.location.z, (elf.location.y - player.location.y) / 2) <= MAX_DISTANCE;
      } catch {
        return false;
      }
    },
  };
}

// ---- Shared reads ----
function view(ctx) {
  const state = renownOf(ctx.player);
  const band = bandOf(harmonyOf(ctx.player).harmony);
  return { state, band, menu: menuFor(band, state) };
}

// "active" | "ready" | undefined for the current task (inventory and planted saplings are read now; vanished sapling cells are dropped and saved).
function statusOf(ctx, state) {
  const task = state.task;
  if (!task) return undefined;
  const request = task.kind === "request" ? requestById(task.id) : undefined;
  const status = taskStatus(state, {
    harmony: harmonyOf(ctx.player).harmony,
    counts: request && !request.deed ? inventoryCounts(ctx.player) : {},
    saplings: request?.deed ? saplingsPlanted(ctx.player) : 0,
  });
  if (request?.deed) saveRenown(ctx.player);
  return status;
}

const taskName = (task) => (task.kind === "lesson" ? t(`lore.lesson.${task.id}.name`) : t(`lore.req.prof.${requestById(task.id).profession}`));
const taskIcon = (task) => itemIcon(task.kind === "lesson" ? LESSON_ICON[task.id] : PROFESSION_ICON[requestById(task.id).profession]);
// Status line of the task: a ready request that goes to a trader says "Bring it to the <profession>", else "Return to me" / "Not done yet".
function statusText(ctx, task, status) {
  if (status !== "ready") return t("lore.status.active");
  if (task.kind === "request") {
    const profession = requestById(task.id).profession;
    if (placeFor(ctx, profession).who === "trader") return t(`lore.status.bring.${profession}`);
  }
  return t("lore.status.ready");
}
const BACK = { text: t("lore.btn.back"), icon: ICON.back };

function progressLine(player, request) {
  if (request.deed) return info(t("lore.saplings.counted", Math.min(request.deed.count, saplingsPlanted(player)), request.deed.count));
  const plan = deliveryPlan(request, inventoryCounts(player));
  return info(t("lore.req.have", plan.have, plan.need));
}


// ---- The pages: page id -> { body, slots: { slot name: { text, icon, act? } } } ----
// A slot that is not given stays hidden; `act` = [ACTIONS key, argument] of a real button. Pages no row leads to are not built.
const lessonRow = (id, icon) => [`lesson_${id}`, { text: t(`lore.lesson.${id}.name`), icon }];

function mainPage(ctx, { state, band, menu }, status, notice) {
  const { player } = ctx;
  const full = menu.mode === "full";
  // Layout: the Loremaster's words first, then a grey standing block (Harmony, Renown, progress) right above
  // the buttons it explains; "Your task:" last, as the label of the task button.
  const parts = [band === "friend" || band === "guest" ? join(CAP, t(`lore.greet.${band}`)) : t("lore.greet.uneasy")];
  if (notice) parts.push("\n\n", notice);
  const slots = {};
  if (full) {
    if (!menu.requestsOpen) parts.push("\n\n", t("lore.requests.locked"));
    else if (!state.task && requestsLeft(state) === 0) parts.push("\n\n", t("lore.requests.none"));
  } else if (state.task) parts.push("\n\n", t("lore.requests.paused"));
  parts.push("\n\n", statusLine(harmonyOf(player)));
  if (full) parts.push("\n", info(join(t("lore.rank.line", t(`lore.rank.${rankOf(state.points)}`)), "\n", rankProgress(state))));
  if (full) {
    if (state.task) {
      parts.push("\n\n", info(t("lore.task.header")));
      slots.task = { text: join(taskName(state.task), "\n", statusText(ctx, state.task, status)), icon: status === "ready" ? ICON.ready : taskIcon(state.task) };
    }
    const { chapter, offered, lore, done } = menu.teaching;
    if (chapter <= 3) slots.teaching = { text: join(t("lore.btn.teaching", t(`lore.chapter.${chapter}`)), "\n", t("lore.teach.count", offered.length + lore.length)), icon: ICON.teaching };
    else if (done.length) slots.earlier = { text: t("lore.btn.earlier"), icon: ICON.done };
    if (menu.canOfferRequest) slots.offer = { text: t("lore.btn.request_new"), icon: ICON.kin };
  } else { // Uneasy: only the Harmony lesson, to read
    for (const id of [...menu.teaching.offered, ...menu.teaching.done]) Object.assign(slots, Object.fromEntries([lessonRow(id, ICON.lore)]));
  }
  slots.farewell = { text: t("lore.btn.farewell"), icon: ICON.farewell };
  return { body: join(...parts), slots };
}

// A chapter: its lessons (deed lessons hide while a task is held), "Earlier lessons". `notice` = a line for the top ("You have learned: X").
function teachingPage({ state, menu }, notice) {
  const { chapter, offered, lore, done } = menu.teaching;
  const parts = notice ? [notice] : [];
  parts.push(info(chapter <= 3 ? t(`lore.chapter.${chapter}`) : t("lore.btn.earlier")));
  if (state.task && offered.length) parts.push(t("lore.teach.busy"));
  const slots = Object.fromEntries([...(state.task ? [] : offered).map((id) => lessonRow(id, ICON.offered)), ...lore.map((id) => lessonRow(id, ICON.lore))]);
  if (done.length) slots.earlier = { text: t("lore.btn.earlier"), icon: ICON.done };
  return { body: lines(parts), slots: { ...slots, back: BACK } };
}

// A lesson. Reminders (finished lessons, Uneasy) are read-only; a lore lesson ends with "I understand", a deed / Harmony lesson with "Take this task".
function lessonPage({ state, menu }, id) {
  const full = menu.mode === "full";
  const done = lessonDone(state, id);
  const parts = [t(`lore.lesson.${id}.text`)];
  const slots = { [full ? (done ? "back_earlier" : "back_teaching") : "back_main"]: BACK };
  if (full && !done) {
    if (isTaskLesson(lessonById(id))) {
      parts.push(info(t("lore.lesson.task", t(`lore.lesson.${id}.goal`))));
      if (!state.task) slots.take = { text: t("lore.btn.take"), icon: ICON.ready, act: ["takeLesson", id] };
    } else slots.learn = { text: t("lore.btn.understand"), icon: ICON.ready, act: ["learn", id] };
  }
  return { body: lines(parts), slots };
}

// "It is done" on the task page: lessons, and requests only when the Loremaster takes them himself (no trader lives near).
const endsHere = (ctx, task) => task.kind === "lesson" || placeFor(ctx, requestById(task.id).profession).who !== "trader";

// The current task: its text, the status, "It is done" when ready, "Set this aside".
function taskPage(ctx, { state: { task } }, status) {
  const parts = [];
  if (task.kind === "lesson") parts.push(t(`lore.lesson.${task.id}.text`), info(t("lore.lesson.task", t(`lore.lesson.${task.id}.goal`))));
  else {
    const request = requestById(task.id);
    parts.push(t(`lore.req.${task.id}.text`), whereLine(request.profession, placeFor(ctx, request.profession)), progressLine(ctx.player, request));
  }
  const atMe = endsHere(ctx, task);
  parts.push(status !== "ready" ? t("lore.status.active") : atMe ? t("lore.status.done") : statusText(ctx, task, status));
  const slots = { set_aside: { text: t("lore.btn.set_aside"), icon: ICON.setAside }, back: BACK };
  if (status === "ready" && atMe) slots.done = { text: t("lore.btn.done"), icon: ICON.ready, act: ["turnIn"] };
  return { body: lines(parts), slots };
}

const abandonPage = () => ({
  body: t("lore.abandon.ask"),
  slots: { keep: { text: t("lore.btn.keep"), icon: ICON.back }, set_aside: { text: t("lore.btn.set_aside"), icon: ICON.setAside, act: ["setAside"] } },
});

// "A task from my kin": the request on offer; "I will" makes it the current task, "Not now" keeps the offer for next time.
const offerPage = (ctx, offer) => ({
  body: lines([t(`lore.req.${offer.id}.text`), whereLine(offer.profession, placeFor(ctx, offer.profession))]),
  slots: { accept: { text: t("lore.btn.accept"), icon: ICON.ready, act: ["accept"] }, not_now: { text: t("lore.btn.notnow"), icon: ICON.back } },
});

// Every page the player can turn to now. `news` = { home, notice }: a line on the page the book opens on.
function buildPages(ctx, now, { home, notice }) {
  const { state, menu } = now;
  const { offered, lore, done } = menu.teaching;
  const status = statusOf(ctx, state);
  const pages = {};
  if (menu.mode === "full") {
    pages.teaching = teachingPage(now, home === "teaching" ? notice : undefined);
    if (done.length) pages.earlier = { body: t("lore.remind.body"), slots: { ...Object.fromEntries(done.map((id) => lessonRow(id, ICON.done))), back: BACK } };
    if (state.task) {
      pages.task = taskPage(ctx, now, status);
      pages.abandon = abandonPage();
    }
    if (menu.canOfferRequest) {
      const offer = currentOffer(state);
      saveRenown(ctx.player); // a new pull changes the state
      pages.offer = offerPage(ctx, offer);
    }
  }
  for (const id of [...offered, ...lore, ...done]) pages[`lesson_${id}`] = lessonPage(now, id);
  pages.main = mainPage(ctx, now, status, home === "main" ? notice : undefined);
  return pages;
}

// The form of these pages in the order the layout expects; `actions` gets one entry per button() call.
function bookForm(ctx, pages, home, actions) {
  const form = new ActionFormData().title(join(bookTitle(home), ctx.name)).body(pages.main.body);
  for (const { id, slots } of PAGES) {
    const page = pages[id];
    if (id !== "main") form.label(page?.body ?? " ");
    for (const { name } of slots) {
      const slot = page?.slots[name];
      if (slot?.icon) form.button(slot.text, slot.icon);
      else form.button(slot?.text ?? "");
      actions.push(slot?.act);
    }
  }
  return form;
}

// ---- Real buttons: each applies its change if it still holds and gives the page the book opens on next ----
const ACTIONS = {
  takeLesson({ player, elf }, state, id) {
    if (takeLesson(state, id, system.currentTick)) {
      saveRenown(player);
      baselineHarmonyNudge(player);
      speak(elf, "task_taken", player);
    }
    return { home: "main" };
  },
  learn({ player, elf }, state, id) {
    const result = completeLore(state, id);
    if (!result) return { home: "teaching" };
    saveRenown(player);
    celebrate(player, [result], elf);
    speak(elf, "completion", player);
    const learned = t("lore.result.learned", t(`lore.lesson.${id}.name`));
    return { home: "teaching", notice: info(result.chapterOpened ? join(learned, "\n", t("lore.chapter.opened")) : learned) };
  },
  turnIn({ player, elf }, state) { // paid in chat; a refusal (not ready after all) is told in chat and the task stays
    if (!state.task) return { home: "main" };
    const paid = state.task.kind === "lesson" ? turnInLesson(player, state, elf) : handOver(player, state, elf);
    return { home: paid ? "main" : "task" };
  },
  accept({ player, elf }, state) {
    if (accept(state)) {
      saveRenown(player);
      speak(elf, "task_taken", player);
    }
    return { home: "main" };
  },
  setAside({ player }, state) {
    if (!abandonTask(state)) return { home: "main" };
    saveRenown(player);
    return { home: "main", notice: info(t("lore.abandon.done")) };
  },
};

// Request holders can hand over their goods or grant one use of the native shop screen.
async function traderDialog(ctx, profession) {
  const { player } = ctx;
  const state = renownOf(player);
  if (!elfAccepts(state, profession)) return;
  const request = requestById(state.task.id);
  const status = statusOf(ctx, state);
  const buttons = [];
  if (status === "ready") buttons.push({ text: t("lore.btn.handover"), icon: ICON.ready, act: "handOver" });
  buttons.push({ text: join(t("lore.btn.trade"), "\n§8", t("lore.btn.trade_hint")), icon: "textures/items/emerald", act: "trade" });
  buttons.push({ text: t("lore.btn.farewell"), icon: ICON.farewell });
  // the request first, then the grey block: Harmony and what the player carries (same layout as the Loremaster's main window)
  const form = new ActionFormData().title(join(NOTE_TITLE, { translate: `tel_lothlorien.elf.profession.${profession}` }))
    .body(join(t(`lore.req.${request.id}.text`), "\n\n", statusLine(harmonyOf(player)), "\n", progressLine(player, request)));
  for (const b of buttons) form.button(b.text, b.icon);
  const act = await ask(ctx, form, buttons.map((b) => b.act));
  const current = renownOf(player);
  const band = bandOf(harmonyOf(player).harmony);
  if (!ctx.ok() || !elfAccepts(current, profession) || current.task.id !== request.id || band === "shunned" || band === "hated") return;
  if (act === "trade") return "trade";
  if (act === "handOver" && handOver(player, current, ctx.elf)) return "handed";
}

// The book opens on the task page when the task can be turned in right here (a ready request otherwise goes to its trader).
function firstPage(ctx) {
  const { state, menu } = view(ctx);
  return menu.mode === "full" && state.task && statusOf(ctx, state) === "ready" && endsHere(ctx, state.task) ? "task" : "main";
}

async function dialog(ctx) {
  let next = { home: firstPage(ctx) };
  for (let guard = 0; guard < MAX_ANSWERS; guard++) {
    if (!ctx.ok()) {
      say(ctx.player, t("lore.too_far"));
      return;
    }
    const { player } = ctx;
    const now = view(ctx);
    const { menu } = now;
    if (menu.mode === "hated" || menu.mode === "shunned") {
      if (menu.mode === "shunned") player.sendMessage(t("lore.shunned"));
      showStatus(player); // no window opens: the action bar tells why
      return;
    }
    const pages = buildPages(ctx, now, next);
    const actions = [];
    const act = await ask(ctx, bookForm(ctx, pages, pages[next.home] ? next.home : "main", actions), actions);
    if (!act) return;
    const answer = view(ctx); // Harmony may have changed while the player was reading
    next = answer.menu.mode === "full" ? ACTIONS[act[0]](ctx, answer.state, act[1]) : { home: "main" };
  }
}

async function openDialog(player, elf, profession) {
  if (open.has(player.id)) return;
  const token = {};
  open.set(player.id, token);
  try {
    greetOnce(player, elf);
    if (profession) return await traderDialog(makeContext(player, elf, token), profession);
    await dialog(makeContext(player, elf, token));
  } catch {
    // player or Loremaster gone mid-dialog
  } finally {
    if (open.get(player.id) === token) open.delete(player.id);
  }
}

export function openTraderForm(player, elf, profession) {
  return openDialog(player, elf, profession);
}

export function startLoremaster() {
  world.beforeEvents.playerInteractWithEntity.subscribe((event) => {
    const { player, target, itemStack } = event;
    if (!isLoremaster(target)) return;
    if (nativeElfUse(target, itemStack)) return;
    event.cancel = true;
    if (open.has(player.id) || repeatedUse(player, "loremaster")) return; // the event repeats for one use
    system.run(() => {
      if (target.isValid && player.isValid) openDialog(player, target);
    });
  });
  world.afterEvents.playerLeave.subscribe(({ playerId }) => open.delete(playerId));
}
