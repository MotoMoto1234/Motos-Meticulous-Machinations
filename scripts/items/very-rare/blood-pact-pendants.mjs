import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {identifier, moduleId as mod, wearing} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {ask, buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {ownsActor} from "../../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let feature = "bloodPactPendants";
let ritual = "ForgeBloodPact01";
let plans = new WeakMap();
let busy = new Set();
let flags = doc => doc?.flags?.[mod] ?? {};
let hp = actor => actor.system.attributes.hp;
let escape = text => foundry.utils.escapeHTML(text);
let token = actor => actor.token?.object ?? chrisPremades.utils.actorUtils.getFirstToken(actor);
let conscious = actor => !actor.statuses.has("dead") && !actor.statuses.has("unconscious") &&
    (hp(actor).value > 0 || actor.statuses.has("bleeding-out"));
let current = item => item?.actor?.items.get(item.id) === item && item?.system.quantity > 0;
let unused = item => identifier(item) === feature && current(item) && item.system.properties.has("mgc") &&
    item.system.activities.has(ritual) && !flags(item).bloodPact && !flags(item).crackedPact;
let activeGM = () => game.users.activeGM?.isSelf;

async function animate(item, from, to, key) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !itemUtils.getConfig(item, "playAnimation")) return;
        let path = itemUtils.getConfig(item, key);
        if (!path || (path.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(path))) return;
        let start = token(from), end = token(to);
        if (!start || !end) return;
        await new Sequence().effect().file(path).atLocation(start).stretchTo(end).tint("#e22c45").duration(1900).play();
    } catch (error) {
        console.warn("MMM Blood Pact Pendants animation", error);
    }
}

function prepare({workflow}) {
    let item = workflow.actor.items.get(workflow.item.id);
    let ally = workflow.targets.first()?.actor;
    if (workflow.aborted) return true;
    if (!unused(item) || !game.users.activeGM) {
        ui.notifications.warn("Forge a pact with an unused pair of pendants and an active GM.");
        return true;
    }
    if (workflow.targets.size !== 1 || !ally || ally.uuid === workflow.actor.uuid) {
        ui.notifications.warn("Target one willing ally for the blood pact.");
        return true;
    }
    plans.set(workflow, {item, ally});
}

async function finish({workflow}) {
    let plan = plans.get(workflow);
    plans.delete(workflow);
    if (!plan || workflow.aborted || !unused(plan.item) || workflow.targets.size !== 1 ||
        workflow.targets.first()?.actor !== plan.ally) return;
    let gm = game.users.activeGM;
    if (!gm) return;
    let result = await requestUser(gm.id, "forgeBloodPact", {item: plan.item.uuid, ally: plan.ally.uuid});
    if (result?.warning) ui.notifications.warn(result.warning);
}

registerItemMacros({
    identifier: "mmmVeryRareBloodPactPendants", name: "Blood Pact Pendants",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepare, activities: ["mmmForgeBloodPact"]},
        {pass: "rollFinished", priority: 50, macro: finish, activities: ["mmmForgeBloodPact"]}
    ]}
});

registerMedkitRule(feature, ["bloodPact", "crackedPact"], (item, changes, state) => {
    if (!state.bloodPact && !state.crackedPact) return;
    changes.system.activities = {};
    changes.system.equipped = item.system.equipped;
    if (state.crackedPact) changes.system.properties = [...item.system.properties].filter(p => p !== "mgc");
});

function reserve(actors) {
    if (actors.some(actor => busy.has(actor.uuid))) return false;
    for (let actor of actors) busy.add(actor.uuid);
    return true;
}

function release(actors) {
    for (let actor of actors) busy.delete(actor.uuid);
}

registerRequest("forgeBloodPact", async (sender, data) => {
    if (!activeGM() || typeof data?.item !== "string" || typeof data.ally !== "string") return;
    let item = fromUuidSync(data.item), ally = fromUuidSync(data.ally);
    if (!unused(item) || !ownsActor(sender, item.actor) || ally?.documentName !== "Actor" ||
        ally.uuid === item.actor.uuid || !["character", "npc"].includes(ally.type)) return;
    let actors = [item.actor, ally];
    let maxima = actors.map(actor => hp(actor).effectiveMax);
    let limit = Math.min(...maxima) - 1;
    let valid = () => activeGM() && unused(item) && ownsActor(sender, item.actor) &&
        actors.every((actor, i) => fromUuidSync(actor.uuid) === actor && conscious(actor) && hp(actor).effectiveMax === maxima[i]);
    if (!valid() || !Number.isSafeInteger(limit) || limit < 1)
        return {warning: "Both wearers must be conscious and able to keep at least 1 maximum HP."};
    let [first, second] = actors.map(actor => escape(actor.name));
    let terms = "<p>Both pendants must be worn. If one wearer dies while the other is conscious, the survivor falls unconscious at 0 HP. Both maximums return and the pendants crack.</p>";
    let answer = await ask(promptSession(item.actor, valid), {
        title: "Forge Blood Pact", reaction: {feature, stage: "offer", img: item.img},
        content: `<p><strong>${first}</strong> and <strong>${second}</strong> each give up the same maximum HP until the pact is spent. Removing a pendant leaves the sacrifice in place.</p>${terms}`,
        inputs: [["number", [{name: "amount", label: `Maximum HP each (1–${limit})`, options: {currentValue: 1}}]]],
        buttons: "okCancel"
    });
    if (!answer?.buttons || !valid()) return;
    let amount = Number(answer.amount);
    if (!Number.isSafeInteger(amount) || amount < 1 || amount > limit)
        return {warning: `Choose a whole number from 1 to ${limit}. No pact was made.`};
    let choice = await buttons(promptSession(ally, valid), "Accept Blood Pact",
        `<p><strong>${first}</strong> offers a pact with <strong>${second}</strong> for <strong>${amount} maximum HP each</strong>.</p>
        <p>${first} · ${maxima[0]} → ${maxima[0]-amount} HP<br>${second} · ${maxima[1]} → ${maxima[1]-amount} HP</p>
        <p>The fallen wearer returns with <strong>2d10 + ${2*amount} HP</strong>. The sacrifice remains even if you remove the pendant.</p>${terms}`,
        [["Seal the pact", "seal"], ["Decline", "decline"]], {reaction: {feature, stage: "accept", img: item.img}});
    if (choice !== "seal" || !valid() || !reserve(actors)) return;
    try {
        await forge(item, ally, amount, maxima);
    } catch (error) {
        console.error("MMM Blood Pact ritual", error);
        return {warning: "The pact could not be sealed. Check for effects preventing a maximum HP reduction."};
    } finally {
        release(actors);
    }
});

async function forge(item, ally, amount, maxima) {
    let id = foundry.utils.randomID();
    let {itemUtils, effectUtils} = chrisPremades.utils;
    let created = [];
    let quantity = item.system.quantity;
    try {
        if (quantity > 1) {
            let rest = item.toObject();
            delete rest._id;
            rest.system.quantity = quantity - 1;
            rest.system.equipped = false;
            let [copy] = await itemUtils.createItems(item.actor, [rest]);
            if (!copy) throw Error("Could not separate the pendants");
            created.push(copy);
        }
        let [partner] = await itemUtils.createItems(ally, [{
            name: "Blood Pact Pendant", type: "equipment", img: item.img,
            system: {type: {value: "trinket"}, source: {rules: "2024"}, rarity: "veryRare",
                quantity: 1, equipped: true, properties: ["mgc"]},
            flags: {[mod]: {bloodPact: {id, amount, other: item.uuid, second: true}}}
        }]);
        if (!partner) throw Error("Could not grant the matching pendant");
        created.push(partner);
        for (let [index, pendant] of [item, partner].entries()) {
            let effect = await effectUtils.createEffect(pendant.actor, {
                name: `Blood Pact (−${amount} maximum HP)`, img: item.img, origin: pendant.uuid, transfer: false,
                changes: [{key: "system.attributes.hp.tempmax", mode: 2, value: String(-amount), priority: 20}],
                flags: {[mod]: {pactCost: id}, dae: {stackable: "multi"}}
            }, {animate: false});
            if (effect) created.push(effect);
            if (!effect || hp(pendant.actor).effectiveMax !== maxima[index] - amount)
                throw Error("Maximum HP sacrifice was prevented");
        }
        if (!unused(item) || item.system.quantity !== quantity || !current(partner) ||
            !activeGM() || !conscious(item.actor) || !conscious(ally) ||
            !await item.update({["flags." + mod + ".bloodPact"]: {id, amount, other: partner.uuid},
                "system.equipped": true, "system.quantity": 1, ["system.activities.-=" + ritual]: null}))
            throw Error("Source pendants changed during the ritual");
    } catch (error) {
        for (let doc of created.reverse()) await doc.delete();
        throw error;
    }
    void animate(item, item.actor, ally, "pactTether");
}

export let hasBloodPact = actor => actor.effects.some(effect => flags(effect).pactCost);
export let pactFall = actor => actor.effects.find(effect => flags(effect).pactFall && effect.statuses.has("unconscious"));

function pairFor(actor) {
    for (let cost of actor.effects) {
        let id = flags(cost).pactCost;
        if (!id || cost.disabled) continue;
        let pendant = fromUuidSync(cost.origin), link = flags(pendant).bloodPact;
        if (link?.id !== id || pendant.actor !== actor || !current(pendant) || !wearing(pendant) ||
            !Number.isSafeInteger(link.amount) || link.amount < 1) continue;
        let other = fromUuidSync(link.other), peer = flags(other).bloodPact;
        if (peer?.id !== id || peer.other !== pendant.uuid || peer.amount !== link.amount ||
            !current(other) || !wearing(other) || other.actor === actor || !conscious(other.actor)) continue;
        let partnerCost = other.actor.effects.find(e => flags(e).pactCost === id && e.origin === other.uuid && !e.disabled);
        if (!partnerCost) continue;
        return {pendant, other, cost, partnerCost, link, source: link.second ? other : pendant};
    }
}

async function crack(item) {
    await item.update({name: "Cracked Blood Pact Pendant", ["flags." + mod + ".-=bloodPact"]: null,
        ["flags." + mod + ".crackedPact"]: true, "system.properties": [...item.system.properties].filter(p => p !== "mgc")});
}

async function clearWounds(actor) {
    let ids = actor.effects.filter(effect => ["dead", "bleeding-out", "stable", "unconscious"]
        .some(id => effect.statuses.has(id))).map(effect => effect.id);
    if (ids.length) await actor.deleteEmbeddedDocuments("ActiveEffect", ids);
    for (let combatant of game.combat?.getCombatantsByActor(actor) ?? []) {
        if (combatant.defeated) await combatant.update({defeated: false});
    }
}

function health(actor, value) {
    let change = {"system.attributes.hp.value": value};
    if (actor.system.attributes.death) {
        change["system.attributes.death.success"] = 0;
        change["system.attributes.death.failure"] = 0;
    }
    return change;
}

export async function reviveBloodPact(actor) {
    if (!activeGM() || !hasBloodPact(actor) || actor.effects.some(e => flags(e).soulSearingSoulDestroyed)) return false;
    let pair = pairFor(actor);
    if (!pair) return false;
    let {source, pendant, other, cost, partnerCost, link} = pair;
    let partner = other.actor;
    let actors = [actor, partner];
    if (!reserve(actors)) return false;
    try {
        let roll = await chrisPremades.utils.rollUtils.rollDice(`2d10 + ${link.amount * 2}`);
        let unconscious = await ActiveEffect.implementation.fromStatusEffect("unconscious");
        unconscious.updateSource({["flags." + mod + ".pactFall"]: true});
        if (!activeGM() || pairFor(actor)?.cost !== cost || (hp(actor).value > 0 && !actor.statuses.has("dead"))) return false;
        let removed = [];
        let restored;
        try {
            for (let effect of [cost, partnerCost]) {
                let data = effect.toObject();
                await effect.delete();
                if (effect.parent.effects.has(effect.id)) throw Error("The maximum HP reduction could not be lifted");
                removed.push([effect.parent, data]);
            }
            restored = Math.min(roll.total, hp(actor).effectiveMax);
            await actor.update(health(actor, restored));
            if (hp(actor).value !== restored) throw Error("Revival was blocked");
        } catch (error) {
            for (let [wearer, data] of removed) await wearer.createEmbeddedDocuments("ActiveEffect", [data], {keepId: true});
            throw error;
        }
        await partner.createEmbeddedDocuments("ActiveEffect", [unconscious.toObject()], {keepId: true});
        await partner.update(health(partner, 0), {[mod]: {bloodPactDrop: true}});
        let bleeding = partner.effects.filter(e => e.statuses.has("bleeding-out")).map(e => e.id);
        if (bleeding.length) await partner.deleteEmbeddedDocuments("ActiveEffect", bleeding);
        await crack(pendant);
        await crack(other);
        await clearWounds(actor);
        if (hp(partner).value !== 0 || !partner.statuses.has("unconscious")) throw Error("Partner collapse was blocked");
        void animate(source, partner, actor, "lifeTransfer");
        await roll.toMessage({speaker: ChatMessage.getSpeaker({actor}),
            flavor: `<strong>Blood Pact</strong> · ${escape(actor.name)} returns with ${restored} HP. ${escape(partner.name)} falls unconscious at 0 HP. Both maximums are restored and the pendants crack.`});
        return true;
    } catch (error) {
        console.error("MMM Blood Pact revival", error);
        ui.notifications.warn("Blood Pact needs GM review. Check both wearers’ HP, conditions and pendants.", {permanent: true});
        return hp(actor).value > 0;
    } finally {
        release(actors);
    }
}
