// A permutation's custom components REPLACE the base list in its states (Microsoft Learn, custom components;
// seen in game on the Starstone Spike Trap, Bedrock 1.26.65, 2026-11-29). Every permutation that lists custom
// components must repeat the base ones (tools/configure_support.py keep_base_custom_components), or e.g. a
// growing chrysalis ignores the Golden Dandelion and a decaying leaf skips its frontier re-search.
import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';

const dir = new URL('../lothlorien_bp/blocks/', import.meta.url);
const custom = comps => Object.keys(comps || {}).filter(k => k.includes(':') && !k.startsWith('minecraft:') && !k.startsWith('tag:'));
let checked = 0;
for (const file of readdirSync(dir).filter(f => f.endsWith('.json'))) {
  const block = JSON.parse(readFileSync(new URL(file, dir), 'utf8'))['minecraft:block'];
  const base = custom(block.components);
  for (const [i, p] of (block.permutations || []).entries()) {
    const listed = custom(p.components);
    if (!listed.length) continue;
    checked++;
    for (const name of base) {
      assert.ok(listed.includes(name), `${file} permutation ${i} (${p.condition}) drops base component ${name}`);
      assert.deepEqual(p.components[name], block.components[name], `${file} permutation ${i}: ${name} keeps its parameters`);
    }
  }
}
assert.ok(checked >= 4, `expected the chrysalis, both buttons and the leaves, found ${checked}`);
console.log(`ok   permutation custom components keep the base list (${checked} permutations)`);
