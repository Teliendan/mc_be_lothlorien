// Writes the natural tree grid (release design, docs/WORLDGEN.md): one structure set on the 6/2 grid that picks village / platform
// Mallorn / plain Mallorn / root shrine 10/19/33/18, plus one structure definition and pool per tree category, split from the
// mixed element list of giantMallornPool() (build_structures.mjs). No structure/art edits.
//   node tools/build_tree_grid.mjs
import { writeFileSync, mkdirSync, realpathSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { giantMallornPool } from "./build_structures.mjs";

const mod = join(dirname(fileURLToPath(import.meta.url)), "..");
const bp = join(mod, "lothlorien_bp");
export const TREE_GRID_KINDS = Object.freeze([
  { id: "village", structure: "tel_lothlorien:elven_village", weight: 10 },
  { id: "platform", structure: "tel_lothlorien:tree_grid_platform", weight: 19 },
  { id: "plain", structure: "tel_lothlorien:tree_grid_plain", weight: 33 },
  { id: "shrine", structure: "tel_lothlorien:tree_grid_shrine", weight: 18 },
]);
export const TREE_GRID_PLACEMENT = Object.freeze({
  type: "minecraft:random_spread", salt: 518204731, separation: 2, spacing: 6, spread_type: "linear",
});
export const TREE_GRID_SET = "worldgen/structure_sets/giant_mallorn.json";
// Jigsaw definition every tree category copies (start_height -ROOT_DEPTH, see build_structures.mjs).
export const GIANT_JIGSAW = Object.freeze({
  format_version: "1.21.100",
  "minecraft:jigsaw": {
    description: { identifier: "tel_lothlorien:giant_mallorn" },
    biome_filters: [{ test: "has_biome_tag", value: "tel_lothlorien" }],
    step: "surface_structures", terrain_adaptation: "none",
    start_pool: "tel_lothlorien:giant_mallorn", start_jigsaw_name: "tel_lothlorien:giant_trunk", max_depth: 1,
    start_height: { type: "constant", value: { absolute: -5 } },
    heightmap_projection: "ocean_floor",
    max_distance_from_center: { horizontal: 116, vertical: 116 },
  },
});

export function treeGridDefinitions() {
  const legacy = giantMallornPool()["minecraft:template_pool"];
  const giant = GIANT_JIGSAW;
  const categories = { platform: [], plain: [], shrine: [] };
  for (const entry of legacy.elements) {
    const location = entry.element.location;
    const kind = location.startsWith("tel_lothlorien/mallorn_roundplain_") ? "plain"
      : location.startsWith("tel_lothlorien/mallorn_round_") ? "platform"
      : location === "tel_lothlorien/root_shrine_01" ? "shrine" : null;
    if (!kind) throw new Error(`unclassified legacy tree asset: ${location}`);
    categories[kind].push(structuredClone(entry));
  }
  const definitions = {
    [TREE_GRID_SET]: { format_version: "1.21.100", "minecraft:structure_set": {
      description: { identifier: "tel_lothlorien:giant_mallorn" }, placement: { ...TREE_GRID_PLACEMENT },
      structures: TREE_GRID_KINDS.map(({ structure, weight }) => ({ structure, weight })),
    } },
  };
  for (const kind of TREE_GRID_KINDS.filter(k => k.id !== "village")) {
    if (!categories[kind.id].length) throw new Error(`empty tree category ${kind.id}`);
    const name = kind.structure.split(":")[1];
    definitions[`worldgen/template_pools/${name}.json`] = { format_version: "1.21.100", "minecraft:template_pool": {
      description: { identifier: kind.structure }, elements: categories[kind.id],
    } };
    const definition = structuredClone(giant);
    definition["minecraft:jigsaw"].description.identifier = kind.structure;
    definition["minecraft:jigsaw"].start_pool = kind.structure;
    definitions[`worldgen/structures/${name}.json`] = definition;
  }
  // Village keeps its own existing start pool/anchor, depth 2 and surface offset;
  // all tree categories retain the original giant height/anchor/depth instead.
  return definitions;
}

export function writeTreeGrid() {
  for (const [path, definition] of Object.entries(treeGridDefinitions())) {
    const file = join(bp, path);
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, JSON.stringify(definition, null, 2) + "\n");
  }
  console.log("Tree grid written: village/platform/plain/shrine 10/19/33/18; gardens and memorials are features on their own lattice.");
}

if (process.argv[1] && realpathSync(process.argv[1]) === realpathSync(fileURLToPath(import.meta.url))) {
  if (process.argv.length > 2) throw new Error("usage: node tools/build_tree_grid.mjs");
  writeTreeGrid();
}
