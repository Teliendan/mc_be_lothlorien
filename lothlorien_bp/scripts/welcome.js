// First-join welcome: points a new player to the Loremaster, the mod's in-game guide (a player otherwise
// has no hint that the elves teach). Once per player per world, a few seconds after the first spawn so the
// join messages do not bury it. A player who leaves before it is shown gets it on the next join.
import { world, system } from "@minecraft/server";
import { message } from "./messages.js";

export const WELCOMED_PROPERTY = "tel_lothlorien:welcomed";
export const WELCOME_DELAY_TICKS = 100;
export const WELCOME_KEYS = ["welcome.title", "welcome.body"];

world.afterEvents.playerSpawn.subscribe(({ player, initialSpawn }) => {
  if (!initialSpawn || player.getDynamicProperty(WELCOMED_PROPERTY)) return;
  system.runTimeout(() => {
    if (!player.isValid || player.getDynamicProperty(WELCOMED_PROPERTY)) return; // left meanwhile, or a rejoin already scheduled it
    for (const key of WELCOME_KEYS) player.sendMessage(message(key));
    player.setDynamicProperty(WELCOMED_PROPERTY, true);
  }, WELCOME_DELAY_TICKS);
});
