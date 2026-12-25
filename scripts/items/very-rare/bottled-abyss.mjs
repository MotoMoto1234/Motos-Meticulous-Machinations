import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {failed} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {active, remove, restoration, state, update} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {moduleId} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";

let day = 86400;
let rolling = new WeakSet();
let cures = new Set(["greater-restoration", "heal", "wish"]);

function afflicted(actor) {
    return actor.effects.some(effect => effect.active && Number.isFinite(state(effect).abyssSaveAt));
}

async function smoke(item, token) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !itemUtils.getConfig(item, "playAnimation")) return;
        let file = itemUtils.getConfig(item, "abyssSmoke");
        if (!file || (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.7).play();
    } catch (error) {
        console.warn("MMM Bottled Abyss", error);
    }
}

async function poison({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    let token = failed(workflow).find(target => target.actor === actor);
    if (!token) return;
    if (!afflicted(actor)) {
        let data = workflow.item.effects.contents[0].toObject();
        delete data._id;
        data.origin = workflow.item.uuid;
        data.flags[moduleId] = {abyssSaveAt: game.time.worldTime + day};
        let applied = await chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
        if (!applied) return;
    }
    void smoke(workflow.item, token);
}

async function repeatSave({trigger: {entity: effect, target: actor}}) {
    if (rolling.has(effect) || !active(effect, actor)) return;
    let due = state(effect).abyssSaveAt;
    if (!Number.isFinite(due) || due > game.time.worldTime) return;
    rolling.add(effect);
    try {
        while (due <= game.time.worldTime && active(effect, actor)) {
            let [roll] = await actor.rollSavingThrow({ability: "con", target: 18}, {configure: false},
                {data: {flavor: "Bottled Abyss · Daily Constitution save (DC 18)"}}) ?? [];
            if (!Number.isFinite(roll?.total) || !active(effect, actor) || state(effect).abyssSaveAt !== due) return;
            if (roll.total >= 18) {
                await remove(effect);
                return;
            }
            due += day;
            await update(effect, {["flags." + moduleId + ".abyssSaveAt"]: due});
        }
    } finally {
        rolling.delete(effect);
    }
}

async function offerCure({workflow, trigger: {entity: effect, token}}) {
    let spell = workflow.item.system.identifier;
    if (!cures.has(spell) || !restoration(workflow, effect, token, spell)) return;
    let valid = () => !workflow.aborted && workflow.targets.has(token) && active(effect, token.actor);
    let escape = foundry.utils.escapeHTML;
    let choice = await buttons(promptSession(workflow.actor, valid), "Cure Bottled Abyss",
        `<p>Use <strong>${escape(workflow.item.name)}</strong> to free <strong>${escape(token.name)}</strong> from the poison?</p>
        <p>The darkness lifts and the nightmares end. Long rests can restore the creature again.</p>`,
        [["Cure the poison", "cure"], ["Leave it in place", "decline"]],
        {reaction: {feature: "bottledAbyss", stage: "cure", img: effect.img}});
    if (choice === "cure" && valid()) await remove(effect);
}

function nightmares(actor) {
    if (!afflicted(actor)) return;
    ui.notifications.warn("Bottled Abyss · Nightmares drag you back into the dark. You gain no benefit from a long rest.");
    return false;
}

Hooks.on("dnd5e.preLongRest", nightmares);
Hooks.on("dnd5e.preRestCompleted", (actor, result, config) => {
    if (config.type === "long" || result.longRest) return nightmares(actor);
});

registerItemMacros({
    identifier: "mmmVeryRareBottledAbyss",
    name: "Bottled Abyss",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareIntake},
            {pass: "rollFinished", priority: 50, macro: poison}
        ],
        actor: [{pass: "targetRollFinished", priority: 50, macro: offerCure}]
    },
    time: [{pass: "timeUpdated", priority: 50, macro: repeatSave}]
});
