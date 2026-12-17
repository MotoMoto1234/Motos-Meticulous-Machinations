import {itemUse, roll} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {update, resumeSuppressed, timedEffect as effect} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {manualStock} from "../../lib/utilities/stock.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros, registerEffectEnd} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

let drinkHotTeaId = "3e25c46168f76d90";

async function resolveTea(hot, item, target) {
    let hp = await roll("1d6+2", item.name, target);
    if (!hot) hp = Math.floor(hp / 2);
    await target.applyDamage(-hp);
    if (target.system.attributes.hp.temp < hp) await update(target, {"system.attributes.hp.temp": hp});
    if (hot)
        for (let source of target.effects.filter(
            (e) => !e.disabled && !e.isSuppressed && ["charmed", "frightened"].some((s) => e.statuses.has(s))
        )) {
            let controller = await effect(target, item, "Soothing Tea · " + source.name, 3600, {
                macros: cleanup, flags: {suppressed: source.uuid}
            });
            if (controller)
                await update(source, {disabled: true, ["flags." + mod + ".suspension"]: controller.uuid});
        }
}

registerItemMacros({
    identifier: "mmmUncommonCanisterOfVreyvalsSoothingTea",
    name: "Canister of Vreyval's Soothing Tea",
    midi: {
        item: itemUse({
            stock: manualStock("5e4964987ac09a31"),
            recipient: true,
            rollFinished: (w, {id, item, target}) => resolveTea(id === drinkHotTeaId, item, target)
        })
    }
});

let cleanup = registerEffectEnd("mmmEndTea", "Canister of Vreyval's Soothing Tea", resumeSuppressed);
