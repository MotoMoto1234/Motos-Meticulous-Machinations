import {buttons} from "../../lib/utilities/prompts.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {registerAntidoteReview, finishAntidote} from "../shared/antidote-cures.mjs?mmm=e2c636f045d744196ea5";

async function isHarkonsBite(effect) {
    let uuid = effect.flags?.dae?.activity;
    let index = uuid?.lastIndexOf(".Activity.");
    if (!(index > 0)) return false;
    let source = await fromUuid(uuid.slice(0, index), {strict: false});
    if (source?.flags?.["chris-premades"]?.info?.identifier !== "harkonsBite") return false;
    let activity = chrisPremades.utils.activityUtils.getActivityByIdentifier(source, "humanoid");
    if (!activity || activity.uuid !== uuid || activity.effects.length !== 1) return false;
    let linked = activity.effects[0].effect;
    return linked?.name === "Curse of Lycanthropy" && effect.name === linked.name &&
        [linked.uuid, source.uuid, activity.uuid].includes(effect.origin);
}

async function selectLycanthropy(item, actor, owned, session) {
    let anyOrigin = item.flags["motos-meticulous-machinations"].lycanthropyAntidote.anyOrigin;
    let effects = owned.filter(effect => /lycanthrop|werewolf|werebear|wereboar|wererat|weretiger|curse/i.test(effect.name) ||
        effect.flags?.["chris-premades"]?.info?.identifier === "curseOfLycanthropy" ||
        effect.flags?.["chris-premades"]?.conditions?.includes("cursed") || effect.statuses?.has("cursed"));
    if (!anyOrigin && effects.length === 1 && await isHarkonsBite(effects[0])) return {effect: effects[0]};

    let escape = foundry.utils.escapeHTML;
    let option = effect => [escape(effect.name) + " · " + effect.id.slice(-4), effect.id];
    let target = "<strong>" + escape(actor.name) + "</strong>";
    let choices = effects.map(option);
    if (owned.length > effects.length) choices.push(["Choose a differently named curse", "other"]);
    choices.push(["Spend dose · handle manually or no qualifying curse", "manual"], ["Cancel · keep dose", "cancel"]);
    let message = anyOrigin
        ? "Choose the effect that represents lycanthropy on " + target + ". Inherited lycanthropy also qualifies."
        : "The antidote can lift lycanthropy contracted from a bite or similar effect. Choose the curse to lift from " +
            target + " only if its origin qualifies. Inherited lycanthropy remains.";
    let answer = await buttons(session, item.name, message, choices);
    if (answer === "manual") return {manual: true};
    if (answer === "other") {
        effects = owned.filter(effect => !effects.includes(effect));
        let curse = anyOrigin ? "lycanthropy" : "bite-acquired lycanthropy";
        answer = await buttons(session, item.name, "Choose the effect you have verified represents " + curse + " on " +
            target + ".", [...effects.map(option), ["Cancel · keep dose", "cancel"]]);
    }
    if (!answer || answer === "cancel") return;
    return {effect: effects.find(effect => effect.id === answer)};
}

export let prepareLycanthropy = registerAntidoteReview("lycanthropyAntidote", selectLycanthropy);

registerItemMacros({
    identifier: "mmmUncommonBloodOfTheLycanthropeAntidote",
    name: "Blood of the Lycanthrope Antidote",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareLycanthropy, activities: ["mmmDrinkYourself", "mmmFeedToOther"]},
        {pass: "rollFinished", priority: 50, macro: finishAntidote, activities: ["mmmDrinkYourself", "mmmFeedToOther"]}
    ]}
});
