// Elven Warden rules (design: docs/mobs/elven_warden.md). Pure (no @minecraft/server) so tests/run.mjs can check them
// offline; elven_warden.js wires them to the game.
//
// The warden is a bow-armed defender (entities/elven_warden.json). Two kinds exist: natural spawns (spawn rule, thinned
// below) and village wardens (placed by the village structure pieces, persistent through the group
// `tel_lothlorien:village_warden`, tools/build_village.mjs). Neither kind drops anything or gives XP.

import { PLAYER_ID, WARDEN_ID } from "./ids.js";
export { PLAYER_ID, WARDEN_ID };
export const WARDEN_FAMILY = "tel_lothlorien_warden";
export const VILLAGE_GROUP = "tel_lothlorien:village_warden";
export const BOW_ID = "minecraft:bow";
export const ANGRY_EVENT = "tel_lothlorien:become_angry"; // entities/elven_warden.json minecraft:on_target_acquired

// ---- Natural spawns by depth: THE place to tune how often wardens are met. ----
// spawn_rules/elven_warden.json has two conditions (ground in the biome, weight SPAWN_WEIGHT_GROUND; mallorn-plank decks,
// weight SPAWN_WEIGHT_DECK; a test keeps the numbers equal). Natural spawns fire the herd event tel_lothlorien:spawn_natural,
// which sets the property tel_lothlorien:natural; elven_warden.js then keeps each warden with the chance below and removes
// the rest. /summon and spawn eggs never set the flag, so they always stay.
export const SPAWN_WEIGHT_GROUND = 8;
export const SPAWN_WEIGHT_DECK = 8;
export const SPAWN_KEEP_EDGE = 1; // depth level 1 (border within the first ring, <= 16 blocks)
export const SPAWN_KEEP_DECK = 1; // standing on a mallorn plank deck, at any depth inside the biome
export const SPAWN_KEEP_INNER = 0.3; // depth level 2 and 3 (inner forest, heart) off the decks
export const DECK_BLOCKS = new Set(["tel_lothlorien:mallorn_planks", "tel_lothlorien:mallorn_heartwood_planks"]);

// level: 0 outside, 1 edge, 2 inner, 3 heart (scripts/depth.js); onDeck: the block under the feet is a deck block.
export function spawnKeepChance(level, onDeck) {
  if (!(level >= 1)) return 0; // outside the biome (the spawn rule never asks for it)
  if (onDeck) return SPAWN_KEEP_DECK;
  return level <= 1 ? SPAWN_KEEP_EDGE : SPAWN_KEEP_INNER;
}
// `roll` is uniform in [0, 1) (Math.random() in the game).
export const keepNaturalSpawn = (level, onDeck, roll) => roll < spawnKeepChance(level, onDeck);

// ---- Friendly fire ----
// A warden's arrow hits whoever stands in the line (as skeleton arrows hit zombies). elven_warden.js cancels the damage
// (world.beforeEvents.entityHurt) when this returns true. Wardens never hurt other wardens, Lothlorien's own creatures,
// vanilla animals, or a player who has not hurt a warden within PROVOKE_MS. A Hated player (harmony band, tag
// tel_lothlorien_hated) is never shielded: the wardens shoot such a player on sight. So is a player who hurt a civilian elf within the
// last FOE_MS (tag tel_lothlorien_elf_foe, set by elven_warden.js): the wardens defend the elves.
// Villagers and golems in the line are accepted.
export const PROVOKE_MS = 60000;
export const SHIELDED_FAMILIES = ["animal", WARDEN_FAMILY];
// The warden has only a ranged attack (shooter component, no melee), so its damage reaches the before-hurt handler as a projectile.
// Passed as allowedDamageCauses so the engine skips every other hurt in the world. A future melee attack needs "entityAttack" here.
export const WARDEN_DAMAGE_CAUSES = ["projectile"];

// A hit on a warden after more than PROVOKE_MS without one starts a new fight (one harmony cost per fight).
export const isNewFight = (sinceProvokedMs) => sinceProvokedMs === undefined || sinceProvokedMs > PROVOKE_MS;

// victim: { typeId, families: string[] }; sinceProvokedMs: ms since this player last hurt a warden (undefined = never);
// hated: the victim is a player with the tel_lothlorien_hated tag; foe: a player with the tel_lothlorien_elf_foe tag
export function isFriendlyFire({ victim, sinceProvokedMs, hated = false, foe = false }) { // the caller has already checked that a warden shot
  if (victim.typeId === PLAYER_ID) return !(hated || foe || (sinceProvokedMs !== undefined && sinceProvokedMs <= PROVOKE_MS));
  if (victim.typeId.startsWith("tel_lothlorien:")) return true;
  return victim.families.some((f) => SHIELDED_FAMILIES.includes(f));
}

// ---- Thanks ----
// A player who kills a monster the wardens hunt is thanked by the nearest warden within THANKS_RADIUS of the player (voice
// pools thanks / thanks_warm). Entity.target is beta-only, and attributing warden arrow hits was not confirmed in game, so the
// warden's quarry is anything its target filter accepts (entities/elven_warden.json; a test keeps the lists equal).
export const THANKS_RADIUS = 24; // the warden's within_radius
export const NOT_HUNTED_FAMILIES = ["enderman", "warden", "wither", "zombie_pigman", "piglin", "creaking", "aquatic", "shulker"];
export const isWardenQuarry = (families) => families.includes("monster") && !families.some((f) => NOT_HUNTED_FAMILIES.includes(f));
