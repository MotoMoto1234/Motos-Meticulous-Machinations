import {withinFeet, feetLabel} from "../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {workflowDamageReaction} from "../../lib/utilities/damage.mjs?mmm=c2c558221e75cd487e16";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

import {ask, buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let packItem = "Compendium." + mod + ".machinations-items.Item.PAUdZuIrBT1RKRwf";
let state = doc => doc?.flags?.[mod]?.kernels;
let kind = effect => effect?.flags?.[mod]?.kernelEffect;
let active = effect => effect?.parent?.effects?.get(effect.id) === effect && !effect.disabled && !effect.isSuppressed;
let held = item => state(item) && item.actor?.items.get(item.id) === item && item.system.quantity > 0;
let remaining = activity => Number(activity?.uses.max || 0) - Number(activity?.uses.spent || 0);
let busy = new Set(), processed = new WeakMap(), socket;
let menus = new WeakSet(), finished = new WeakSet();
let waking = new WeakSet();

let cloudRoute = "mmmUncommonTossableKernels";
let exposing = new Set();

async function placeYellowGas(workflow) {
    let {actor, item, template} = workflow;
    if (template.flags?.[mod]?.cloudArea) return;
    let {genericUtils, effectUtils} = chrisPremades.utils;
    let {seconds, exposure, packItem} = item.flags[mod].cloud;
    let lifetime = template.flags?.dnd5e?.dependentOn;
    let timer;
    try {
        if (!lifetime) {
            timer = await effectUtils.createEffect(actor, {
                name: item.name, img: item.img, origin: item.uuid, transfer: false, duration: {seconds},
                flags: {dae: {stackable: "multi"}, [mod]: {cloudTemplate: template.uuid}}
            }, {animate: false});
            if (!timer) throw new Error("Could not start the Tossable Kernels timer.");
            lifetime = timer.uuid;
        }
        let routes = template.flags?.["chris-premades"]?.macros?.template ?? [];
        await genericUtils.update(template, {
            ["flags." + mod + ".cloudArea"]: {actor: actor.uuid, item: item.uuid, packItem, exposure, lifetime},
            "flags.dnd5e.dependentOn": lifetime,
            "flags.chris-premades.template.name": item.name + " " + template.id,
            "flags.chris-premades.template.visibility.obscured": true,
            "flags.chris-premades.macros.template": [...new Set([...routes, cloudRoute])]
        });
    } catch (error) {
        if (timer) await genericUtils.remove(timer);
        if (template.parent.templates.has(template.id)) await genericUtils.remove(template);
        throw error;
    }
}

async function breatheYellowGas({trigger: {entity: template, token}}) {
    let area = template.flags?.[mod]?.cloudArea;
    if (!area || !token?.actor || !template.parent.templates.has(template.id)) return;
    if (token.actor.system.traits?.ci?.value?.has("poisoned")) return;
    let combat = game.combat;
    let stamp = combat?.started && (!combat.scene || combat.scene.id === template.parent.id)
        ? [combat.id, combat.round, combat.turn].join(".") : token.document.movement?.id;
    let key = [template.uuid, token.id, "start", stamp].join("/");
    if (exposing.has(key) || (stamp && area.seen?.[token.id]?.start === stamp)) return;
    exposing.add(key);
    try {
        let source = await fromUuid(area.item) ?? await fromUuid(area.packItem);
        let activity = source?.system.activities.get(area.exposure);
        let timer = await fromUuid(area.lifetime);
        if (!activity || !timer?.active || timer.parent?.uuid !== area.actor || !timer.parent.effects.has(timer.id) ||
            !template.parent.templates.has(template.id)) return;
        let data = activity.toObject();
        data.target = {override: true, prompt: false, affects: {type: "creature", count: "1"}};
        let result = await chrisPremades.utils.workflowUtils.syntheticActivityDataRoll(data, source, timer.parent, [token]);
        if (result && !result.aborted && stamp && template.parent.templates.has(template.id)) {
            await chrisPremades.utils.genericUtils.update(template, {["flags." + mod + ".cloudArea.seen." + token.id + ".start"]: stamp});
        }
    } finally {
        exposing.delete(key);
    }
}

async function endYellowGas({trigger: {entity: template}}) {
    let lifetime = template.flags?.[mod]?.cloudArea?.lifetime;
    let timer = lifetime && await fromUuid(lifetime);
    if (timer?.flags?.[mod]?.cloudTemplate === template.uuid && timer.parent.effects.has(timer.id)) {
        await chrisPremades.utils.genericUtils.remove(timer);
    }
}

function summary(item) {
    return state(item).colors.map(id => item.system.activities.get(id)).filter(a => remaining(a) > 0)
        .map(a => [a.name + " (" + remaining(a) + ")", a.id]);
}

async function stock(item) {
    let config = state(item);
    let count = config.count;
    if (!count) {
        count = (await new Roll("2d4").evaluate()).total;
        let quantity = item.system.quantity;
        let reserve;
        try {
            if (quantity > 1) {
                let data = item.toObject();
                delete data._id;
                data.system.quantity = quantity - 1;
                [reserve] = await item.actor.createEmbeddedDocuments("Item", [data]);
                if (!reserve) return false;
            }
            if (!held(item) || item.system.quantity !== quantity || !await item.update({
                ["flags." + mod + ".kernels.count"]:count, "system.quantity":1
            })) throw new Error("Pouch inventory changed while opening.");
        } catch (error) {
            if (reserve) await reserve.delete();
            throw error;
        }
    }
    let colors = config.colors.map(id => item.system.activities.get(id));
    let valid = () => held(item) && !state(item).opened && state(item).count === count;
    let session = {userId:game.user.id, valid};
    let title = "Velvet Kernel Pouch";
    let content = "<p>The pouch holds <strong>" + count + " kernels</strong>. Roll one d8 for each kernel or choose the mix.</p>";
    let mode = game.user.isGM ? await buttons(session, title, content,
        [["Roll the colors","roll"],["Choose the colors","choose"],["Close","cancel"]]) : "roll";
    if (!valid() || !["roll","choose"].includes(mode)) return false;
    let counts = colors.map(() => 0);
    if (mode === "choose") {
        let fields = colors.map(a => ({name:a.id, label:a.name}));
        let answer = await ask(session, {title, content:"<p>Distribute all " + count + " kernels. Leave unused colors blank.</p>",
            inputs:[["number",fields]], buttons:"okCancel"});
        if (!answer?.buttons || !valid()) return false;
        counts = colors.map(a => Number(answer[a.id] || 0));
        if (counts.some(n => !Number.isInteger(n) || n < 0) || counts.reduce((a,b) => a + b, 0) !== count) {
            ui.notifications.warn("Enter a total of " + count + " kernels. The pouch keeps its rolled size.");
            return false;
        }
    } else {
        for (let i = 0; i < count; i++) counts[(await new Roll("1d8").evaluate()).total - 1]++;
    }
    if (!valid()) return false;
    let patch = {["flags." + mod + ".kernels.opened"]:true};
    colors.forEach((a,i) => {patch["system.activities." + a.id + ".uses.max"] = String(counts[i]);});
    return !!await item.update(patch);
}

function withinThrow(token, template) {
    if (!token || !template || token.parent !== template.parent) return false;
    let scene = token.parent;
    let unit = String(scene.grid.units || "ft").toLowerCase().trim().replace(/\.$/, "");
    let distance = scene.grid.measurePath([token.getCenterPoint(), {x:template.x,y:template.y}]).distance;
    return dnd5e.utils.convertLength(distance, ({feet:"ft",foot:"ft",meters:"m",metres:"m"})[unit] ?? unit, "ft") <= 20;
}

async function transact(sender, uuid, id, tokenUuid, templateUuid) {
    let user = game.users.get(sender), gm = game.users.activeGM;
    if (!user || (gm && gm.id !== game.user.id) || busy.has(uuid)) return false;
    busy.add(uuid);
    try {
        let item = await fromUuid(uuid);
        if (!held(item) || !item.isOwner || !item.actor.testUserPermission(user,"OWNER")) return false;
        let config = state(item);
        if (id === config.open) return !config.opened && await stock(item);
        if (!config.opened || !config.colors.includes(id)) return false;
        let [source, template] = await Promise.all([fromUuid(tokenUuid), fromUuid(templateUuid)]);
        let a = item.system.activities.get(id);
        if (source?.actor !== item.actor || !withinThrow(source, template)) return false;
        let throws = config.throws ?? [];
        if (remaining(a) < 1 || throws.includes(templateUuid)) return false;
        return !!await item.update({["system.activities." + id + ".uses.spent"]:a.uses.spent + 1,
            ["flags." + mod + ".kernels.throws"]:[...throws, templateUuid]});
    } finally {
        busy.delete(uuid);
    }
}
function request(...args) {
    let item = fromUuidSync(args[0]);
    let host = game.users.activeGM?.id ?? chrisPremades.utils.socketUtils.firstOwner(item.actor,true);
    return host && host !== game.user.id ? socket.executeAsUser("mmmKernelPouch", host, ...args) : transact(game.user.id, ...args);
}

async function pouch(w) {
    if (menus.has(w)) return true;
    menus.add(w);
    let item = w.actor.items.get(w.item.id);
    if (!held(item)) return true;
    if (!state(item).opened) {
        if (await request(item.uuid, state(item).open)) ui.notifications.info("The pouch is open. Use it to select a kernel.");
        return true;
    }
    let choices = summary(item);
    if (!choices.length) {ui.notifications.info("The kernel pouch is empty."); return true;}
    let valid = () => !w.aborted && held(item);
    let id = await buttons(promptSession(w.actor, valid), "Throw a Kernel",
        `<p>Choose a kernel from the velvet pouch, then place its burst within ${feetLabel(20)}.</p>`, [...choices, ["Cancel","cancel"]]);
    let a = item.system.activities.get(id);
    if (valid() && choices.some(([,value]) => value === id) && remaining(a) > 0) await MidiQOL.completeActivityUse(a);
    return true;
}

async function finishThrow(w) {
    if (w.aborted || !w.template || !await processed.get(w) || finished.has(w)) return;
    finished.add(w);
    if (w.activity.id === state(w.item).colors[1]) await placeYellowGas(w);
    else await chrisPremades.utils.genericUtils.remove(w.template);
}

function checkThrow(w) {
    let item = w.actor.items.get(w.item.id);
    if (held(item) && state(item).opened && state(item).colors.includes(w.activity.id) && remaining(item.system.activities.get(w.activity.id)) > 0) return;
    ui.notifications.warn("That color is unavailable in this pouch.");
    return true;
}

async function commitThrow(w) {
    if (w.aborted) return;
    if (!processed.has(w)) {
        let possible = w.token?.document && withinThrow(w.token.document, w.template);
        processed.set(w, possible ? request(w.item.uuid, w.activity.id, w.token.document.uuid, w.template.uuid) : false);
    }
    try {
        if (await processed.get(w)) return;
    } catch (error) {
        console.error("Tossable Kernels", error);
    }
    w.aborted = true;
    ui.notifications.warn(`The throw could not be completed. Check the remaining color and place the burst within ${feetLabel(20)}.`);
    if (w.template?.isOwner) await w.template.delete();
}

async function offerWake(effect) {
    if (!active(effect) || kind(effect) !== "sleep") return;
    await ChatMessage.create({speaker:ChatMessage.getSpeaker({actor:effect.parent}), content:
        '<button type="button" data-mmm-kernel-wake>Wake sleeper · Action</button>', flags:{[mod]:{wakeSleeper:effect.uuid}}});
}
function inReach(source, sleeper) {
    if (!source || !sleeper || source.actor === sleeper.actor || source.document.parent !== sleeper.document.parent) return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(source,sleeper,{wallsBlock:true});
    return withinFeet(distance, 5);
}
async function startWake(uuid) {
    let effect = await fromUuid(uuid);
    if (!active(effect) || kind(effect) !== "sleep") return ui.notifications.info("The sleeper has already woken.");
    let [source] = canvas.tokens.controlled;
    let sleeper = effect.parent.getActiveTokens().find(t => inReach(source,t));
    if (canvas.tokens.controlled.length !== 1 || !source?.actor?.isOwner || !sleeper) return ui.notifications.warn("Select one helper within reach of the sleeper.");
    let item = await fromUuid(packItem);
    let a = item.system.activities.get(state(item).wake).toObject();
    a.flags = {[mod]:{wakeSleeper:uuid}};
    await chrisPremades.utils.workflowUtils.syntheticActivityDataRoll(a,item,source.actor,[sleeper]);
}
async function wake(w) {
    let uuid = w.activity.flags?.[mod]?.wakeSleeper;
    if (w.aborted || !uuid || w.targets.size !== 1) return;
    let effect = await fromUuid(uuid), target = w.targets.first();
    if (active(effect) && kind(effect) === "sleep" && target.actor === effect.parent && inReach(w.token,target)) {
        await wakeFromPollen(effect);
    }
}

function turnKey() {
    let combat = game.combat;
    return combat?.started ? [combat.id, combat.round, combat.turn].join(".") : null;
}
async function confusionTurn(effect) {
    let turn = turnKey();
    if (!turn || !active(effect) || kind(effect) !== "confusion" || effect.flags[mod].turn === turn || busy.has(effect.uuid)) return;
    busy.add(effect.uuid);
    try {
        let table = await fromUuid("Compendium.dnd5e.tables24.RollTable.phbsplConfusionB");
        let draw = await table.draw({displayChat:false, recursive:true});
        if (!active(effect)) return;
        await effect.update({["flags." + mod + ".turn"]:turn,["flags." + mod + ".behavior"]:draw.roll.total});
        await table.toMessage(draw.results, {roll:draw.roll, messageData:{speaker:ChatMessage.getSpeaker({actor:effect.parent})}});
    } finally {busy.delete(effect.uuid);}
}
function restrictAction(w,e) {
    if (!active(e) || e.parent !== w.actor || w.aborted) return;
    let type = w.activity.activation.type, attack = w.activity.hasAttack;
    let behavior = e.flags[mod].turn === turnKey() ? e.flags[mod].behavior : undefined;
    let blocked = false;
    switch (kind(e)) {
        case "peace": blocked = attack; break;
        case "gas": blocked = ["action","bonus"].includes(type) && w.actor.statuses.has("poisoned"); break;
        case "confusion":
            blocked = type === "bonus" || type?.startsWith("reaction") || (type === "action" &&
                (behavior <= 6 || ([7,8].includes(behavior) && (!attack || w.activity.attack?.type?.value !== "melee"))));
            break;
    }
    if (blocked) {ui.notifications.warn(e.name + " prevents this activity."); return true;}
}

function confusedMelee(w,e) {
    let data = e.flags[mod];
    return !w.aborted && active(e) && e.parent === w.actor && kind(e) === "confusion" && data.turn === turnKey() &&
        [7,8].includes(data.behavior) && w.activity.hasAttack && w.activity.attack?.type?.value === "melee";
}
async function confusedTarget(w,e) {
    if (!confusedMelee(w,e)) return;
    let data = e.flags[mod];
    if (data.attacked === data.turn || !w.token) {w.aborted = true; return;}
    let candidates = canvas.tokens.placeables.filter(t => {
        if (t === w.token || !t.actor || t.actor.type === "vehicle" || t.actor.system.details?.type?.value === "object") return false;
        let range = w.activity.range;
        if (!(range?.reach || range?.value || range?.units === "touch")) return inReach(w.token,t);
        return MidiQOL.checkActivityRange(w.activity,w.token,new Set([t]),false).result === "normal";
    });
    if (!candidates.length) {ui.notifications.info("Confusion: no creature is within reach."); w.aborted = true; return;}
    let target = candidates.find(t => t.document.uuid === data.randomTarget && data.targetTurn === data.turn);
    if (!target) {
        let index = candidates.length === 1 ? 0 : (await new Roll("1d" + candidates.length).evaluate()).total - 1;
        target = candidates[index];
        await chrisPremades.utils.genericUtils.update(e,{["flags." + mod + ".randomTarget"]:target.document.uuid,
            ["flags." + mod + ".targetTurn"]:data.turn});
    }
    game.user.updateTokenTargets([target.id]);
    w.setTargets(new Set([target]));
}
async function confusedAttack(w,e) {
    if (confusedMelee(w,e) && w.attackRoll) await chrisPremades.utils.genericUtils.update(e,{["flags." + mod + ".attacked"]:turnKey()});
}

function migrate(item, changes) {
    let next = changes.flags?.[mod]?.kernels, previous = item.flags?.["chris-premades"]?.info;
    if (!item.actor || !Array.isArray(next?.colors) || !changes.system?.activities || previous?.identifier !== "tossableKernels" ||
        changes.flags?.["chris-premades"]?.info?.identifier !== previous.identifier) return;
    let old = state(item);
    next.opened = old?.opened ?? !item.system.activities.has(next.open);
    if (old?.count) next.count = old.count;
    if (old?.throws) next.throws = old.throws;
    changes.system.quantity = item.system.quantity;
    for (let id of next.colors) {
        let before = item.system.activities.get(id), after = changes.system.activities[id];
        if (!after) continue;
        after.uses = {...after.uses, max:String(before?.uses.max || 0), spent:before?.uses.spent ?? 0};
    }
}
Hooks.on("preUpdateItem", migrate);
Hooks.on("renderChatMessageHTML", (message, html) => {
    let uuid = message.flags[mod]?.wakeSleeper;
    if (uuid) html.querySelector("[data-mmm-kernel-wake]")?.addEventListener("click", () => startWake(uuid));
});
Hooks.once("socketlib.ready", () => {
    socket = socketlib.registerModule(mod);
    socket.register("mmmKernelPouch", function(...args) {return transact(this.socketdata?.userId,...args);});
});
Hooks.once("ready", () => {
    let module = game.modules.get(mod);
    module.api = {...module.api, kernels:{pouch, checkThrow, commitThrow, finishThrow, offerWake, wake, confusionTurn, restrictAction,
        confusedTarget, confusedAttack}};
});

function pollenSleeper(effect) {
    return kind(effect) === "sleep" && active(effect);
}

async function wakeFromPollen(effect) {
    if (!active(effect) || waking.has(effect)) return;
    waking.add(effect);
    try {
        await chrisPremades.utils.genericUtils.remove(effect);
    } finally {
        waking.delete(effect);
    }
}

let wakeSleepers = workflowDamageReaction("tossableKernels", pollenSleeper, null, wakeFromPollen);

async function onCheckthrow({workflow}) {
    return await checkThrow(workflow);
}

async function onCommitthrow({workflow}) {
    return await commitThrow(workflow);
}

async function onFinishthrow({workflow}) {
    return await finishThrow(workflow);
}

async function onPouch({workflow}) {
    return await pouch(workflow);
}

async function onWake({workflow}) {
    return await wake(workflow);
}

async function onOfferwake({trigger}) {
    return await offerWake(trigger.entity);
}

async function onRestrictaction({workflow, trigger}) {
    return await restrictAction(workflow, trigger.entity);
}

async function onConfusionturn({trigger}) {
    return await confusionTurn(trigger.entity);
}

async function onConfusedtarget({workflow, trigger}) {
    return await confusedTarget(workflow, trigger.entity);
}

async function onConfusedattack({workflow, trigger}) {
    return await confusedAttack(workflow, trigger.entity);
}

registerItemMacros({
    identifier: cloudRoute,
    name: "Tossable Kernels",
    template: [
        {pass: "turnStart", priority: 50, macro: breatheYellowGas},
        {pass: "deleted", priority: 50, macro: endYellowGas}
    ],
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onCheckthrow, activities: ["mmmRoundBlack", "mmmOvalYellow", "mmmTeardropBrown", "mmmTeardropOrange", "mmmRoundRed", "mmmOvalRusset", "mmmHeartGreen", "mmmTeardropPurple"]},
            {pass: "preambleComplete", priority: 50, macro: onCommitthrow, activities: ["mmmRoundBlack", "mmmOvalYellow", "mmmTeardropBrown", "mmmTeardropOrange", "mmmRoundRed", "mmmOvalRusset", "mmmHeartGreen", "mmmTeardropPurple"]},
            {pass: "rollFinished", priority: 50, macro: onFinishthrow, activities: ["mmmRoundBlack", "mmmOvalYellow", "mmmTeardropBrown", "mmmTeardropOrange", "mmmRoundRed", "mmmOvalRusset", "mmmHeartGreen", "mmmTeardropPurple"]},
            {pass: "preItemRoll", priority: 50, macro: onPouch, activities: ["mmmOpenPouchOrThrowAKernel"]},
            {pass: "rollFinished", priority: 50, macro: onWake, activities: ["mmmWakeSleeper"]}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonTossableKernelsKernelPollenSleepEffect",
    name: "Tossable Kernels",
    midi: {actor: [{pass: "targetApplyDamage", priority: 50, macro: ({workflow, ditem, trigger}) => {
        for (let effect of trigger.token.actor.effects.filter(pollenSleeper)) wakeSleepers(workflow, ditem, effect);
    }}]},
    effect: [
        {pass: "created", priority: 50, macro: onOfferwake}
    ]
});

registerItemMacros({
    identifier: "mmmUncommonTossableKernelsPacifyingKernelMistEffect",
    name: "Tossable Kernels",
    midi: {
        actor: [
            {pass: "preItemRoll", priority: 50, macro: onRestrictaction}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonTossableKernelsBefuddlingKernelSporesEffect",
    name: "Tossable Kernels",
    midi: {
        actor: [
            {pass: "preItemRoll", priority: 50, macro: onRestrictaction},
            {pass: "preambleComplete", priority: 50, macro: onConfusedtarget},
            {pass: "attackRollComplete", priority: 50, macro: onConfusedattack}
        ]
    },
    combat: [
        {pass: "turnStart", priority: 50, macro: onConfusionturn}
    ]
});

registerItemMacros({
    identifier: "mmmUncommonTossableKernelsNauseatingKernelGasEffect",
    name: "Tossable Kernels",
    midi: {
        actor: [
            {pass: "preItemRoll", priority: 50, macro: onRestrictaction}
        ]
    }
});
