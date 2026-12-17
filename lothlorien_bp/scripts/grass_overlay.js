import { world, system } from "@minecraft/server";
import { readBlock } from "./deferred_use.js";
import { FACE_OFFSET, cellKey } from "./world_util.js";
import { withSpot } from "./flora_table.js";

// WORKAROUND for MCPE-184249 (https://bugs-legacy.mojang.com/browse/MCPE-184249): in low light the
// engine turns grass under our plants and covers into dirt, whatever their light_dampening (vanilla
// plants are exempt). Blocks patched by .claude/skills/bedrock-block-families/scripts/add_grass_overlay.py
// draw a grass top over that dirt while state `on_grass` is set. Only place and break events run here,
// nothing on a timer. Remove this file and the patch once Mojang fixes the bug.
// The same two placement routes give the four plants their off-centre spot (flora_table.js): native minecraft:random_offset
// would move the grass top too. Once the bug is fixed that component replaces the spots (tools/make_flower_spots.py).
export const ON_GRASS = "tel_lothlorien:on_grass";
const GRASS = "minecraft:grass_block";
const DIRT = "minecraft:dirt";

// For script placement (bone meal): the plant's spot, and the grass top when the block below is grass.
export function markOnGrass(block) {
  const placed = block.permutation;
  if (!(ON_GRASS in placed.getAllStates())) return;
  let next = withSpot(placed, block);
  if (block.below()?.typeId === GRASS) next = next.withState(ON_GRASS, true);
  if (next !== placed) block.setPermutation(next);
}

system.beforeEvents.startup.subscribe(({ blockComponentRegistry }) => {
  blockComponentRegistry.registerCustomComponent("tel_lothlorien:grass_overlay", {
    beforeOnPlayerPlace(event) {
      event.permutationToPlace = withSpot(event.permutationToPlace, event.block);
      // A cover replaced by a cover (replaceable) leaves its dirt below: keep drawing the grass top.
      if (event.block.below()?.typeId !== GRASS && event.block.permutation.getState(ON_GRASS) !== true) return;
      event.permutationToPlace = event.permutationToPlace.withState(ON_GRASS, true);
    },
  });
});

// Picking the plant up shows the ground: give back the grass the engine took.
world.afterEvents.playerBreakBlock.subscribe(({ block, brokenBlockPermutation }) => {
  if (brokenBlockPermutation.getAllStates()[ON_GRASS] !== true) return;
  const below = block.below();
  if (below?.typeId === DIRT) below.setType(GRASS);
});

// The covers are replaceable: another block placed into a grass-top cover's cell removes the cover without a break
// event (onBreak skips replaced blocks). Remember the cell a click may replace; after that placement give the grass back.
const REPLACEABLE = new Set(["tel_lothlorien:mallorn_leaf_carpet", "tel_lothlorien:mallorn_blossom"]);
const pending = new Map(); // player id -> cell key
world.beforeEvents.playerInteractWithBlock.subscribe(({ block, blockFace, player }) => {
  pending.delete(player.id);
  let target = block;
  if (!REPLACEABLE.has(block.typeId)) {
    const offset = FACE_OFFSET[blockFace];
    if (!offset) return;
    target = readBlock(block.dimension, { x: block.x + offset[0], y: block.y + offset[1], z: block.z + offset[2] });
  }
  if (REPLACEABLE.has(target?.typeId) && target.permutation.getState(ON_GRASS) === true)
    pending.set(player.id, cellKey(target.dimension, target.location));
});
world.afterEvents.playerPlaceBlock.subscribe(({ block, dimension, player }) => {
  const key = pending.get(player.id);
  if (key === undefined) return;
  pending.delete(player.id);
  if (key !== cellKey(dimension, block.location) || REPLACEABLE.has(block.typeId)) return;
  const below = block.below();
  if (below?.typeId === DIRT) below.setType(GRASS);
});
