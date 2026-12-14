import {itemUse, roll, choose} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {state, kind, change, remove, resist, tempHP, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=2fbf96c57a942fd1079a";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function extendedPreparationOoze(w, p) {
    let {item} = p;
    let flags = state(item);

    let beans = flags.beans;
    if (!beans) {
        beans = [];
        for (let i = 0; i < 4; i++) beans.push(beanColors[(await roll("1d8", item.name, w.actor)) - 1]);
        await item.setFlag(mod, "beans", beans);
    }
    p.choice = await choose(
        w.actor,
        item.name,
        "Choose a remaining color.",
        [...new Set(beans)].map((s) => [s + " (" + beans.filter((x) => x === s).length + ")", s])
    );
    if (!p.choice) return true;
}

async function extendedBenefitsOoze(w, p) {
    let {item} = p,
        actor = p.target ?? w.actor,
        f = state(item);

    let beans = [...f.beans],
        idx = beans.indexOf(p.choice);
    if (idx < 0) return;
    beans.splice(idx, 1);
    if (actor.items.has(item.id)) await item.setFlag(mod, "beans", beans);
    let old = kind(actor, "sugar");
    if (old) await remove(old);
    let changes =
        {
            Black: [resist("acid")],
            Gold: [change("system.attributes.movement.climb", actor.system.attributes.movement.walk, 4)],
            Green: [resist("poison")],
            Yellow: [resist("lightning")]
        }[p.choice] ?? [];
    if (p.choice === "Red") await tempHP(actor, await roll("1d8+4", item.name, actor));
    await effect(actor, item, p.choice + " Oozebean", 60, {flags: {uncommonKind: "sugar"}, changes});
    if (old) {
        let [save] = (await actor.rollSavingThrow({ability: "con", target: 13})) ?? [];
        if (save && save.total < 13) await effect(actor, item, "Upset Stomach", 60, {statuses: ["poisoned"]});
    }
}

let beanColors = ["White", "Black", "Blue", "Gray", "Gold", "Red", "Green", "Yellow"];

registerItemMacros({
    identifier: "mmmUncommonFrefilsJollyOozebeanSugarbombs",
    name: "Frefil's Jolly Oozebean Sugarbombs",
    midi: {
        item: itemUse({
            stock: manualStock("445018ecdb314eb2"),
            preItemRoll: extendedPreparationOoze,
            rollFinished: extendedBenefitsOoze
        })
    }
});
