import {roll} from "./activity.mjs?mmm=24370fded662eafe645f";
import {state, update} from "./effect.mjs?mmm=24370fded662eafe645f";
import {registerMedkitFamily, keepMedkitFlags} from "./medkit.mjs?mmm=24370fded662eafe645f";
import {chat, owned, warn} from "./activity.mjs?mmm=24370fded662eafe645f";
import {moduleId as mod} from "./item.mjs?mmm=24370fded662eafe645f";

function bagRoll(formula) {
    let [, n, d, add] = /^(\d+)d(\d+)\+(\d+)$/.exec(formula);
    return (
        Number(add) +
        Array.from({length: Number(n)}, () => 1 + Math.floor(CONFIG.Dice.randomUniform() * Number(d))).reduce(
            (a, b) => a + b,
            0
        )
    );
}

export function countBag(item, r) {
    let count = bagRoll(r.stock);
    let patch = {"system.uses.max": String(count), ["flags." + mod + ".counted"]: true};
    let contents = item.flags[mod]?.stockContents;
    if (contents) patch["flags." + mod + "." + contents.field] = Array.from({length: count},
        () => 1 + Math.floor(CONFIG.Dice.randomUniform() * contents.faces));
    return patch;
}

export async function checkStock({workflow}) {
    let item = owned(workflow);
    if (!item || workflow.aborted) return true;
    let flags = item.flags[mod];
    if (workflow.activity.name !== "Count Contents")
        return flags.counted ? undefined : warn("Use Count Contents before using this container.");
    if (!flags.counted) await item.update(countBag(item, {stock: flags.stockFormula}));
    await chat(workflow, "Remaining uses: " + (Number(item.system.uses.max) - item.system.uses.spent));
    return true;
}

export function keepStockMaximum(item, changes, state) {
    if (state.counted && changes.system.uses) changes.system.uses.max = item.system.uses.max;
}

registerMedkitFamily("stockFormula", (item, changes, state) => {
    keepMedkitFlags(state, changes, ["counted"]);
    let contents = changes.flags[mod].stockContents;
    if (contents?.field) keepMedkitFlags(state, changes, [contents.field]);
    keepStockMaximum(item, changes, state);
});

registerMedkitFamily("uncommon", (item, changes, state) => {
    if (!changes.flags[mod].uncommon.stock) return;
    keepMedkitFlags(state, changes, ["counted", "opened"]);
    keepStockMaximum(item, changes, state);
});

Hooks.on("preCreateItem", item => {
    let flags = item.flags[mod];
    if (flags?.stockFormula && !flags.counted && item.actor)
        item.updateSource(countBag(item, {stock: flags.stockFormula}));
});

Hooks.on("preUpdateItem", (item, changes) => {
    if (changes.system?.uses?.spent !== 0 || changes.system.quantity === undefined) return;
    let stock = item.flags[mod]?.stockFormula;
    if (!stock || !item.actor || changes.system.quantity !== item.system.quantity - 1 ||
        item.flags["chris-premades"]?.info?.identifier === "firecrackerCrystals") return;
    for (let [key, value] of Object.entries(countBag(item, {stock})))
        foundry.utils.setProperty(changes, key, value);
});

let counting = new Set();

export function manualStock(countId) {
    return async (item, id) => {
        let formula = state(item).uncommon?.stock;
        if (!formula) return true;
        if (id !== countId)
            return state(item).counted ? undefined : warn("Use Count Contents before spending the first serving.");
        if (state(item).counted || counting.has(item.uuid)) return true;
        counting.add(item.uuid);
        try {
            let count = await roll(formula, item.name, item.actor);
            await update(item, {
                "system.uses.max": String(count),
                ["flags." + mod + ".counted"]: true,
                ["flags." + mod + ".opened"]: game.time.worldTime
            });
        } finally {
            counting.delete(item.uuid);
        }
        return true;
    };
}
