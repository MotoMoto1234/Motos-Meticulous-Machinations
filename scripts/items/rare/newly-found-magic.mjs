import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";

let choices = new WeakMap();

async function prepare({workflow}) {
    if (requireRecipient({workflow})) return true;
    let id = chrisPremades.utils.genericUtils.getCPRSetting("spellCompendium");
    let pack = game.packs.get(id);
    let index = pack?.visible && pack.documentName === "Item" ? await pack.getIndex({fields: ["system.level"]}) : [];
    let spells = index.filter(entry => entry.type === "spell" && entry.system?.level === 3);
    if (spells.length) {
        let roll = await new Roll("1d" + spells.length).evaluate();
        let spell = await pack.getDocument(spells[roll.total - 1]._id);
        if (spell?.type === "spell" && spell.system.level === 3) {
            choices.set(workflow, {spell, actor: workflow.targets.first().actor});
            return;
        }
    }
    ui.notifications.warn("No accessible third-level spell in CPR’s configured Spell Compendium: " + id);
    return true;
}

async function learn({workflow}) {
    let actor = takeRecipient(workflow);
    let plan = choices.get(workflow);
    choices.delete(workflow);
    if (!actor || plan?.actor !== actor) return;
    let spell = plan.spell;
    let activity = {
        _id: "CastInspiredSp01", type: "cast", name: spell.name,
        spell: {uuid: spell.uuid, level: 3, spellbook: true},
        activation: {override: false}, range: {override: false}, duration: {override: false}, target: {override: false},
        uses: {max: "1", spent: 0, recovery: [{period: "lr", type: "recoverAll"}]},
        consumption: {spellSlot: false, targets: [{type: "activityUses", target: "", value: "1"}]}
    };
    await chrisPremades.utils.itemUtils.createItems(actor, [{
        type: "feat", name: workflow.item.name + " · " + spell.name, img: spell.img,
        system: {activities: {[activity._id]: activity}}
    }]);
}

registerItemMacros({
    identifier: "mmmRareNewlyFoundMagic", name: "Newly Found Magic",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: prepare}, {pass: "rollFinished", priority: 50, macro: learn}]}
});
