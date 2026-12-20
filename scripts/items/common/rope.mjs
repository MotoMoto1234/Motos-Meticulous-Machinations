import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {utility} from "../../lib/utilities/activity.mjs?mmm=c2c558221e75cd487e16";
import {checkGrantedAction, grantFeature} from "../../lib/utilities/item.mjs?mmm=c2c558221e75cd487e16";
import {animate, choose, exclusive, field, gear, inReach, mod, owned, remove, state, update, utils, warn} from "../shared/adventuring-gear.mjs?mmm=c2c558221e75cd487e16";

let held = actor => ["grappled", "incapacitated", "restrained"].some(status => actor.statuses.has(status));
let binding = async item => {
    let uuid = state(item).binding;
    let effect = uuid && await fromUuid(uuid);
    if (effect?.origin === item.uuid && state(effect).bound) return effect;
};

async function check(actor, skill, dc) {
    let rolls = await actor.rollSkill({skill, ability: skill === "ath" ? "str" : "dex", target: dc});
    return rolls?.[0]?.total >= dc;
}

function escapeAction(id, name) {
    return {...utility(id, name), activation: {type: "action", value: 1, override: true}};
}

async function release(effect, item, broken) {
    if (!effect || effect.parent.effects.get(effect.id) !== effect) return;
    await remove(effect);
    if (item && state(item).binding === effect.uuid) {
        let changes = {[field("binding")]: null};
        if (broken) changes["system.quantity"] = Math.max(0, item.system.quantity - 1);
        await update(item, changes);
    }
}

async function escape({workflow}) {
    if (await checkGrantedAction({workflow})) return;
    let effect = await fromUuid(state(workflow.item).grantEffect);
    if (!effect || !state(effect).bound) return;
    let burst = workflow.activity.id === "checkEscaCheAthI";
    await exclusive(effect, async () => {
        if (!await check(workflow.actor, burst ? "ath" : "acr", burst ? 20 : 15)) return;
        let item = await fromUuid(effect.origin);
        await release(effect, item, burst);
        if (item) animate(workflow, workflow.token, item);
    });
}

registerItemMacros({identifier: "mmmEscapeRope", name: "Rope · Break Free", midi: {item: [
    {pass: "preItemRoll", priority: 50, macro: checkGrantedAction},
    {pass: "rollFinished", priority: 50, macro: escape}
]}});

async function tie(w) {
    let {item, actor} = w;
    if (w.key !== "knot" && !inReach(w, 5)) return warn("Choose one creature within 5 feet.");
    let existing = await binding(item);
    if (w.key === "untie") {
        if (!existing) return warn("This rope is not binding anyone.");
        let target = [...w.targets][0];
        if (w.targets.size !== 1 || target.actor !== existing.parent) return warn("Target the creature bound with this rope.");
        return release(existing, item, false);
    }
    if (existing || !item.system.quantity) return warn("No free rope is available. Use a separate stack for another binding.");
    if (w.key === "knot") {
        if (await check(actor, "slt", 10)) animate(w);
        return;
    }
    let target = [...w.targets][0];
    let legs = await choose(w, "How will you use the rope?", [
        ["Bind legs · Restrained", "legs"], ["Other binding", "other"]
    ]);
    if (!["legs", "other"].includes(legs)) return;
    let willing = !held(target.actor) && await choose(w,
        "Allow " + foundry.utils.escapeHTML(actor.name) + " to bind " +
        (legs === "legs" ? "your legs and restrain you?" : "you with rope?"), [["Allow binding", "yes"]], target.actor) === "yes";
    if (!willing && !held(target.actor)) return;
    if (!await check(actor, "slt", 10) || !owned(item) || !item.system.quantity || await binding(item) ||
        (!willing && !held(target.actor)) || !inReach(w, 5) || [...w.targets][0] !== target) return;
    let effect = await utils().effectUtils.createEffect(target.actor, {
        name: legs === "legs" ? "Rope · Legs Bound" : "Rope · Bound", img: item.img, origin: item.uuid,
        transfer: false, statuses: legs === "legs" ? ["restrained"] : [], flags: {[mod]: {bound: true}}
    });
    if (!effect) return;
    await grantFeature(effect, [escapeAction("checkEscaCheAcr1", "Escape · Acrobatics DC 15"),
        escapeAction("checkEscaCheAthI", "Burst · Athletics DC 20")], {midi: {item: ["mmmEscapeRope"]}}, "Rope · Break Free");
    try { await update(item, {[field("binding")]: effect.uuid}); }
    catch (error) {
        await remove(effect);
        throw error;
    }
    animate(w, target);
}

gear("Rope", "net", w => exclusive(w.item, () => tie(w)));
