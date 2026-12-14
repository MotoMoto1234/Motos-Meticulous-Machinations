import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {itemBy, localToken, updateChanged, withLock} from "../../shared/permanent-companions.mjs?mmm=2fbf96c57a942fd1079a";
import {registerBond, pair, refresh, turn, state, field, living, identifier, feature, nearby, warn, escape, choose} from "./primal-spirit.mjs?mmm=2fbf96c57a942fd1079a";

let active = actor => state(actor).active && living(actor);
let dodge = actor => actor.effects.find(effect => effect.flags.world?.primalBenefit === "dodge");
let incapacitated = actor => MidiQOL.checkIncapacitated(actor, false, false);
let instinct = actor => actor.effects.find(e => e.flags.world?.primalBenefit === "instinct" && !e.disabled);
let action = activity => ["action", "magic"].includes(activity.activation.type);
let combatKey = () => game.combat?.started ? game.combat.uuid : null;

async function takeDodge(actor) {
    if (dodge(actor) || !active(actor) || incapacitated(actor) || !Number(actor.system.attributes.movement.walk)) return;
    let item = itemBy(actor, "primalDodge");
    if (!item) return;
    await chrisPremades.utils.effectUtils.createEffect(actor, {
        name: item.name, img: item.img, origin: item.uuid, duration: turn() ? {} : {seconds: 6},
        changes: [
            {key: "flags.midi-qol.grants.disadvantage.attack.all", mode: 0, value: "target.canSee", priority: 20},
            {key: "flags.midi-qol.advantage.save.dex", mode: 0, value: "1", priority: 20}
        ], flags: {world: {primalBenefit: "dodge"}, dae: {specialDuration: ["combatEnd"]},
            "chris-premades": {specialDuration: ["zeroSpeed", "incapacitated"]}}
    }, {animate: false});
}

async function ownerTurn(trigger, pass) {
    let actor = trigger.token.actor;
    if (feature(actor) !== trigger.entity) return;
    let {spirit} = await pair(actor);
    if (!spirit || !state(spirit).active) return;
    if (pass === "turnEnd") {
        let previous = [game.combat?.uuid, trigger.previousRound, trigger.previousTurn].join(":");
        if (state(spirit).acted !== previous && localToken(spirit, trigger.token.document.parent)) await takeDodge(spirit);
        return;
    }
    if (pass !== "combatEnd") await refresh(actor);
    if (dodge(spirit)) await chrisPremades.utils.genericUtils.remove(dodge(spirit));
    await updateChanged(spirit, {[field("reaction")]: null, [field("command")]: null, [field("acted")]: null});
    await chrisPremades.utils.actorUtils.removeReactionUsed(spirit, true);
}

registerBond(["turnStart", "turnEnd", "combatEnd"].map(pass => ({
    pass, priority: 50, macro: ({trigger}) => ownerTurn(trigger, pass)
})));

async function guard({actor, activity, token}) {
    if (!action(activity)) return;
    let {barbarian} = await pair(actor);
    let key = turn();
    let message;
    if (!barbarian || !active(actor) || !token?.document.actorLink || incapacitated(actor))
        message = "Use the active, conscious spirit’s linked token.";
    else if (key && (game.combat.combatant?.actor?.uuid !== barbarian.uuid || state(actor).acted === key))
        message = "Your spirit acts once during the Barbarian’s turn.";
    else if (key && !incapacitated(barbarian) && identifier(activity.item) !== "primalDodge") {
        if (state(actor).command !== key) message = "Command your spirit first or take Dodge.";
        else if (state(actor).strikeOnly && identifier(activity.item) !== "primalNaturalWeapon")
            message = "Replacing an attack authorizes only Natural Weapon.";
    }
    if (message) {
        warn(message);
        return true;
    }
}

async function finishAction({workflow}) {
    if (workflow.aborted || !action(workflow.activity) || (workflow.activity.attack && !workflow.attackRoll)) return;
    if (turn()) await updateChanged(workflow.actor, {[field("acted")]: turn()});
    if (identifier(workflow.item) === "primalDodge") await takeDodge(workflow.actor);
}

Hooks.on("preUpdateActor", (actor, changes, options) => {
    if (!state(actor).active || state(actor).form !== "guardian" || actor.isToken || changes.system?.attributes?.hp?.value === undefined) return;
    let hp = actor.system.attributes.hp;
    options.mmmPrimalHealthy = hp.value > (hp.effectiveMax ?? hp.max) / 2;
});

Hooks.on("updateActor", async (actor, changes, options) => {
    if (!game.users.activeGM?.isSelf || !options.mmmPrimalHealthy || !active(actor) || state(actor).form !== "guardian") return;
    let hp = actor.system.attributes.hp;
    let half = Math.floor((hp.effectiveMax ?? hp.max) / 2);
    if (hp.value > half) return;
    if ((hp.temp ?? 0) < half) await updateChanged(actor, {"system.attributes.hp.temp": half});
    if (instinct(actor)) await chrisPremades.utils.genericUtils.remove(instinct(actor));
    await chrisPremades.utils.effectUtils.createEffect(actor, {name: "Protective Instinct", img: actor.img,
        duration: {seconds: 600}, flags: {world: {primalBenefit: "instinct"}}}, {animate: false});
});

function submerged(actor) {
    return actor.effects.some(e => !e.disabled && (e.flags["chris-premades"]?.macros?.midi?.actor?.includes("underwaterEffect") ||
        e.statuses.has("underwater") || e.name === "Underwater"));
}

function aquatic({workflow}) {
    let target = workflow.targets.first()?.actor;
    if (active(workflow.actor) && itemBy(workflow.actor, "primalAquaticAssault") && target && submerged(workflow.actor) &&
        submerged(target) && !Number(target.system.attributes.movement.swim))
        workflow.tracker.advantage.add("primalAquaticAssault", "Aquatic Assault");
}

let blocked = new WeakMap();
let harried = new WeakSet();
let asked = new WeakMap();

function spirits(workflow) {
    return workflow.token.document.parent.tokens.filter(doc => doc.actorLink && !doc.hidden && doc.object &&
        state(doc.actor).role === "spirit" && active(doc.actor)).map(doc => doc.object);
}

async function flyby({trigger, workflow}) {
    let target = trigger.token;
    if (!turn() || !workflow.activity.attack || game.combat.combatant?.actor === workflow.actor ||
        !target || target.document.hidden || !active(target.actor) || !itemBy(target.actor, "primalFlyby") ||
        workflow.targets.size !== 1 || !workflow.targets.has(target)) return;
    let result = await choose(workflow.actor, "Flyby", "Is this an Opportunity Attack triggered by the spirit flying out of reach?",
        [["Yes · Cancel Attack", "cancel"], ["No · Continue", "continue"]]);
    return result === "cancel";
}

async function request(workflow, token, recipient, key, eligible) {
    let api = game.modules.get("motos-meticulous-machinations")?.api;
    let prompts = api?.prompts;
    let actor = token.actor;
    let item = itemBy(actor, key);
    let phase = workflow.currentAction;
    let barbarian;
    let ready = () => !workflow.aborted && workflow.currentAction === phase && token.document.actorLink && !token.document.hidden &&
        (!barbarian || (!barbarian.statuses.has("dead") && state(barbarian).spiritUuid === actor.uuid && state(actor).barbarianUuid === barbarian.uuid)) &&
        token.document.parent.tokens.has(recipient.id) && token.document.parent.tokens.has(workflow.token.id) &&
        !recipient.document.hidden && !workflow.token.document.hidden && token.document.parent.tokens.has(token.id) &&
        token !== recipient && active(actor) && itemBy(actor, key)?.id === item.id && !incapacitated(actor) &&
        (!combatKey() || state(actor).reaction !== combatKey()) && !chrisPremades.utils.actorUtils.hasUsedReaction(actor) &&
        chrisPremades.utils.tokenUtils.canSee(token, workflow.token) && nearby(token, recipient, 5) && eligible();
    if (!item || !prompts || !ready()) return false;
    barbarian = (await pair(actor)).barbarian;
    if (!barbarian || !ready() || chrisPremades.utils.itemUtils.getConfig(feature(barbarian), key) === false) return false;
    let offers = asked.get(workflow) ?? new Set();
    asked.set(workflow, offers);
    let id = [key, actor.uuid, recipient.id].join(".");
    if (offers.has(id)) return false;
    offers.add(id);
    let benefit = key === "primalHarry" ? "grant Advantage on this attack" : "take this attack’s damage instead";
    let session = prompts.promptSession(recipient.actor, ready);
    let controller = prompts.promptSession(actor, ready);
    if (session.userId !== controller.userId) {
        let answer = await prompts.buttons(session, item.name,
            `<p>Ask <strong>${escape(token.name)}</strong> to ${benefit}?</p>`,
            [["Request Help", "ask", {image: token.document.texture.src}], ["Pass", "pass"]],
            {reaction: {feature: key, stage: "request", img: item.img}});
        if (answer !== "ask" || !ready()) return false;
    }
    return withLock(actor.uuid, async () => {
        if (!ready()) return false;
        let spend = {actorUuid: actor.uuid, action: key};
        let answer = await prompts.buttons(controller, item.name,
            `<p>Spend <strong>${escape(token.name)}’s Reaction</strong> to ${benefit} for ${escape(recipient.name)}?</p>`,
            [["Use " + item.name, "use"], ["Decline", "pass"]], {spend, reaction: {feature: key, stage: "owner", img: item.img}});
        if (answer !== "use" || !ready() || !await api.reactionCasts.spendReaction(actor, key, spend.proof)) return false;
        if (combatKey()) await updateChanged(actor, {[field("reaction")]: combatKey()});
        return true;
    });
}

async function attack({workflow}) {
    let attacker = workflow.token;
    if (!attacker || !workflow.activity.attack) return;
    for (let spirit of spirits(workflow)) {
        if (spirit === attacker) continue;
        if (instinct(spirit.actor) && spirit.document.disposition * attacker.document.disposition < 0 &&
            !workflow.targets.has(spirit) && nearby(spirit, attacker, 5))
            workflow.tracker.disadvantage.add("primalInstinct", "Protective Instinct");
        if (await request(workflow, spirit, attacker, "primalHarry", () => !harried.has(workflow) && !workflow.tracker.advantage.isActive)) {
            harried.add(workflow);
            workflow.tracker.advantage.add("primalHarry", "Harry");
        }
    }
}

export function redirect(ditem, token) {
    let actor = token.actor;
    let hp = actor.system.attributes.hp;
    let options = foundry.utils.deepClone(ditem.calcDamageOptions);
    options.midi.targetUuid = token.document.uuid;
    options.midi.uncannyDodge = Boolean(actor.flags["midi-qol"]?.["uncanny-dodge"]);
    let detail = actor.calculateDamage(foundry.utils.deepClone(ditem.rawDamageDetail), options);
    let total = Math.max(0, detail.filter(row => !["temphp", "healing", "midi-none", "vitality", "maximum"].includes(row.type))
        .reduce((sum, row) => sum + row.value, 0));
    let amount = Math.floor(total);
    let temp = hp.temp ?? 0;
    let tempDamage = Math.min(temp, amount);
    let hpDamage = Math.min(hp.value, amount - tempDamage);
    Object.assign(ditem, {actorUuid: actor.uuid, actorId: actor.id, targetUuid: token.document.uuid, sceneId: token.document.parent.id,
        oldHP: hp.value, oldTempHP: temp, newHP: hp.value - hpDamage, newTempHP: temp - tempDamage, hpDamage, tempDamage,
        totalDamage: total, healingAdjustedTotalDamage: amount, damageDetail: detail, calcDamageOptions: options});
    ditem.damageDetails[ditem.damageSelector] = detail;
}

async function block({trigger, workflow, ditem}) {
    let target = trigger.targetToken;
    if (!target || !workflow.token || !workflow.activity.attack || !workflow.attackRoll || !ditem.isHit ||
        !workflow.hitTargets.has(target) || !ditem.rawDamageDetail?.length || !ditem.calcDamageOptions?.midi ||
        ditem.rawDamageDetail.some(row => ["temphp", "healing", "maximum"].includes(row.type))) return;
    let intercepts = blocked.get(workflow) ?? new Map();
    blocked.set(workflow, intercepts);
    let valid = () => !intercepts.has(target) && workflow.hitTargets.has(target) &&
        ditem.targetUuid === target.document.uuid && ditem.healingAdjustedTotalDamage > 0;
    for (let token of spirits(workflow)) {
        if (!valid()) break;
        if (token !== workflow.token && await request(workflow, token, target, "primalBodyBlock", valid)) intercepts.set(target, token);
    }
    if (intercepts.has(target) && ditem.targetUuid === target.document.uuid) redirect(ditem, intercepts.get(target));
}

registerItemMacros({identifier: "mmmWildBond", name: "Wild Bond",
    death: [{pass: "dead", priority: 50, macro: ({trigger}) => updateChanged(trigger.actor, {[field("diedAt")]: game.time.worldTime})}],
    midi: {actor: [
        {pass: "preTargeting", priority: 50, macro: guard},
        {pass: "targetPreItemRoll", priority: 50, macro: flyby},
        {pass: "rollFinished", priority: 50, macro: finishAction},
        {pass: "preAttackRollConfig", priority: 50, macro: aquatic},
        {pass: "scenePreAttackRollConfig", priority: 500, macro: attack},
        {pass: "sceneApplyDamage", priority: 900, macro: block}
    ]}
});
