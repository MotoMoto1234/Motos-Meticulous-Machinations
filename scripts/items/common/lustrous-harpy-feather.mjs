import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerD20Wrapper} from "../../lib/utilities/roll.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";

let pending = new WeakSet();
function available(feather) {
    return feather?.system.equipped && feather.system.quantity > 0 && feather.system.uses.spent < Number(feather.system.uses.max);
}

async function invoke({workflow}) {
    if (!available(workflow.actor.items.get(workflow.item.id))) return warn("Wear an unused feather before invoking it.");
    await workflow.actor.rollSkill({skill: "per", ability: "cha"});
    return true;
}

async function offerFeather(wrapped, rolls, config = {}, message) {
    let actor = config.subject;
    let roll = rolls[0];
    if (config.simulate || config.evaluate === false || config.skill !== "per" || !config.hookNames?.includes("skill") ||
        !roll?.validD20Roll || roll.hasAdvantage || (roll.data.abilityId ?? config.ability) !== "cha") return wrapped(rolls, config, message);
    let feather = actor.items.find(item => item.flags["chris-premades"]?.info?.identifier === "lustrousHarpyFeather" && available(item));
    if (!feather || pending.has(feather)) return wrapped(rolls, config, message);
    pending.add(feather);
    try {
        let valid = () => actor.items.get(feather.id) === feather && available(feather);
        let answer = await buttons(promptSession(actor, valid), feather.name, "Spend the feather’s magic on this Charisma (Persuasion) check?", [["Use feather","use"],["Keep feather","keep"]]);
        if (answer !== "use" || !valid()) return await wrapped(rolls, config, message);
        let modes = CONFIG.Dice.D20Roll.ADV_MODE;
        roll.options.advantageMode = roll.hasDisadvantage || roll.options.disadvantage || config.disadvantage ? modes.NORMAL : modes.ADVANTAGE;
        roll.options.advantage = true;
        roll.configureModifiers();
        let result = await wrapped(rolls, config, message);
        if (roll._evaluated && valid()) {
            let patch = {"system.uses.spent": 1, "system.properties": [...feather.system.properties].filter(key => key !== "mgc")};
            if (feather.system.quantity === 1) await feather.update(patch);
            else {
                let dull = feather.toObject();
                delete dull._id;
                dull.system.quantity = 1;
                dull.system.uses.spent = 1;
                dull.system.properties = patch["system.properties"];
                let [copy] = await actor.createEmbeddedDocuments("Item", [dull]);
                try { await feather.update({"system.quantity": feather.system.quantity - 1}); }
                catch (error) { await copy.delete(); throw error; }
            }
        }
        return result;
    } finally { pending.delete(feather); }
}
Hooks.once("ready", () => registerD20Wrapper("harpyFeather", offerFeather));

registerItemMacros({
    identifier: "mmmCommonLustrousHarpyFeather",
    name: "Lustrous Harpy Feather",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: invoke}
    ]}
});
