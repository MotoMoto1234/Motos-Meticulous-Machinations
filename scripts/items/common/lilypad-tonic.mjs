import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {findConfiguredMonster} from "../../lib/utilities/compendium.mjs?mmm=24370fded662eafe645f";
import {transformPotionToken, revertPotionForm} from "../../lib/utilities/polymorph.mjs?mmm=24370fded662eafe645f";
import {pick, warn} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";

let form = actor => actor?.effects.find(effect => effect.active && effect.flags[moduleId]?.lilypadForm);
function selectedToken(workflow) {
    return workflow.activity.target.affects.type === "self" ? workflow.token?.document : workflow.targets.first()?.document;
}
async function chooseFrog(workflow, use) {
    let actor = use.actor;
    let token = selectedToken(workflow);
    if (!token || token.actor !== actor || actor.isPolymorphed) return warn("Choose a placed creature in its original form.");
    if (!game.user.isGM && (!actor.isOwner || !game.settings.get("dnd5e", "allowPolymorphing") || (!actor.isToken && !game.user.can("ACTOR_CREATE"))))
        return warn("A GM or an owner with transformation permissions can use this dose.");
    let frog = await findConfiguredMonster(workflow.item, "Frog", "Compendium.dnd5e.actors24.Actor.mmFrog0000000000");
    if (!frog) return true;
    let keepTemp = false;
    if (actor.system.attributes.hp.temp) {
        let choice = await pick(workflow, "Which temporary hit points do you keep?", [["Frog form", "form"], ["Current temporary HP", "current"]]);
        if (!choice) return true;
        keepTemp = choice === "current";
    }
    use.form = {actorUuid: actor.uuid, tokenUuid: token.uuid, formUuid: frog.uuid, keepTemp};
}
function prepare(context) {
    return stageItemUse(context, chooseFrog);
}
async function transform({workflow}) {
    let use = takeItemUse(workflow);
    let token = selectedToken(workflow);
    if (use && token?.uuid === use.form.tokenUuid) await transformPotionToken(token, use.form, "lilypadForm", "mmmLilypadForm", "Lilypad Tonic · Frog");
}
function revert(actor, state) {
    if (state) return revertPotionForm(actor, state, "lilypadReplacedTemp");
}
Hooks.on("preUpdateActor", (actor, patch) => {
    if (patch.system?.attributes?.hp?.temp > actor.system.attributes.hp.temp && form(actor))
        foundry.utils.setProperty(patch, "flags." + moduleId + ".lilypadReplacedTemp", true);
});
Hooks.on("updateActor", (actor, patch) => {
    let hp = patch.system?.attributes?.hp;
    if (hp?.temp === 0 || hp?.value === 0) return revert(actor, form(actor)?.flags[moduleId].lilypadForm);
});
async function endForm({trigger}) {
    return revert(trigger.entity.parent, trigger.entity.flags[moduleId]?.lilypadForm);
}
function blockSpell({workflow}) {
    if (workflow.item.type === "spell" || workflow.activity.type === "cast") return warn("The frog form cannot cast spells.");
}

registerItemMacros({
    identifier: "mmmCommonLilypadTonic",
    name: "Lilypad Tonic",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepare},
        {pass: "rollFinished", priority: 50, macro: transform}
    ]}
});

registerItemMacros({identifier: "mmmLilypadForm", name: "Lilypad Tonic · Frog",
    effect: [{pass: "deleted", priority: 50, macro: endForm}],
    midi: {actor: [{pass: "preItemRoll", priority: 50, macro: blockSpell}]}});
