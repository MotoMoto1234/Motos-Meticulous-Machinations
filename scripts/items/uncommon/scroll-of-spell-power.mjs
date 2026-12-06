import {prepareUncommonTrigger, resolveUncommonTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {choose, remove, update, warn} from "../../uncommon-consumables.mjs";

async function extendedPreparationSpellPower(w, p) {
    return warn("Use this scroll from the damage roll of a spell of level 1 or higher.");
}

let powerOffered = new WeakSet();

let spendingScrolls = new Set();

function availableScroll(scroll, actor) {
    return (
        scroll.actor === actor &&
        actor.items.get(scroll.id) === scroll &&
        scroll.system.quantity > 0 &&
        scroll.system.uses.spent < Number(scroll.system.uses.max)
    );
}

async function spellPower(w, scroll) {
    let level = Number(w.castData?.castLevel ?? w.item?.system?.level);
    if (w.aborted || w.item?.type !== "spell" || !(level >= 1) || !w.damageRolls?.length || powerOffered.has(w))
        return;
    if (!availableScroll(scroll, w.actor)) return;
    powerOffered.add(w);
    let choices = [];
    for (let damage of w.damageRolls.filter((r) => !["healing", "temphp", "midi-none"].includes(r.options.type)))
        for (let die of damage.dice)
            for (let result of die.results) {
                if (result.active !== false && !result.discarded && !result.rerolled)
                    choices.push({
                        die,
                        result,
                        damage,
                        label:
                            "d" +
                            die.faces +
                            " rolled " +
                            result.result +
                            " (" +
                            (damage.options.type ?? "damage") +
                            ")"
                    });
            }
    let selected = [];
    while (selected.length < level && choices.length) {
        let options = choices.map((x, i) => [x.label, String(i)]);
        let id = await choose(w.actor, scroll.name, "Select a damage die to reroll.", [
            ...options,
            [selected.length ? "Roll selected dice" : "Skip", "done"]
        ]);
        if (id == null) return;
        if (id === "done") break;
        let index = Number(id);
        if (!Number.isInteger(index) || !choices[index]) return;
        selected.push(...choices.splice(index, 1));
    }
    if (!selected.length || w.aborted || spendingScrolls.has(scroll.uuid) || !availableScroll(scroll, w.actor))
        return;
    if (
        selected.some(
            ({damage, die, result}) =>
                !w.damageRolls.includes(damage) ||
                !damage.dice.includes(die) ||
                !die.results.includes(result) ||
                result.active === false ||
                result.discarded ||
                result.rerolled
        )
    )
        return;
    spendingScrolls.add(scroll.uuid);
    try {
        if (scroll.system.quantity > 1) await update(scroll, {"system.quantity": scroll.system.quantity - 1});
        else await remove(scroll);
    } finally {
        spendingScrolls.delete(scroll.uuid);
    }
    for (let {die, result} of selected) {
        await die.roll();
        result.active = false;
        result.rerolled = true;
    }
    for (let damage of new Set(selected.map((x) => x.damage)))
        damage._total = await damage._evaluateASTAsync(CONFIG.Dice.parser.toAST(damage.terms));
    await w.setDamageRolls(w.damageRolls);
}

export {extendedPreparationSpellPower, spellPower};

export let spellPowerActivities = {preItemRoll: extendedPreparationSpellPower};

async function onSpellpower({workflow, trigger}) {
    await spellPower(workflow, trigger.entity);
}

registerItemMacros({
    identifier: "mmmUncommonScrollOfSpellPower",
    name: "Scroll of Spell Power",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareUncommonTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveUncommonTrigger}
        ],
        actor: [
            {pass: "damageRollComplete", priority: 50, macro: onSpellpower}
        ]
    }
});
