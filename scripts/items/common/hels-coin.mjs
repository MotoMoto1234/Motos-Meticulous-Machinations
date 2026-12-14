import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {identifier, spendOne} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {warn} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";

let resolved = new WeakSet();
let payment = new WeakMap();

function carryCoin() {
    return warn("Carry the coin and roll a death save from the sheet.");
}

Hooks.on("dnd5e.rollDeathSaveV2", ([roll], details) => {
    if (!roll || resolved.has(roll)) return;
    let actor = details.subject;
    let coins = actor.items.filter(item => identifier(item) === "helsCoin" && item.system.quantity > 0);
    let count = coins.reduce((sum, item) => sum + item.system.quantity, 0);
    let succeeded = roll.total >= (roll.options.target ?? 10);
    if (!count || succeeded !== (count > 1)) return;
    resolved.add(roll);
    let death = actor.system.attributes.death;
    if (succeeded) {
        let failure = Math.min(3, death.failure + 1);
        details.updates = {"system.attributes.death.failure": failure};
        details.chatString = failure === 3 ? "DND5E.DeathSaveFailure" : null;
    } else if (death.success >= 2) {
        details.updates = {"system.attributes.death.failure": 0, "system.attributes.death.success": 0};
        details.chatString = "DND5E.DeathSaveSuccess";
    } else {
        details.updates = {"system.attributes.death.success": death.success + 1};
        details.chatString = null;
    }
    payment.set(roll, coins[0]);
});

Hooks.on("dnd5e.postRollDeathSave", ([roll]) => {
    let coin = payment.get(roll);
    payment.delete(roll);
    if (coin) return spendOne(coin);
});

registerItemMacros({
    identifier: "mmmCommonHelsCoin",
    name: "Hel's Coin",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: carryCoin}
    ]}
});
