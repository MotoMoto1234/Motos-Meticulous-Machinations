import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {chat, dice, mod, owned, pick, state} from "../shared/consumable-activity.mjs";

async function prepareCrystals(w, p) {
    let item = owned(w);

    let contents = state(item).crystals ?? [];
    let choices = [...new Set(contents)].map((n) => [crystalResults[n - 1] ?? "Black mystery crystal", String(n)]);
    p.color = Number(await pick(w, "Choose one remaining crystal.", choices));
    if (!contents.includes(p.color)) return true;
}

async function applyCrystals(w, p) {
    let source = owned(w);
    let n = p.color,
        contents = [...(state(source).crystals ?? [])];
    if (source && contents.includes(n)) {
        contents.splice(contents.indexOf(n), 1);
        await source.setFlag(mod, "crystals", contents);
    }
    if (n === 8)
        do {
            n = await dice(w, "1d8");
        } while (n === 8);
    await chat(w, crystalResults[n - 1] + " until end of turn.");
}

let crystalResults = [
    "Red flame",
    "Orange flash and citrus scent",
    "Yellow sparks",
    "Green smoke",
    "Blue bubbles",
    "Purple music",
    "White glitter"
];

export {applyCrystals, prepareCrystals};

export let crystalsActivities = {preItemRoll: prepareCrystals, rollFinished: applyCrystals};

registerItemMacros({
    identifier: "mmmCommonFirecrackerCrystals",
    name: "Firecracker Crystals",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
