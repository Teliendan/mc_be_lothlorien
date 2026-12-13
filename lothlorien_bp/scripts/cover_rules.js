// Which blocks a leaf litter or blossom cover may rest on (owner decision D3, 2026-12-10; vanilla part from the sweep, 2026-12-13).
// No @minecraft/server import: the caller passes the block id, a thunk for its permutation and a thunk for the collision test.
//   - `minecraft:` ids: the engine's own answer for vanilla leaf litter on the top face (cover_support_data.js, generated):
//     a plain allow list, or state rules for types where only some permutations allow (top slab, upside-down stair, closed
//     upside-down trapdoor); everything else in the namespace is refused
//   - `lothlorien:` ids: only the named full blocks (`listed`, support_policies.js); slabs, stairs, fences, leaves: refused
//   - every other namespace (another add-on's block, all treated alike): allowed exactly when the block has collision
// One shared module: the vanilla data is not repeated per cover. Runs on placement and neighbour change only, O(1) per check.
// Generated data: tools/derive_cover_support.py -> tools/data/vanilla_cover_support.json -> tools/configure_support.py.
import { VANILLA_COVER_ALLOW, VANILLA_COVER_RULES } from "./cover_support_data.js";

const VANILLA_ALLOW = new Set(VANILLA_COVER_ALLOW);
const VANILLA_RULES = new Map(Object.entries(VANILLA_COVER_RULES).map(([id, alternatives]) => [id, alternatives.map(alt => Object.entries(alt))]));

// true when the vanilla block of `typeId` (and, for a state-ruled type, its permutation) may carry a cover.
// `permutation` is a thunk, read only for the ~230 types that have a state rule.
export function vanillaCoverSurface(typeId, permutation) {
  if (VANILLA_ALLOW.has(typeId)) return true;
  const rule = VANILLA_RULES.get(typeId);
  if (!rule) return false;
  const p = permutation?.();
  if (!p) return false;
  return rule.some(alt => alt.every(([state, value]) => p.getState(state) === value));
}

export const OWN_NAMESPACES = new Set(["minecraft", "lothlorien"]);

// Dimension.getBlockBelow (stable in 2.12.0) returns the first block below a location that is solid: by default it
// skips air, passable blocks (no collision: vines, flowers, our own covers) and, with includeLiquidBlocks false, liquids.
// "The block directly beneath has collision" is therefore "the first solid block below the cover cell is that cell".
// maxDistance 2 leaves room for either reading of the distance (cell below = 1, or counted from the cover cell = 0);
// the position comparison, not the distance, decides.
export const COLLISION_SEARCH = { includePassableBlocks: false, includeLiquidBlocks: false, maxDistance: 2 };

// true when `dimension` has a block with collision directly below `cover`; undefined when the search failed (unloaded chunk).
export function hasCollisionBelow(dimension, cover, below) {
  let solid;
  try { solid = dimension.getBlockBelow(cover, COLLISION_SEARCH); } catch { return undefined; }
  return !!solid && solid.x === below.x && solid.y === below.y && solid.z === below.z;
}

// true / false / undefined (unknown). `listed` is the Set of our own full blocks, `permutation` and `collides` thunks evaluated
// only for a state-ruled vanilla type and for foreign namespaces.
export function coverSurface(listed, typeId, collides, permutation) {
  if (listed.has(typeId)) return true;
  if (typeId.startsWith("minecraft:")) return vanillaCoverSurface(typeId, permutation);
  const colon = typeId.indexOf(":");
  if (colon < 0 || OWN_NAMESPACES.has(typeId.slice(0, colon))) return false;
  return collides();
}
