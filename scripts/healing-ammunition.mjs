import {registerHealingAmmunition} from "./items/uncommon/shared/healing-arrow.mjs";
export {isHealingShot, prepareHealingAmmoAttack} from "./items/uncommon/shared/healing-arrow.mjs";

Hooks.once("ready", registerHealingAmmunition);
