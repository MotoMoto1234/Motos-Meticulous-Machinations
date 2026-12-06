import {commitExpansion, prepareCannonball, registerCannonballPicker} from "../uncommon/portable-cannonballs.mjs";
import {announceFanfare, prepareFanfare} from "../common/shared/fanfare-arrow.mjs";
import {applyIcedSteel} from "../common/shared/iced-steel-arrows.mjs";
import {impact} from "../common/shared/walloping-ammunition.mjs";
import {applyAcidlight} from "../rare/shared/acidlight-ammunition.mjs";
import {arrowOfEchoedWounds} from "../legendary/arrow-of-echoed-wounds.mjs";
import {starfallBullet} from "../legendary/starfall-bullet.mjs";
import {resolveParalyzingAmmunitionAfterDamage} from "../uncommon/shared/paralyzing-arrow.mjs";
import {ammunition} from "./selected-ammunition.mjs";
import {prepareTorpedo} from "../common/shared/torpedo-arrow.mjs";
import {registerD20Wrapper} from "../../shared-roll-wrappers.mjs";

function registerItemMacroAPI() {
    let module = game.modules.get("motos-meticulous-machinations");
    module.api ??= {};
    module.api.ammunition = {
        expandCannonball: commitExpansion,
        fanfare: announceFanfare,
        icedSteel: applyIcedSteel,
        walloping: impact,
        paralyzing: resolveParalyzingAmmunitionAfterDamage,
        acidlight: applyAcidlight,
        echoedWounds: arrowOfEchoedWounds,
        starfall: starfallBullet,
        selected: ammunition
    };
}

Hooks.once("ready", registerItemMacroAPI);
Hooks.once("ready", registerCannonballPicker);
Hooks.once("ready", function registerSelectedShotConfiguration() {
    registerD20Wrapper("selectedAmmo", async function (wrapped, rolls, config, ...rest) {
        if (config?.workflow && !config.workflow.aborted && config.subject?.attack && !config.simulate && !config.midiOptions?.simulate && config.evaluate !== false &&
            config.hookNames?.includes("attack") && rolls?.[0]?.validD20Roll) {
            let roll = rolls[0];
            let ammo = config.subject.actor.items.get(roll.options.ammunition);
            let flags = ammo?.flags?.["motos-meticulous-machinations"];
            let prepare = flags?.common?.ammo === "fanfare" ? prepareFanfare :
                flags?.common?.ammo === "torpedo" ? prepareTorpedo : flags?.uncommon?.special === "cannon" ? prepareCannonball : null;
            if (prepare && await prepare(roll, config.workflow, ammo) === false) rolls.length = 0;
        }
        return wrapped(rolls, config, ...rest);
    });
});
