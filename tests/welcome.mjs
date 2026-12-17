// First-join welcome (welcome.js) against the shared API mock: once per player, after the delay, never on respawn.
import assert from "node:assert/strict";
import { register } from "node:module";
register(new URL("../../../.claude/skills/bedrock-scripting/scripts/mock_loader.mjs", import.meta.url));
const { __mock: mock } = await import("@minecraft/server");
const { WELCOMED_PROPERTY, WELCOME_DELAY_TICKS, WELCOME_KEYS } = await import("../lothlorien_bp/scripts/welcome.js");

function player() {
  const p = mock.addEntity("minecraft:player", { x: 0, y: 70, z: 0 });
  p.sent = [];
  p.sendMessage = (m) => p.sent.push(m.translate);
  mock.players.push(p);
  return p;
}
const expected = WELCOME_KEYS.map((key) => `tel_lothlorien.message.${key}`);

let failures = 0;
async function scenario(name, fn) {
  try { await fn(); console.log(`ok - ${name}`); } catch (error) { failures++; console.log(`not ok - ${name}\n${error.stack}`); }
}

await scenario("a new player is welcomed once, after the delay", async () => {
  const p = player();
  mock.fire("playerSpawn", { player: p, initialSpawn: true });
  await mock.advance(WELCOME_DELAY_TICKS - 1);
  assert.deepEqual(p.sent, [], "not before the delay");
  await mock.advance(1);
  assert.deepEqual(p.sent, expected);
  assert.equal(p.getDynamicProperty(WELCOMED_PROPERTY), true);
  mock.fire("playerSpawn", { player: p, initialSpawn: true });
  await mock.advance(WELCOME_DELAY_TICKS);
  assert.deepEqual(p.sent, expected, "a later join does not repeat it");
});

await scenario("a respawn after death does not welcome", async () => {
  const p = player();
  mock.fire("playerSpawn", { player: p, initialSpawn: false });
  await mock.advance(WELCOME_DELAY_TICKS);
  assert.deepEqual(p.sent, []);
});

await scenario("a player who leaves before the delay is welcomed on the next join", async () => {
  const p = player();
  mock.fire("playerSpawn", { player: p, initialSpawn: true });
  p.isValid = false;
  await mock.advance(WELCOME_DELAY_TICKS);
  assert.deepEqual(p.sent, []);
  assert.equal(p.getDynamicProperty(WELCOMED_PROPERTY), undefined);
  p.isValid = true;
  mock.fire("playerSpawn", { player: p, initialSpawn: true });
  await mock.advance(WELCOME_DELAY_TICKS);
  assert.deepEqual(p.sent, expected);
});

await scenario("a quick rejoin inside the delay still welcomes once", async () => {
  const p = player();
  mock.fire("playerSpawn", { player: p, initialSpawn: true });
  await mock.advance(10);
  mock.fire("playerSpawn", { player: p, initialSpawn: true });
  await mock.advance(WELCOME_DELAY_TICKS);
  assert.deepEqual(p.sent, expected);
});

if (failures) { console.log(`${failures} welcome scenario(s) failed`); process.exit(1); }
console.log("welcome: all scenarios passed");
