import { world } from "@minecraft/server";
import { consumeHeld } from "./deferred_use.js";
import { FOOD_HEALTH, FLOWER_ITEMS, GRAIN_ITEMS } from "./animal_food_rules.js";
import { SQUIRREL_ID, WHITE_DEER_ID } from "./ids.js";

// Gifts and bonding own their food consumption. They call this only after acceptance.
export function healAnimal(animal) {
  const health = animal.getComponent("minecraft:health");
  if (health) health.setCurrentValue(Math.min(health.effectiveMax, health.currentValue + FOOD_HEALTH));
}

// What the engine shows when it feeds an animal itself (deer, swan): the default `eat` sound and crumbs of the food at the
// mouth. Script-fed animals get neither, so this adds both. Mouth = blocks above the feet and ahead, from the models.
const MOUTH = { [WHITE_DEER_ID]: { up: 1.6, ahead: 0.95 }, [SQUIRREL_ID]: { up: 0.28, ahead: 0.45 } };
function munch(animal) {
  try {
    const { up, ahead } = MOUTH[animal.typeId], { x, y, z } = animal.location;
    const look = animal.getViewDirection(), flat = Math.hypot(look.x, look.z) || 1;
    const at = { x: x + look.x / flat * ahead, y: y + up, z: z + look.z / flat * ahead };
    animal.dimension.playSound("random.eat", at, { volume: 0.5 + Math.random() * 0.6, pitch: 0.8 + Math.random() * 0.4 });
    animal.dimension.spawnParticle("lothlorien:acorn_crumbs", at);
  } catch { /* cosmetic: the food is already eaten */ }
}

// The white deer or the squirrel has eaten an acorn from the hand (the only food scripts feed to them).
export function ateAcorn(animal) {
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
  ateAcorn(animal);
  return true;
}

// Native healable / breedable / ageable components own these interactions.
// Only add persistence; breeders (swans) deliberately have no healable component.
const FOODS = new Map([
  ["lothlorien:songbird", new Set(GRAIN_ITEMS)],
  ["lothlorien:butterfly", new Set(FLOWER_ITEMS)],
  ["lothlorien:swan", new Set(GRAIN_ITEMS)],
]);
world.afterEvents.playerInteractWithEntity.subscribe(({ target, beforeItemStack, itemStack }) => {
  try {
    if (FOODS.get(target.typeId)?.has((beforeItemStack ?? itemStack)?.typeId)) target.triggerEvent("lothlorien:fed");
  } catch { /* animal unloaded */ }
});
