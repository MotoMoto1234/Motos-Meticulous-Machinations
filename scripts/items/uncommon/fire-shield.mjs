import {registerItemMacros} from "../shared/register-item-macros.mjs";

import {active, effect, embedded, kind} from "../../uncommon-consumables.mjs";

async function itemBenefitsFireShield(w, p) {
    let {r, item} = p,
        actor = p.target ?? w.actor,
        mode = r.special;

    let flags = {uncommonKind: mode};

    let changes = [];
    await effect(actor, item, item.name, {wrath: 60, jinx: 3600, fireShield: 86400, invulnerable: 6}[mode], {
        changes,
        flags,
        expires: []
    });
}

let applied = new WeakSet();

function fireAmount(parts) {
    return parts.filter((p) => p.type === "fire" && p.value > 0).reduce((sum, p) => sum + p.value, 0);
}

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

export {applied, fireAmount, fireDamageRow, itemBenefitsFireShield};

export function fireShieldTriggers(macros, select = embedded) {
    macros.push(
        select("midi-actor", "targetApplyDamage", "fireDamageRow", "trigger.entity, trigger.token, ditem")
    );
}

export let fireShieldActivities = {rollFinished: itemBenefitsFireShield};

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

registerItemMacros({
    identifier: "mmmEffectFireDamageRow",
    name: "Fire Shield",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 50, macro: ({trigger, ditem}) => fireDamageRow(trigger.entity, trigger.token, ditem)}
        ]
    }
});
