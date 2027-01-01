// What the village repairs and the harbour take for air, water, plants, terrain and trunk. Pure constants, no imports.
export const ROPE_ID = "tel_lothlorien:elven_rope_hanging";
export const LEAF_ID = "tel_lothlorien:mallorn_leaves";
export const LOGS = new Set(["tel_lothlorien:mallorn_log", "tel_lothlorien:mallorn_wood"]);
export const OFFSETS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export const AIRS = new Set(["minecraft:air", "minecraft:cave_air", "minecraft:void_air"]);
export const WET = (n) => n === "minecraft:water" || n === "minecraft:flowing_water" || n === "minecraft:lava" || n === "minecraft:flowing_lava" || /seagrass|kelp|bubble_column/.test(n ?? "");
export const SOFT = /short_grass|tall_grass|fern|flower|tulip|poppy|dandelion|daisy|orchid|allium|bluet|cornflower|lily|bush|sapling|snow_layer|leaf_litter|petals|vine|mushroom|dead_bush|sweet_berry|azalea/;
export const VILLAGE = /^tel_lothlorien:(mallorn_((heartwood_)?(planks|slab|fence|stairs|trapdoor)|log|wood|stripped_log|stripped_wood|leaves|golden_leaves)|elven_)/;
// What the rope fit writes in place of a buried rope piece.
export const TERRAIN = /^minecraft:(grass_block|dirt|coarse_dirt|podzol|rooted_dirt|mycelium|stone|sand|red_sand|gravel|moss_block|mud|clay|sandstone|red_sandstone|snow|dirt_path|deepslate|andesite|diorite|granite|terracotta|.*_terracotta)$/;
// A lowest rope piece that became ground (rope fit) or the harbour landing's planks (village_harbor.js): support_motion.js ropeRemainder lets the rope above hang on.
export const ropeRests = (id) => TERRAIN.test(id ?? "") || /^tel_lothlorien:mallorn_(heartwood_)?planks$/.test(id ?? "");
export const isAir = (n) => AIRS.has(n) || /^minecraft:light_block_\d+$/.test(n ?? ""); // a hidden light block (village generator: lights, headroom shield) is air
// ground(n): a block the rope may not occupy because it is the terrain (an undefined read is not ground: the caller errors out first)
export const isGround = (n) => n !== undefined && n !== null && !isAir(n) && !WET(n) && !SOFT.test(n) && !/leaves/.test(n) && !VILLAGE.test(n);
// our own flowers, covers and carpets: a plant on the ground, neither terrain nor part of a build
export const isOwnPlant = (n) => /^tel_lothlorien:/.test(n ?? "") && !VILLAGE.test(n);

export const LAVA = (n) => /lava$/.test(n ?? "");
export const isLog = (n) => LOGS.has(n);
