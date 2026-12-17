import { world } from "@minecraft/server";
import { consumeHeld } from "./deferred_use.js";
import { FOOD_HEALTH, FLOWER_ITEMS, GRAIN_ITEMS } from "./animal_food_rules.js";
import { SQUIRREL_ID, UNICORN_ID, WHITE_DEER_ID } from "./ids.js";

// Gifts and bonding own their food consumption. They call this only after acceptance.
export function healAnimal(animal) {
  const health = animal.getComponent("minecraft:health");
  if (health) health.setCurrentValue(Math.min(health.effectiveMax, health.currentValue + FOOD_HEALTH));
}

// What the engine shows when it feeds an animal itself (deer, swan): the default `eat` sound and crumbs of the food at the
// mouth. Script-fed animals get neither, so this adds both. Mouth = blocks above the feet and ahead, from the models; the sound is the
// animal's own `eat` event in rp/sounds.json (the engine default `random.eat` where it has none).
const EAT = { sound: "random.eat", volume: [0.5, 1.1], pitch: [0.8, 1.2] };
const MOUTH = {
  [WHITE_DEER_ID]: { up: 1.6, ahead: 0.95, crumbs: "tel_lothlorien:acorn_crumbs", ...EAT, sound: "mob.horse.eat", pitch: [0.9, 1.1] }, // like the deer
  [SQUIRREL_ID]: { up: 0.28, ahead: 0.45, crumbs: "tel_lothlorien:acorn_crumbs", ...EAT },
  [UNICORN_ID]: { up: 1.6, ahead: 1.2, crumbs: "tel_lothlorien:elanor_crumbs", sound: "mob.horse.eat", volume: [0.5, 1.5], pitch: [1.0, 1.2] },
};
const between = ([low, high]) => low + Math.random() * (high - low);
function munch(animal) {
  try {
    const { up, ahead, crumbs, sound, volume, pitch } = MOUTH[animal.typeId], { x, y, z } = animal.location;
    const look = animal.getViewDirection(), flat = Math.hypot(look.x, look.z) || 1;
    const at = { x: x + look.x / flat * ahead, y: y + up, z: z + look.z / flat * ahead };
    animal.dimension.playSound(sound, at, { volume: between(volume), pitch: between(pitch) });
    animal.dimension.spawnParticle(crumbs, at);
  } catch { /* cosmetic: the food is already eaten */ }
}

// A script-fed animal has eaten from the hand: the white deer's or the squirrel's acorn, the wild unicorn's Elanor offer.
export function ateFromHand(animal) {
  healAnimal(animal);
  munch(animal);
}

export function isInjured(animal) {
  const health = animal.getComponent("minecraft:health");
  return !!health && health.currentValue < health.effectiveMax;
}

// Recheck the live hand, including deferred interactions. Never consume a substituted item.
export function eatHeldFood(player, animal, foodId) {
  if (!consumeHeld(player, foodId)) return false;
  ateFromHand(animal);
  return true;
}

// Native healable / breedable / ageable components own these interactions.
// Only add persistence; breeders (swans) deliberately have no healable component.
const FOODS = new Map([
  ["tel_lothlorien:songbird", new Set(GRAIN_ITEMS)],
  ["tel_lothlorien:butterfly", new Set(FLOWER_ITEMS)],
  ["tel_lothlorien:swan", new Set(GRAIN_ITEMS)],
]);
world.afterEvents.playerInteractWithEntity.subscribe(({ target, beforeItemStack, itemStack }) => {
  try {
    if (FOODS.get(target.typeId)?.has((beforeItemStack ?? itemStack)?.typeId)) target.triggerEvent("tel_lothlorien:fed");
  } catch { /* animal unloaded */ }
});
