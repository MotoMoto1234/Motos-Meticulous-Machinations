import {prepareConsumableTrigger, resolveConsumableTrigger} from "../../shared/consumable-activity.mjs";
import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {mod, owned, pick, warn} from "../../shared/consumable-activity.mjs";

async function prepareInscribe(w, p) {
    let {r} = p;

    if (w.activity.type !== "cast") return bindSpell(w, r);
    if (
        w.item.system.type.value === "scroll" &&
        (await pick(w, "Is this spell on your class spell list?", [
            ["On my list", "yes"],
            ["Cancel", "no"]
        ])) !== "yes"
    )
        return true;
}

async function bindSpell(w, r) {
    let entries = game.items
        .filter((x) => x.type === "spell" && x.system.level === r.level)
        .map((x) => [x.name + " · World", x.uuid]);
    for (let pack of game.packs.filter((p) => p.documentName === "Item" && p.visible)) {
        let index = await pack.getIndex({fields: ["system.level"]});
        for (let x of index)
            if (x.type === "spell" && x.system?.level === r.level)
                entries.push([x.name + " · " + pack.title, x.uuid]);
    }
    if (!entries.length) return warn("No accessible spells of this level.");
    let uuid = await pick(
        w,
        "Choose the spell stored in this item.",
        entries.sort((a, b) => a[0].localeCompare(b[0]))
    );
    let item = owned(w),
        spell = uuid && (await fromUuid(uuid));
    if (!item || spell?.type !== "spell" || spell.system.level !== r.level) return true;
    let cast = {
        _id: "CastCommonSpell1",
        name: "Cast " + spell.name,
        type: "cast",
        activation: {override: false},
        target: {override: false},
        range: {override: false},
        duration: {override: false},
        spell: {
            uuid,
            level: r.level,
            spellbook: false,
            properties: ["material"],
            challenge: {attack: r.attack ?? 5, save: r.dc ?? 13, override: true}
        },
        consumption: {targets: [{type: "itemUses", target: "", value: "1"}], spellSlot: false}
    };
    await item.update({
        ["system.activities.-=" + w.activity.id]: null,
        ["system.activities." + cast._id]: cast,
        ["flags." + mod + ".inscribed"]: uuid
    });
    return true;
}

export {prepareInscribe};

export let inscribeActivities = {preItemRoll: prepareInscribe};

registerItemMacros({
    identifier: "mmmCommonSpellScrollCantrip",
    name: "Spell Scroll (Cantrip)",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
