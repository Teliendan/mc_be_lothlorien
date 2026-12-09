// Collision boxes are min/max lists from block format 1.26.70. These helpers convert a box back to the
// origin/size numbers the assertions were written in (the inverse of the engine's own upgrade formula,
// workspace .claude/skills/bedrock-blocks/scripts/block_format.py to_origin_size), so each assertion keeps its meaning.
export function toOriginSize(box) {
  if (box.origin) return box;
  const { min, max } = box;
  return { origin: [8 - max[0], min[1], min[2] - 8], size: [max[0] - min[0], max[1] - min[1], max[2] - min[2]] };
}
export const collisionBoxes = (value) => (Array.isArray(value) ? value : [value]).map(toOriginSize);
