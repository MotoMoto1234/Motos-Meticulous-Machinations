import {registerMedkitRule, keepBoundActivities} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {findConfiguredSpell} from "../../lib/utilities/compendium.mjs?mmm=4f20b322f76d35425579";

async function findSpell({workflow}) {
    let activity = workflow.activity;
    if (activity.id !== "BindMissingKnot1" || activity.type !== "utility") return;
    let item = workflow.item;
    let spell = await findConfiguredSpell(item, "Feign Death");
    if (!spell) return true;
    let data = activity.toObject();
    data.type = "cast";
    data.spell = {uuid: spell.uuid, level: spell.system.level, ability: "cha", spellbook: true, properties: ["vocal", "somatic", "material"]};
    data.range = {override: false};
    data.target = {override: false};
    data.duration = {override: false};
    let castId = "CastFeignDeath01";
    data._id = castId;
    await item.update({["system.activities.-=" + activity.id]: null, ["system.activities." + castId]: data, "flags.motos-meticulous-machinations.knotSpell": spell.uuid});
    ui.notifications.info("Feign Death is ready. Use its knot to cast it.");
    return true;
}

registerItemMacros({
    identifier: "mmmRareNineEscapeKnot", name: "Nine-Escape Knot",
    midi: {item: [{pass: "preItemRoll", priority: 10, macro: findSpell}]}
});

registerMedkitRule("nineEscapeKnot", ["knotSpell"], (item, changes, state) => {
    if (state.knotSpell) keepBoundActivities(item, changes, "BindMissingKnot1", "CastFeignDeath01");
});
