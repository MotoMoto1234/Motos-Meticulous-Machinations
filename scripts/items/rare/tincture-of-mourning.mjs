import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";
import {restoreCondition, suppressCondition} from "../../lib/utilities/effect.mjs?mmm=809d70322e7e450942f5";

async function ally({trigger: {entity, target, identifier}}) {
    if (target.actor === entity.parent || target.actor.appliedEffects.some(effect => effect.origin === entity.uuid && effect.flags["chris-premades"]?.info?.identifier === identifier)) return;
    return {effectData: {name: "Tincture of Mourning · Charmed Immunity", img: entity.img, origin: entity.uuid,
        changes: [{key: "system.traits.ci.value", mode: 2, value: "charmed", priority: 20}], flags: {"chris-premades": {aura: true}}},
        effectOptions: {parentEntity: entity, identifier}};
}

registerItemMacros({identifier: "mmmRareTinctureOfMourning", name: "Tincture of Mourning",
    aura: [{pass: "create", priority: 50, get distance() { return sceneFeet(canvas.scene, 10); }, disposition: "ally", identifier: "mmmMourningAlly", macro: ally}],
    effect: [
        {pass: "created", priority: 50, macro: ({trigger}) => suppressCondition(trigger.entity, "charmed")},
        {pass: "deleted", priority: 50, macro: ({trigger}) => restoreCondition(trigger.entity, "charmed")}
    ]});
