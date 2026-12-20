import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {fireAmount} from "../../lib/utilities/damage.mjs?mmm=c2c558221e75cd487e16";
import {active, kind} from "../../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";

function rememberFire(shield, parts, options) {
    let fire = fireAmount(parts);
    if (fire) options.mmmFireAbsorption = {id: shield.id, amount: fire};
    else delete options.mmmFireAbsorption;
}

function fireDamageRow(shield, token, row) {
    if (!row?.calcDamageOptions || !active(shield, token.actor)) return;
    row.calcDamageOptions = {...row.calcDamageOptions};
    rememberFire(shield, row.damageDetail, row.calcDamageOptions);
}

Hooks.on("dnd5e.calculateDamage", (actor, parts, options) => {
    if (!options) return;
    let shield = kind(actor, "fireShield");
    if (!shield) return;
    rememberFire(shield, parts, options);
});

async function onFiredamagerow({trigger, ditem}) {
    await fireDamageRow(trigger.entity, trigger.token, ditem);
}

registerItemMacros({
    identifier: "mmmUncommonFireShieldFireShieldEffect",
    name: "Fire Shield",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 50, macro: onFiredamagerow}
        ]
    }
});
