import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
let moduleId = "motos-meticulous-machinations";
let hits = new WeakMap();
let pending = new WeakMap();

function withCard(card, operation) {
    let previous = pending.get(card) ?? Promise.resolve();
    let next = previous.then(operation, operation);
    pending.set(card, next);
    return next.finally(() => {
        if (pending.get(card) === next) pending.delete(card);
    });
}

async function startingPunches(card) {
    let roll = await new Roll("1d6", card.actor.getRollData()).evaluate();
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: card.actor}), flavor: foundry.utils.escapeHTML(card.name)});
    return roll.total;
}

async function inspectPunches(workflow) {
    let card = workflow.actor.items.get(workflow.item.id);
    if (card && !workflow.aborted) {
        await withCard(card, async () => {
            let count = card.flags[moduleId]?.punches;
            if (count == null) {
                count = await startingPunches(card);
                await card.setFlag(moduleId, "punches", count);
            }
            ui.notifications.info(count + " of 10 punches.");
        });
    }
    return true;
}

async function punchHit(workflow, card, token) {
    if (workflow.aborted || !workflow.activity?.hasAttack || token?.actor !== card.actor || !card.actor.items.has(card.id)) return;
    if (![...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])].includes(token)) return;
    let hit = hits.get(workflow);
    if (!hit) {
        hit = {cards: new Map(), protectedTokens: new Set()};
        hits.set(workflow, hit);
    }
    for (let owned of card.actor.items.filter(item => item.flags[moduleId]?.uncommon?.special === "punch")) {
        if (!hit.cards.has(owned.uuid)) {
            let update = withCard(owned, async () => {
                let count = owned.flags[moduleId]?.punches ?? await startingPunches(owned);
                if (count >= 10) return;
                await chrisPremades.utils.genericUtils.update(owned, {["flags." + moduleId + ".punches"]: count + 1});
                if (count + 1 === 10) hit.protectedTokens.add(token.document.uuid);
            });
            hit.cards.set(owned.uuid, update);
        }
        await hit.cards.get(owned.uuid);
    }
}

function absorbDamage(parts) {
    return parts.map(part => part.value > 0 && CONFIG.DND5E.damageTypes[part.type] ? {...part, value: 0, damage: 0} : part);
}

async function punchDamage(workflow, card, token, damage) {
    if (!damage?.wasHit || workflow.aborted || card.actor !== token.actor) return;
    await punchHit(workflow, card, token);
    if (!hits.get(workflow)?.protectedTokens.has(token.document.uuid)) return;
    if (damage.calcDamageOptions?.mmmFireAbsorption) {
        damage.calcDamageOptions = {...damage.calcDamageOptions};
        delete damage.calcDamageOptions.mmmFireAbsorption;
    }
    damage.damageDetail = absorbDamage(damage.damageDetail);
    if (damage.rawDamageDetail) damage.rawDamageDetail = absorbDamage(damage.rawDamageDetail);
    if (damage.damageDetails) {
        damage.damageDetails = Object.fromEntries(Object.entries(damage.damageDetails).map(([key, parts]) =>
            [key, Array.isArray(parts) ? absorbDamage(parts) : parts]));
    }
    let sum = type => damage.damageDetail.filter(part => part.type === type).reduce((total, part) => total + part.value, 0);
    damage.totalDamage = 0;
    damage.healingAdjustedTotalDamage = Math.ceil(Math.min(0, sum("healing")));
    damage.hpDamage = -Math.min(token.actor.system.attributes.hp.damage ?? 0, -damage.healingAdjustedTotalDamage);
    damage.newHP = damage.oldHP - damage.hpDamage;
    damage.newTempHP = Math.max(damage.oldTempHP, sum("temphp"));
    damage.tempDamage = damage.oldTempHP - damage.newTempHP;
}

let onHit = ({workflow, trigger}) => punchHit(workflow, trigger.entity, trigger.token);
let punchCard = {
    identifier: "mmmPunchCard",
    name: "Punch Card",
    version: "1.2",
    rules: "modern",
    midi: {
        item: [{pass: "preItemRoll", priority: 50, macro: ({workflow}) => inspectPunches(workflow)}],
        actor: [
            {pass: "targetAttackRollComplete", priority: 50, macro: onHit},
            {pass: "onHit", priority: 50, macro: onHit},
            {pass: "targetApplyDamage", priority: 50, macro: ({workflow, trigger, ditem}) => punchDamage(workflow, trigger.entity, trigger.token, ditem)}
        ]
    }
};

let registered = false;
function registerPunchCard() {
    let api = globalThis.chrisPremades?.utils?.macroUtils;
    if (registered || !api?.registerMacros) return;
    api.registerMacros([punchCard]);
    registered = true;
}

Hooks.once("cprReady", registerPunchCard);
Hooks.once("ready", registerPunchCard);

registerMedkitRule("punchCard", ["punches"]);
