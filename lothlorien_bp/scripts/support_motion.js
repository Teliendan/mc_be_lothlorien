import { system } from "@minecraft/server";
import { SUPPORT_POLICIES } from "./support_policies.js";
import { createNeighborSupport } from "./support_neighbor.js";
import { supportOffset } from "./antler_rules.js";
import { permFace, queueRopeRemoval } from "./elven_rope.js";
import { readBlock } from "./world_util.js";
import { cornSoilAllowed, CORN_ORIGIN } from "./crop_rules.js";
import { coverSurface, hasCollisionBelow } from "./cover_rules.js";
import { ropeRests } from "./village_blocks.js";

// Support survival by native neighbour change (Minecraft 1.26.70, minecraft:neighbor_change + onNeighborChanged;
// docs/BLOCK_SUPPORT.md). Every definition in support_policies.js carries `tel_lothlorien:motion_support` and declares the
// directions it listens to (tools/configure_support.py). The shared support_neighbor.js decides: the support cell
// became a moving block or piston head (even when a valid block replaces it) or is no longer valid -> remove.
// Named support lists as sets (covers: only Lothlorien's own full blocks; the vanilla list is one shared module, cover_rules.js).
const ALLOWED = new Map(Object.entries(SUPPORT_POLICIES).filter(([, p]) => p.allowed).map(([id, p]) => [id, new Set(p.allowed)]));
const isRope = typeId => typeId.startsWith("tel_lothlorien:elven_rope");
export function describeSupport(block) {
  const policy = SUPPORT_POLICIES[block.typeId];
  if (!policy) return undefined;
  const p = block.permutation, part = p.getState("minecraft:multi_block_part") || 0;
  const face = policy.mount === "rope" ? p.getState(block.typeId.endsWith("_hanging") ?
    "minecraft:cardinal_direction" : "tel_lothlorien:face") : p.getState("minecraft:block_face");
  const offset = policy.mount === "face" || policy.mount === "rope" ? supportOffset(face) :
    { x: 0, y: policy.mount === "ceiling" ? 1 : -1 - (policy.mount === "door" ? part : 0), z: 0 };
  if (!offset) return undefined;
  const { x, y, z } = block.location;
  const cropOrigin = block.typeId === "tel_lothlorien:western_corn" ? p.getState(CORN_ORIGIN) === true : undefined;
  const covers = policy.foreign === "collision";
  return { identity: `${block.typeId}|${face || policy.mount}|${part}${cropOrigin === undefined ? "" : `|wild=${cropOrigin}`}`,
    supports: [{ position: { x: x + offset.x, y: y + offset.y, z: z + offset.z },
      valid: support => cropOrigin !== undefined ? cornSoilAllowed(cropOrigin, support.typeId) :
        covers ? coverSurface(ALLOWED.get(block.typeId), support.typeId, () => hasCollisionBelow(support.dimension, block.location, support.location), () => support.permutation) :
        policy.allowed ? ALLOWED.get(block.typeId).has(support.typeId) : !support.isAir && !support.isLiquid }] };
}
function remove(block) {
  if (isRope(block.typeId)) {
    const face = block.permutation.getState(block.typeId.endsWith("_hanging") ? "minecraft:cardinal_direction" : "tel_lothlorien:face");
    queueRopeRemoval(block.dimension, block.location, face); // one job walks the rope; the other pieces' entries find it gone
    return;
  }
  // Native multiblock destruction handles the other door part and a single item.
  const { x, y, z } = block.location;
  block.dimension.runCommand(`setblock ${x} ${y} ${z} air destroy`);
}
export const support = createNeighborSupport({ describe: describeSupport, read: readBlock, remove, runJob: job => system.runJob(job) });

// Rope remainder: a piece pushed or popped natively (a piston moved its wall, a command, a player) leaves the rest
// hanging. A rope piece that sees its up or down neighbour change from a piece of its own rope to anything else removes
// its side of the rope (queued: a 64-piece rope is one walk, the other pieces' events find it gone). Except a lower
// piece that became ground or a landing plank: the village rope fit buries the foot of a rope on a slope, the harbour lays its landing over it; the rope above hangs on.
function ropeRemainder(event) {
  const block = event.block;
  if (!isRope(block.typeId)) return;
  const face = permFace(block.permutation);
  for (const change of event.getChanges()) {
    const direction = String(change.direction).toLowerCase();
    if ((direction === "up" || direction === "down") && permFace(change.previousPermutation) === face &&
        permFace(change.blockPermutation) !== face && !(direction === "down" && ropeRests(change.blockPermutation?.type.id))) {
      queueRopeRemoval(event.dimension ?? block.dimension, block.location, face);
      return;
    }
  }
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("tel_lothlorien:motion_support", {
    beforeOnPlayerPlace(event) {
      const policy = SUPPORT_POLICIES[event.permutationToPlace.type.id];
      if (policy?.foreign === "collision") { // covers: the block below must be a listed surface or another add-on's solid block
        const { x, y, z } = event.block.location, below = readBlock(event.dimension, { x, y: y - 1, z });
        const allowed = below && coverSurface(ALLOWED.get(event.permutationToPlace.type.id), below.typeId,
          () => hasCollisionBelow(event.dimension, event.block.location, below.location), () => below.permutation);
        if (allowed !== true) event.cancel = true;
        return;
      }
      if (policy?.mount !== "face") return;
      const face = String(event.face).toLowerCase();
      const offset = supportOffset(face);
      if (!offset) { event.cancel = true; return; }
      // Bind the actual clicked face without resetting powered or other states.
      event.permutationToPlace = event.permutationToPlace.withState("minecraft:block_face", face);
      const { x, y, z } = event.block.location;
      const support = readBlock(event.dimension, { x: x + offset.x, y: y + offset.y, z: z + offset.z });
      if (!support || support.isAir || support.isLiquid) event.cancel = true;
    },
    onPlace: ({ block }) => support.check(block),
    onNeighborChanged(event) {
      support.onNeighborChanged(event);
      ropeRemainder(event);
    },
  });
});
