// node tools/build_memorial.mjs [--preview]
import { mkdirSync, writeFileSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { MEMORIAL_FEATURE, MEMORIAL_FILES, buildMemorial, memorialFeature } from "./memorial.mjs";
import { placeEntities, toMcstructure } from "../../../.claude/skills/bedrock-worldgen/scripts/mcstructure.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
export function writeMemorial() {
  const dir = join(root, "lothlorien_bp", "structures", "tel_lothlorien");
  mkdirSync(dir, { recursive: true });
  // Natural feature copy (placed by the shared site rule, build_flower_garden.mjs).
  const memorial = buildMemorial();
  const encoded = toMcstructure(memorial.blocks, MEMORIAL_FEATURE.size, MEMORIAL_FEATURE.offset, placeEntities(memorial.entities, MEMORIAL_FEATURE.offset));
  if (encoded.clipped) throw new Error(`memorial feature clips ${encoded.clipped} blocks`);
  writeFileSync(join(dir, MEMORIAL_FEATURE.id.split(":")[1] + ".mcstructure"), encoded.buffer);
  mkdirSync(join(root, "lothlorien_bp", "features"), { recursive: true });
  writeFileSync(join(root, "lothlorien_bp", MEMORIAL_FILES.feature), JSON.stringify(memorialFeature(), null, 2) + "\n");
  console.log(`${MEMORIAL_FEATURE.id}: ${encoded.buffer.length} bytes, leaf deck, banner pillar and two benches`);
  return memorial;
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  const memorial = writeMemorial();
  if (process.argv.includes("--preview")) {
    const { renderBlocks } = await import("./textured_render.mjs");
    const dir = join(root, "..", "..", "temp", "memorial");
    mkdirSync(dir, { recursive: true });
    for (const rot of [0, 1, 2, 3]) renderBlocks(memorial.blocks, join(dir, `leaf-${rot}.png`),
      { ppb: 42, rot, bg: [191, 207, 213] });
  }
}
