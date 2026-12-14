import {commitExpansion, prepareCannonball} from "../uncommon/portable-cannonballs.mjs?mmm=2fbf96c57a942fd1079a";
import {announceFanfare, prepareFanfare} from "../common/shared/fanfare-arrow.mjs?mmm=2fbf96c57a942fd1079a";
import {applyIcedSteel} from "../common/shared/iced-steel-arrows.mjs?mmm=2fbf96c57a942fd1079a";
import {impact} from "../common/shared/walloping-ammunition.mjs?mmm=2fbf96c57a942fd1079a";
import {applyAcidlight} from "../rare/shared/acidlight-ammunition.mjs?mmm=2fbf96c57a942fd1079a";
import {chooseDragonShot} from "../rare/shared/dragonbreath-ammunition.mjs?mmm=2fbf96c57a942fd1079a";
import {checkPhoenixRange,preparePhoenix} from "../rare/shared/phoenix-ammunition.mjs?mmm=2fbf96c57a942fd1079a";
import {markRunicHit} from "../rare/shared/runic-ammunition.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareWildfire} from "../rare/shared/wildfire-ammunition.mjs?mmm=2fbf96c57a942fd1079a";
import {trapInIce} from "../rare/arrow-of-ice-trapping.mjs?mmm=2fbf96c57a942fd1079a";
import {arc} from "../legendary/chainbreaker-bolt.mjs?mmm=2fbf96c57a942fd1079a";
import {cataclysmImpact} from "../very-rare/cataclysm-ammunition.mjs?mmm=2fbf96c57a942fd1079a";
import {arrowOfEchoedWounds} from "../legendary/arrow-of-echoed-wounds.mjs?mmm=2fbf96c57a942fd1079a";
import {starfallBullet} from "../legendary/starfall-bullet.mjs?mmm=2fbf96c57a942fd1079a";
import {isHealingShot, prepareHealingAmmoAttack, registerHealingAmmunition} from "../uncommon/shared/healing-arrow.mjs?mmm=2fbf96c57a942fd1079a";
import {resolveParalyzingAmmunitionAfterDamage} from "../uncommon/shared/paralyzing-arrow.mjs?mmm=2fbf96c57a942fd1079a";
import {ammunition} from "./selected-ammunition.mjs?mmm=2fbf96c57a942fd1079a";
import {prepareTorpedo} from "../common/shared/torpedo-arrow.mjs?mmm=2fbf96c57a942fd1079a";
import {registerD20Wrapper} from "../../lib/utilities/roll.mjs?mmm=2fbf96c57a942fd1079a";

function registerItemMacroAPI() {
    let module = game.modules.get("motos-meticulous-machinations");
    module.api ??= {};
    module.api.ammunition = {echoedWounds: arrowOfEchoedWounds};
    CONFIG.MachinationsAmmunition = {
        expandCannonball: commitExpansion,
        fanfare: announceFanfare,
        icedSteel: applyIcedSteel,
        walloping: impact,
        paralyzing: resolveParalyzingAmmunitionAfterDamage,
        acidlight: applyAcidlight,
        phoenix: checkPhoenixRange,
        runic: markRunicHit,
        iceTrapping: trapInIce,
        chainbreaker: arc,
        cataclysm: cataclysmImpact,
        starfall: starfallBullet,
        selected: ammunition
    };
}

function shotPreparation(flags) {
    if (flags?.wildfire) return prepareWildfire;
    if (flags?.phoenix) return preparePhoenix;
    if (flags?.dragonbreath) return chooseDragonShot;
    if (flags?.common?.ammo === "fanfare") return prepareFanfare;
    if (flags?.common?.ammo === "torpedo") return prepareTorpedo;
    if (flags?.uncommon?.special === "cannon") return prepareCannonball;
}

Hooks.once("ready", registerItemMacroAPI);
Hooks.once("ready", function registerSelectedShotConfiguration() {
    if (!registerHealingAmmunition()) return;
    let moduleId = "motos-meticulous-machinations";
    libWrapper.register(moduleId, "MidiQOL.Workflow.prototype.postAttackRollState", function (wrapped) {
        let fanfare = this.ammunition?.flags?.[moduleId]?.common?.ammo === "fanfare";
        return !this.aborted && (fanfare || isHealingShot(this)) ? this.WorkflowState_RollFinished : wrapped();
    }, "MIXED");
    registerD20Wrapper("selectedAmmo", async function (wrapped, rolls, config, ...rest) {
        let roll = rolls?.[0];
        if (roll?.validD20Roll && config?.subject?.attack && config.hookNames?.includes("attack") &&
            config.workflow && !config.workflow.aborted && config.evaluate !== false && !config.simulate && !config.midiOptions?.simulate) {
            let ammo = config.subject.actor.items.get(roll.options.ammunition);
            let prepare = shotPreparation(ammo?.flags?.[moduleId]);
            if (prepare && await prepare(roll, config.workflow, ammo) === false) rolls.length = 0;
            if (rolls.length && !await prepareHealingAmmoAttack(rolls, config.workflow)) rolls.length = 0;
        }
        return wrapped(rolls, config, ...rest);
    });
});
