import {itemBy, localToken, withLock} from "../../shared/permanent-companions.mjs?mmm=e2c636f045d744196ea5";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {elements, flag, level, living, pair, choose, link, payment, spend, summon, refresh, mount, command} from "./drake-companion.mjs?mmm=e2c636f045d744196ea5";
import {findConfiguredSpell} from "../../../lib/utilities/compendium.mjs?mmm=e2c636f045d744196ea5";

async function breath(ranger, item, rangerToken) {
    let {drake} = await pair(ranger);
    if (level(ranger) < 11 || !rangerToken) return ui.notifications.warn("Drake’s Breath requires ranger level 11 and a placed ranger token.");
    let options = [["The Ranger", "ranger"]];
    let drakeToken = drake && localToken(drake, rangerToken.document.parent);
    if (living(drake) && flag(drake).summoned && drakeToken) options.push(["The Drake", "drake"]);
    options.push(["Cancel", "cancel"]);
    let source = await choose(ranger, "Whose Breath Breaks the Silence?", "<p>Spend the ranger’s Action. The 30-foot cone originates from the chosen creature and uses the ranger’s spell save DC.</p>", options);
    if (!source || source === "cancel") return;
    let type = await choose(ranger, "Unleash the Breath", "<p>Choose its damage type. It need not match your drake’s essence.</p>", elements.map(type => [type.capitalize(), type]));
    if (!elements.includes(type)) return;
    let resource = await payment(ranger, item, 3, "Fuel the Dragon’s Breath");
    if (!resource) return;
    let sourceActor = source === "drake" ? drake : ranger;
    let sourceToken = source === "drake" ? drakeToken : rangerToken;
    let saveData = foundry.utils.deepClone(item.flags.world.drakeBreathActivity);
    saveData.damage.parts[0].number = level(ranger) >= 15 ? 10 : 8;
    saveData.damage.parts[0].types = [type];
    let saveDC = ranger.system.abilities.wis.dc ?? ranger.system.attributes.spell?.dc ??
        (8 + Number(ranger.system.attributes.prof) + Number(ranger.system.abilities.wis.mod));
    saveData.save.dc = {calculation: "", formula: String(saveDC)};
    let data = {name: `Drake’s Breath — ${type.capitalize()}`, type: "feat", img: item.img,
        system: {activities: {[saveData._id]: saveData}}, flags: {"chris-premades": {info: {identifier: "persistentDrakeBreathRoll", version: "1.0"}}}};
    await spend(ranger, item, resource);
    let result = await chrisPremades.utils.workflowUtils.syntheticItemDataRoll(data, sourceActor, [], {options: {tokenUuid: sourceToken.document.uuid}});
    if (!result || result.aborted || !result.damageRolls?.length) {
        if (resource === "free") await chrisPremades.utils.genericUtils.update(item, {"system.uses.spent": Math.max(0, Number(item.system.uses.spent) - 1)});
        else await chrisPremades.utils.genericUtils.update(ranger, {[`system.spells.${resource}.value`]: Math.min(ranger.system.spells[resource].max, ranger.system.spells[resource].value + 1)});
    }
}

async function gift(ranger) {
    let languages = [];
    function collect(values) {
        for (let [id, data] of Object.entries(values)) {
            if (typeof data === "string") languages.push([game.i18n.localize(data), id]);
            else if (data.children) collect(data.children);
            else if (data.label) languages.push([game.i18n.localize(data.label), id]);
        }
    }
    collect(CONFIG.DND5E.languages);
    let language = await choose(ranger, "Tongue of Dragons", "<p>Choose Draconic or another language. This adds the chosen language without removing languages you already know.</p>", languages);
    if (!language) return;
    let item = itemBy(ranger, "draconicGift");
    let old = item.flags.world?.drakeGiftLanguage;
    let known = new Set(ranger.system.traits.languages.value);
    if (old?.added && old.language !== language) known.delete(old.language);
    let added = old?.language === language ? old.added : !known.has(language);
    known.add(language);
    await chrisPremades.utils.genericUtils.update(ranger, {"system.traits.languages.value": Array.from(known)});
    await chrisPremades.utils.genericUtils.setFlag(item, "world", "drakeGiftLanguage", {language, added});
    if (ranger.items.some(item => item.type === "spell" && (item.system.identifier === "thaumaturgy" || item.name === "Thaumaturgy"))) return;
    let template = await findConfiguredSpell(item, "Thaumaturgy");
    if (!template) return;
    let spell = template.toObject();
    delete spell._id;
    spell.system.ability = "wis";
    await chrisPremades.utils.itemUtils.createItems(ranger, [spell]);
}

let handled = new WeakSet();

export async function useFeature(workflow) {
    let ranger = workflow.actor;
    let action = workflow.activity.id;
    let requestKey = `${ranger.uuid}:${action}`;
    if (workflow.aborted || handled.has(workflow)) return;
    handled.add(workflow);
    return withLock(requestKey, async () => {
        try {
            if (action === "drakeBind0000001") await link(ranger);
            else if (action === "drakeSummon00001") await summon(ranger, workflow.item, workflow.token);
            else if (action === "drakeMount000001") await mount(ranger, workflow.token);
            else if (action === "drakeCommand0001") await command(ranger);
            else if (action === "drakeBreathUse01") await breath(ranger, workflow.item, workflow.token);
            else if (action === "draconicGift0001") await gift(ranger);
            else if (action === "drakeRefresh0001") {
                await refresh(ranger);
                ui.notifications.info("Drakewarden bond refreshed.");
            }
        } catch (error) {
            console.error("Persistent Drakewarden", error);
            ui.notifications.warn(error.message ?? "Drakewarden automation failed; inspect the console.");
        }
    });
}

registerItemMacros({
    identifier: "mmmBondOfFangAndScale", name: "Bond of Fang and Scale",
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => useFeature(workflow)}
    ]}
});

registerItemMacros({
    identifier: "mmmDraconicGift", name: "Draconic Gift",
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => useFeature(workflow)}
    ]}
});

registerItemMacros({
    identifier: "mmmDrakesBreath", name: "Drake's Breath",
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => useFeature(workflow)}
    ]}
});

registerItemMacros({
    identifier: "mmmPerfectedBond", name: "Perfected Bond",
    midi: {item: [
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => useFeature(workflow)}
    ]}
});
