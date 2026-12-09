// Which blocks a leaf litter or blossom cover may rest on (owner decision D3, 2026-12-10, game 1.26.70).
// No @minecraft/server import: the caller passes the block ids and a thunk for the collision test.
//   - listed ids (support_policies.js: the exact vanilla full-top list and Lothlorien's own full blocks): allowed
//   - any other `minecraft:` or `lothlorien:` id (slabs, stairs, fences, walls, thin blocks, plants): refused
//   - every other namespace (another add-on's block, all treated alike): allowed exactly when the block has collision
// Generated list: tools/cover_surfaces.py via tools/configure_support.py.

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

// true / false / undefined (unknown). `listed` is a Set of ids, `collides` a thunk evaluated only for foreign namespaces.
export function coverSurface(listed, typeId, collides) {
  if (listed.has(typeId)) return true;
  const colon = typeId.indexOf(":");
  if (colon < 0 || OWN_NAMESPACES.has(typeId.slice(0, colon))) return false;
  return collides();
}
