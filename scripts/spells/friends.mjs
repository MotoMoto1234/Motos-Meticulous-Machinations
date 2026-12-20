import {buttons} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {animate, banner, escape, gmSession, mod, registerSpell, single, utils} from "./spell-prompts.mjs?mmm=c2c558221e75cd487e16";

let casts = new WeakMap();
let ending = new Set();
let link = effect => effect.flags?.[mod]?.friendsLink;
let owned = item => item?.flags?.[mod]?.spell === "friends";

Hooks.on("preUpdateItem", (item, changes, options) => {
    if (options.diff === false && options.recursive === false && item.actor && owned(changes) &&
        changes.system && item.system.ability) changes.system.ability = item.system.ability;
});

function granted(workflow) {
    let spell = workflow.item;
    if (owned(spell) || spell?.type !== "spell" || spell.system.identifier !== "friends" ||
        spell.system.linkedActivity?.item.flags?.[mod]?.dhampirTrait !== "dhampirMagicalSavvyFriends") return;
    return workflow.actor.items.find(item => item.type === "spell" && owned(item));
}

async function fighting(workflow, target, item) {
    let source = workflow.token?.document;
    let other = target.document;
    if (!source?.combatant?.parent?.started || source.combatant.parent !== other.combatant?.parent ||
        target.actor === workflow.actor) return false;
    let answer = await buttons(gmSession(() => !workflow.aborted && single(workflow) === target), item.name,
        "<p>Are <strong>" + escape(source.name) + "</strong> and <strong>" + escape(other.name) +
        "</strong> fighting one another?</p>", [["Fighting", "yes"], ["Not fighting", "no"]],
        {reaction: banner(item, "combat"), notice: true, rollMode: "gmroll"});
    return answer ? answer === "yes" : source.disposition * other.disposition < 0;
}

async function prepare({workflow}, item = workflow.item) {
    let target = single(workflow);
    if (!target?.actor || workflow.aborted || casts.has(workflow)) return;
    let actor = workflow.actor;
    let now = game.time.worldTime;
    let history = (actor.flags[mod]?.friendsHistory ?? []).filter(entry => entry.time <= now && now - entry.time < 86400);
    let seen = history.some(entry => entry.actor === target.actor.uuid);
    let type = target.actor.system.details?.type?.value || utils().actorUtils.typeOrRace(target.actor);
    let plan = {target, item, automatic: seen || (!!type && type !== "humanoid")};
    casts.set(workflow, plan);
    history = history.filter(entry => entry.actor !== target.actor.uuid);
    history.push({actor: target.actor.uuid, time: now});
    await utils().genericUtils.setFlag(actor, mod, "friendsHistory", history);
    if (!plan.automatic) plan.automatic = await fighting(workflow, target, item);
}

async function breakCharm(effect) {
    let data = link(effect);
    if (!data || ending.has(data.charm)) return;
    ending.add(data.charm);
    try {
        for (let uuid of [data.charm, data.focus]) {
            let current = uuid && fromUuidSync(uuid, {strict: false});
            if (current && link(current)?.charm === data.charm) await utils().genericUtils.remove(current);
        }
    } finally {
        ending.delete(data.charm);
    }
}

async function endFor(actor, role) {
    if (!actor) return;
    for (let effect of actor.effects.filter(e => link(e)?.[role] === e.uuid)) await breakCharm(effect);
}

Hooks.on("midi-qol.AttackRollComplete", workflow => {
    if (!workflow.aborted && workflow.attackRoll) return endFor(workflow.actor, "focus");
});

Hooks.on("dnd5e.applyDamage", (actor, amount) => {
    if (amount > 0) return endFor(actor, "charm");
});

Hooks.on("midi-qol.preTargetDamageApplication", async (token, {workflow, ditem}) => {
    if (workflow.aborted || !(ditem.totalDamage > 0) || (!ditem.wasHit && workflow.activity?.type === "attack")) return;
    await endFor(token.actor, "charm");
    await endFor(workflow.actor, "focus");
});

Hooks.on("midi-qol.preCheckSaves", async workflow => {
    if (workflow.aborted) return;
    let plan = casts.get(workflow);
    if (plan?.automatic && single(workflow) === plan.target) {
        plan.hit = workflow.hitTargets.delete(plan.target);
        plan.extra = workflow.hitTargetsEC.delete(plan.target);
    }
    if (workflow.saveActivity?.save && (workflow.hitTargets.size || workflow.hitTargetsEC.size)) {
        await endFor(workflow.actor, "focus");
    }
});

function enforce(workflow) {
    let plan = casts.get(workflow);
    if (!plan?.automatic || workflow.aborted) return;
    let target = plan.target;
    if (plan.hit) workflow.hitTargets.add(target);
    if (plan.extra) workflow.hitTargetsEC.add(target);
    workflow.failedSaves.delete(target);
    workflow.saves.add(target);
}

Hooks.on("midi-qol.postCheckSaves", enforce);

async function resolve({workflow}) {
    let plan = casts.get(workflow);
    casts.delete(workflow);
    if (!plan || workflow.aborted || single(workflow) !== plan.target) return;
    let {target, item, automatic} = plan;
    let focus = utils().effectUtils.getConcentrationEffect(workflow.actor, workflow.item);
    if (automatic || workflow.saves.has(target)) {
        if (automatic) ui.notifications.info("Friends · The target automatically succeeds on its saving throw.");
        if (focus) await utils().genericUtils.remove(focus);
        return;
    }
    if (!workflow.failedSaves.has(target)) return;
    let charm = target.actor.effects.find(effect => effect.active && effect.statuses.has("charmed") &&
        !link(effect) && effect.origin && MidiQOL.getItemFromEffectOrigin(effect.origin)?.uuid === workflow.item.uuid);
    if (!charm) return;
    let data = {focus: focus?.uuid, charm: charm.uuid, caster: workflow.token?.name ?? workflow.actor.name};
    await utils().genericUtils.setFlag(charm, mod, "friendsLink", data);
    if (focus) await utils().genericUtils.setFlag(focus, mod, "friendsLink", data);
    animate(workflow, target, "#ff9ecf", undefined, item);
}

Hooks.on("deleteActiveEffect", async (effect, options, userId) => {
    let data = link(effect);
    if (!data || options.isUndo || game.user.id !== (game.users.activeGM?.id ?? userId)) return;
    await breakCharm(effect);
    if (effect.uuid !== data.charm) return;
    let user = utils().socketUtils.firstOwner(effect.parent, true);
    if (user) await ChatMessage.implementation.create({whisper: [user],
        content: "<p><strong>Friends</strong> · " + escape(effect.parent.name) + " realizes that " +
            escape(data.caster) + " charmed them.</p>"});
});

Hooks.on("midi-qol.premades.postPreambleComplete", workflow => {
    let item = granted(workflow);
    if (item) return prepare({workflow}, item);
});
Hooks.on("midi-qol.premades.postRollFinished", workflow => {
    if (granted(workflow)) return resolve({workflow});
});

registerSpell("friends", "Friends", "1.0", "aura", {
    preambleComplete: prepare, savesComplete: ({workflow}) => enforce(workflow), rollFinished: resolve
});
