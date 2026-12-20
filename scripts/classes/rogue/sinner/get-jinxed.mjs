import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {animate, preserveSettings, sinnerPanel} from "./hex-slinger.mjs?mmm=c2c558221e75cd487e16";

let binding = new WeakSet();
let sinnerEscape = value => String(value).replace(/[&<>]/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]);
let pickerStyle = `<style>
.application:has(.sinner-weapon-picker){width:min(540px,calc(100vw - 40px)) !important;min-width:0 !important;max-width:calc(100vw - 40px) !important;max-height:90vh !important}
.application:has(.sinner-weapon-picker) .window-content,.application:has(.sinner-weapon-picker) .dialog-content{min-width:0;overflow-y:auto}
.application:has(.sinner-weapon-picker) .form-group,.application:has(.sinner-weapon-picker) .flex-col{min-width:0;width:100%}
.application:has(.sinner-weapon-picker) .form-button{display:flex;align-items:center;gap:12px;width:100%;min-width:0;height:auto !important;min-height:48px;white-space:normal;padding:8px 12px;box-sizing:border-box}
.application:has(.sinner-weapon-picker) .button-image{width:36px;height:36px;flex:0 0 36px;object-fit:contain}
.application:has(.sinner-weapon-picker) .button-text{flex:1;min-width:0;white-space:normal;overflow-wrap:anywhere;text-align:left;margin:0}
</style><span class="sinner-weapon-picker" hidden></span>`;

function eligible(item) {
    return item?.type === "weapon" && chrisPremades.utils.constants.weaponTypes.includes(item.system.type.value) && item.system.prof.hasProficiency;
}

async function bind({workflow}) {
    let actor = workflow.actor;
    if (workflow.aborted || binding.has(actor)) return;
    let {dialogUtils, socketUtils} = chrisPremades.utils;
    let weapons = actor.items.filter(eligible);
    if (!weapons.length) {
        ui.notifications.warn("No proficient Simple or Martial weapon is available to imbue.");
        return;
    }
    let owner = socketUtils.firstOwner(actor);
    if (!owner?.active) return;
    binding.add(actor);
    try {
        let choice = await dialogUtils.selectDocumentDialog("Get Jinxed - Bind a Weapon", pickerStyle + sinnerPanel("A Weapon With a Debt to Collect", "<p>Choose the weapon imbued during your <strong>one-hour ritual</strong>. Its normal weapon damage becomes <strong>Force</strong>. Your previous jinx weapon loses this enchantment.</p><p>Complete the ritual and supply a Gaming Set manually. This activity does not advance world time.</p>"), weapons, {userId: owner.id});
        let selected = actor.items.get(choice?.id);
        if (workflow.aborted || actor.items.get(workflow.item.id) !== workflow.item || !eligible(selected) || !weapons.includes(selected)) return;
        await enchant(workflow, selected);
    } finally {
        binding.delete(actor);
    }
}

async function enchant(workflow, selected) {
    let {genericUtils, itemUtils} = chrisPremades.utils;
    let previous = [];
    for (let item of workflow.actor.items) {
        if (item.type !== "weapon") continue;
        for (let effect of item.effects) {
            if (effect.flags["chris-premades"]?.info?.identifier === "sinnerJinxWeapon") previous.push(effect);
        }
    }
    if (previous.length === 1 && previous[0].parent === selected && !previous[0].disabled) return;
    let changes = [{key: "system.damage.base.types", mode: 5, value: "[\"force\"]", priority: 30},
        {key: "system.properties", mode: 2, value: "[\"mgc\"]", priority: 30}];
    if (selected.system.damage.versatile) changes.push({key: "system.damage.versatile.types", mode: 5, value: "[\"force\"]", priority: 30});
    let source;
    for (let activity of selected.system.activities.getByType("attack")) {
        if (!activity.damage.includeBase && activity.damage.parts.length) {
            source ??= selected.toObject().system.activities;
            let parts = source[activity.id].damage.parts;
            parts[0].types = ["force"];
            changes.push({key: "system.activities." + activity.id + ".damage.parts", mode: 5, value: JSON.stringify(parts), priority: 30});
        }
    }
    let created = await itemUtils.enchantItem(selected, {name: "Jinx Weapon", origin: workflow.item.uuid, img: workflow.item.img, description: "", changes,
        flags: {"chris-premades": {info: {identifier: "sinnerJinxWeapon", version: "1.0"}}}}, {identifier: "sinnerJinxWeapon", parentEntity: workflow.item});
    if (!created) return;
    for (let effect of previous) await genericUtils.remove(effect);
    void animate(workflow.item, workflow.token, "binding");
    await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({token: workflow.token}), content: sinnerPanel("The Pact Is Bound", "<p><strong>" + sinnerEscape(selected.name) + "</strong> is now your jinx weapon. Its normal damage is Force. Existing bonuses, mastery, ammunition, and separate damage riders are retained.</p>")});
}

registerMedkitRule("getJinxed", [], preserveSettings);
registerItemMacros({identifier: "mmmSinnerGetJinxed", name: "Get Jinxed",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: bind}]}});
