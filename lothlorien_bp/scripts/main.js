import { message } from "./messages.js";
import { world, system } from "@minecraft/server";
import "./blocks.js";
import "./support_motion.js";
import "./ground_cover.js";
import "./grass_overlay.js";
import "./bonemeal.js";
import "./crop.js";
import "./pick_block.js";
import "./nectar.js";
import "./chrysalis.js";
import "./fireflies.js";
import "./animal_food.js";
import "./dew.js";
import "./lembas.js";
import { startRopeClimbing } from "./elven_rope.js";
import "./athelas.js";
import "./trees.js";
import "./great_mallorn.js";
import "./rail_mender.js";
import "./memorial_seed.js";
import "./loop_marker.js";
import "./welcome.js";
import { setVillageDebug, syncVillageDebug } from "./village_debug.js";
import { inVillageArea } from "./village_area.js";
import { startVillageMusic } from "./village_music.js";
import "./warden_replace.js";
import "./boat_drop.js";
import "./boat_wobble.js";
import { leafUndersideY } from "./leaf_fall.js";
import { handleHarmonyEvent, harmonyOf, showStatus, startHarmony } from "./harmony_game.js";
import { bandOf } from "./harmony.js";
import { startDeer } from "./deer.js";
import { startWhiteDeer } from "./white_deer.js";
import { startElvenWardens } from "./elven_warden.js";
import { startHealers } from "./healer.js";
import { startArchery } from "./archery.js";
import { startWornGifts } from "./worn_gifts.js";
import { startPhial } from "./phial.js";
import { startSwans } from "./swan.js";
import { startSquirrels } from "./squirrel.js";
import { startUnicorns } from "./unicorn.js";
import { handleRenownEvent, renownOf, startRenown } from "./renown_game.js";
import { rankIndexOf, requestProfession } from "./renown_rules.js";
import { openTraderForm, startLoremaster } from "./loremaster.js";
import { startTrade } from "./trade.js";
import { DEPTH_NAMES, estimateDepth, isInside, probeCount } from "./depth.js";
import { BIOME_ID, biomeAt } from "./world_util.js";
import { PLAYER_ID } from "./ids.js";

// `/scriptevent lothlorien:debug` toggles, per player, an actionbar readout of the biome underfoot,
// the depth level (see below) and hostile mobs standing inside the biome nearby.
const DEBUG_TAG = "lothlorien_debug";
const DEBUG_INTERVAL_TICKS = 20;
const HOSTILE_SCAN_RADIUS = 64;

function hostilesInBiome(player) {
  const dimension = player.dimension;
  let inside = 0;
  let total = 0;
  for (const mob of dimension.getEntities({
    families: ["monster"],
    location: player.location,
    maxDistance: HOSTILE_SCAN_RADIUS,
  })) {
    total++;
    if (biomeAt(dimension, mob.location) === BIOME_ID) inside++;
  }
  return { inside, total };
}

// Gameplay "in Lothlorien" (Harmony, Renown): the biome, or a village area recognized as its markers load (owner 2026-10-20: a village on the biome edge counts too;
// the biome itself and its colours stay as generated, the Script API has no biome setter).
const inBiome = (dimension, location) => biomeAt(dimension, location) === BIOME_ID || (dimension.id === "minecraft:overworld" && inVillageArea(dimension, location));

function showDebug() {
  for (const player of world.getPlayers({ tags: [DEBUG_TAG] })) {
    const biome = biomeAt(player.dimension, player.location) ?? "?";
    const { inside, total } = hostilesInBiome(player);
    const marker = biome === BIOME_ID ? "§a" : "§7";
    const last = lastDepth.get(player.id);
    const depth = last ? depthLabel(last) : message("depth.outside");
    player.onScreenDisplay.setActionBar(
      message("debug.actionbar", marker, biome, depth, HOSTILE_SCAN_RADIUS, inside, total)
    );
  }
}

// Runtime depth estimate (WORLDGEN.md "Depth estimate (script) and the heart") (the rings and levels are in depth.js). Cheap:
// two API calls per probe, every few seconds, never per tick.
const DEPTH_INTERVAL_TICKS = 60;
// Rivers cut through the biome, so crossing one is not reaching the edge.
const DEPTH_TRANSPARENT = new Set(["minecraft:river"]);

// Biome at the surface (not at the player's height: biomes are 3D, and flying high would
// sample the air). undefined = unloaded chunk.
function surfaceSampler(dim, location) {
  const px = Math.floor(location.x);
  const pz = Math.floor(location.z);
  return (dx, dz) => {
    try {
      const top = dim.getTopmostBlock({ x: px + dx, z: pz + dz });
      if (!top) return undefined;
      return dim.getBiome(top.location).id;
    } catch {
      return undefined;
    }
  };
}

// Depth at any spot (the white deer's and the elven warden's natural spawns are thinned by it, see white_deer_rules.js, elven_warden_rules.js).
const depthAt = (dimension, location) => estimateDepth(surfaceSampler(dimension, location), BIOME_ID, DEPTH_TRANSPARENT);

// The yes/no "inside the forest?" (squirrel errand checks, feeding): one probe instead of the full estimate.
const insideAt = (dimension, location) => isInside(surfaceSampler(dimension, location), BIOME_ID, DEPTH_TRANSPARENT);

function playerDepth(player) {
  return depthAt(player.dimension, player.location);
}

function depthLabel(result) {
  const label = message(`depth.${DEPTH_NAMES[result.level]}`);
  return result.complete ? label : message("depth.uncertain", label);
}

const lastDepth = new Map();

function updateDepth() {
  for (const player of world.getPlayers()) {
    if (!player.hasTag(DEBUG_TAG)) { lastDepth.delete(player.id); continue; } // this cache feeds only the debug HUD; gameplay samples depth at its actual spawn event
    const result = playerDepth(player);
    const prev = lastDepth.get(player.id);
    lastDepth.set(player.id, result);
    if (prev !== undefined && prev.level !== result.level) {
      player.sendMessage(message("depth.changed", depthLabel(prev), depthLabel(result)));
    }
  }
}

// `/scriptevent lothlorien:depth` reports the estimate and times it, so the cost of the
// probing can be judged: the same estimate is repeated BENCH_RUNS times.
const BENCH_RUNS = 200;

function reportDepth(player) {
  const result = playerDepth(player);
  const probes = probeCount();
  const t0 = Date.now();
  for (let i = 0; i < BENCH_RUNS; i++) playerDepth(player);
  const ms = (Date.now() - t0) / BENCH_RUNS;
  const dist = result.distance === Infinity ? `>${result.beyond}` : result.distance;
  player.sendMessage(
    message("depth.report", depthLabel(result), dist, probes, ms.toFixed(3), BENCH_RUNS)
  );
}

function onScriptEvent(event) {
  const player = event.sourceEntity;
  if (!player || player.typeId !== PLAYER_ID) return;
  if (handleHarmonyEvent(event, player)) return;
  if (handleRenownEvent(event, player)) return; // debug: /scriptevent lothlorien:renown [points N | reset | deed <id> | chapter N | offer <request id>]
  if (event.id === "lothlorien:depth") {
    reportDepth(player);
    return;
  }
  if (event.id !== "lothlorien:debug") return;
  const on = !player.hasTag(DEBUG_TAG);
  if (on) player.addTag(DEBUG_TAG);
  else player.removeTag(DEBUG_TAG);
  setVillageDebug(on); // the diagnostic content-log lines (village planner, elf village, rail mender, warden replace) follow the switch
  player.sendMessage(message(on ? "debug.on" : "debug.off"));
}

// Falling leaves (ATMOSPHERE.md "Falling leaves"): golden leaves let go of the canopy near each player standing in the biome. A random
// column within LEAF_RADIUS is checked (cheap: one topmost-block lookup plus a short walk down).
const LEAF_INTERVAL_TICKS = 12;
const LEAF_RADIUS = 14;
const LEAVES_ID = "lothlorien:mallorn_leaves";

function fallLeaves() {
  for (const player of world.getPlayers()) {
    const dimension = player.dimension;
    if (biomeAt(dimension, player.location) !== BIOME_ID) continue;
    const x = Math.floor(player.location.x + (Math.random() * 2 - 1) * LEAF_RADIUS);
    const z = Math.floor(player.location.z + (Math.random() * 2 - 1) * LEAF_RADIUS);
    try {
      const top = dimension.getTopmostBlock({ x, z });
      if (!top || top.typeId !== LEAVES_ID) continue;
      const y = leafUndersideY(
        top.y,
        (yy) => (yy === top.y ? top.typeId : dimension.getBlock({ x, y: yy, z })?.typeId),
        (id) => id === LEAVES_ID
      );
      if (y !== undefined) dimension.spawnParticle("lothlorien:falling_leaf", { x: x + 0.5, y: y - 0.1, z: z + 0.5 });
    } catch {
      // unloaded chunk
    }
  }
}

// Scripting V2 runs before the world exists: touch `world` only from events.
// The village debug switch is module state, the tag persists in the save: re-derive the switch from the tag at world load and when a tagged player joins.
world.afterEvents.playerSpawn.subscribe((event) => { if (event.initialSpawn && event.player.hasTag(DEBUG_TAG)) syncVillageDebug(world, DEBUG_TAG); });
world.afterEvents.worldLoad.subscribe(() => {
  syncVillageDebug(world, DEBUG_TAG);
  system.afterEvents.scriptEventReceive.subscribe(onScriptEvent, { namespaces: ["lothlorien"] }); // every handled id is lothlorien:*
  system.runInterval(showDebug, DEBUG_INTERVAL_TICKS);
  system.runInterval(updateDepth, DEPTH_INTERVAL_TICKS);
  system.runInterval(fallLeaves, LEAF_INTERVAL_TICKS);
  startHarmony(inBiome, DEBUG_TAG);
  startDeer();
  startWhiteDeer(depthAt, insideAt, {
    id: BIOME_ID,
    transparent: DEPTH_TRANSPARENT,
    at: (dimension, x, z) => surfaceSampler(dimension, { x, z })(0, 0),
  });
  startElvenWardens(depthAt, (player) => bandOf(harmonyOf(player).harmony));
  startHealers({ bandOf: (player) => bandOf(harmonyOf(player).harmony) });
  startArchery();
  startWornGifts();
  startPhial();
  startSwans({ id: BIOME_ID, at: (dimension, x, z) => surfaceSampler(dimension, { x, z })(0, 0) });
  startSquirrels(depthAt, insideAt);
  startUnicorns();
  startRenown(inBiome);
  startLoremaster();
  startTrade({
    bandOf: (player) => bandOf(harmonyOf(player).harmony),
    rankOf: (player) => rankIndexOf(renownOf(player).points),
    requestProfession: (player) => requestProfession(renownOf(player)),
    openRequestForm: openTraderForm,
    showStatus,
  });
  startRopeClimbing();
  // music also while a village is still being planned and built (owner 2026-10-27): village_area.js remembers a village as its first marker loads
  startVillageMusic(inVillageArea);
});
