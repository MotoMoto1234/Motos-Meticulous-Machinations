import {buttons} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {isSpecialCondition} from "../../game-mechanics/special-conditions.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerAntidoteReview, finishAntidote} from "../shared/antidote-cures.mjs?mmm=4f20b322f76d35425579";

function normalize(name) {
    return String(name ?? "").trim().toLowerCase();
}

async function isMummyRot(effect, abilityName) {
    let name = normalize(effect.name);
    if (isSpecialCondition(effect, "mummyRot") || (abilityName && name === abilityName)) return true;
    let cursed = name === "cursed" || effect.statuses?.has("cursed") || effect.flags?.["chris-premades"]?.conditions?.includes("cursed");
    if (!abilityName || !cursed) return false;
    let reference = effect.flags?.dae?.activity || effect.origin;
    if (!reference) return false;
    let [itemUuid, activityId] = reference.split(".ActiveEffect.")[0].split(".Activity.");
    let source = await fromUuid(itemUuid, {strict: false});
    if (source?.documentName !== "Item") return false;
    let activity = activityId && source.system.activities?.get(activityId);
    return normalize(source.name) === abilityName || normalize(activity?.name) === abilityName;
}

async function selectMummyRot(item, actor, owned, session) {
    let {itemUtils} = chrisPremades.utils;
    if (itemUtils.getConfig(item, "gmChooseEffect")) {
        let escape = foundry.utils.escapeHTML;
        let choices = owned.map(effect => [escape(effect.name) + " · " + effect.id.slice(-4), effect.id]);
        choices.push(["Cancel · keep dose", "cancel"]);
        let answer = await buttons(session, item.name, "White dust swirls in the vial. Choose the effect that represents mummy rot on <strong>" +
            escape(actor.name) + "</strong>. Drinking the dose will lift that effect.", choices);
        return {effect: owned.find(effect => effect.id === answer)};
    }
    let abilityName = normalize(itemUtils.getConfig(item, "mummyAbilityName"));
    let matches = [];
    for (let effect of owned) {
        if (await isMummyRot(effect, abilityName)) matches.push(effect);
    }
    if (matches.length === 1) return {effect: matches[0]};
    let reason = matches.length ? "More than one effect matches mummy rot." : "No matching mummy rot effect was found.";
    return {warning: reason + " The dose is still available. Enable the GM effect picker in this antidote’s Medkit configuration to choose an effect."};
}

let prepareMummyRot = registerAntidoteReview("mummyRotAntidote", selectMummyRot);

registerItemMacros({
    identifier: "mmmUncommonMummyRotAntidote",
    name: "Mummy Rot Antidote",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareMummyRot, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
        {pass: "rollFinished", priority: 50, macro: finishAntidote, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
    ]}
});
