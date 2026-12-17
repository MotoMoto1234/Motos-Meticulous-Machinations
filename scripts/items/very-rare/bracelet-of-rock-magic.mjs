import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {failed, warn} from "../../lib/utilities/activity.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {active, change, remove, state, update} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {identifier, moduleId, wearing} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {buttons} from "../../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";

let feature = "braceletOfRockMagic";
let macro = "mmmVeryRareBraceletOfRockMagic";
let flesh = "utilityBraOfRoMa";
let shape = "StoneShapeRock01";
let ward = "RockMagicWard001";
let casts = new WeakMap();
let rolling = new WeakSet();
let resolved = new WeakSet();

function linked(spell) {
    if (spell?.type !== "spell") return;
    let cast = spell.system.linkedActivity;
    if (identifier(cast?.item) === feature && [flesh, shape].includes(cast.id)) return cast;
}

function blocked(cast) {
    let item = cast.item;
    if (state(item).lead) return "The lead bracelet has lost its magic.";
    if (!wearing(item) || !item.system.magicAvailable) return "Equip and attune the Bracelet of Rock Magic first.";
    let unlocked = item.system.activities.get(flesh).uses.spent >= 3;
    if (cast.id === shape && !unlocked) return "Stone Shape unlocks after the third casting of Flesh to Stone.";
    if (cast.id === flesh && unlocked) return "The bracelet has exhausted its three castings of Flesh to Stone.";
    if (cast.uses.spent >= Number(cast.uses.max)) return "The bracelet has no castings left.";
}

function lead(item) {
    return {name: "Lead Bracelet", "system.attunement": "", "system.attuned": false, "system.rarity": "",
        "system.properties": [...item.system.properties].filter(key => key !== "mgc"),
        effects: item.effects.filter(effect => effect.id !== ward).map(effect => effect.toObject()),
        ["flags." + moduleId + ".lead"]: true};
}

Hooks.on("dnd5e.activityConsumption", (activity, usage, message, updates) => {
    let cast = linked(activity.item);
    if (!cast || !activity.consumption.spellSlot) return;
    let row = updates.item.find(entry => entry._id === cast.item.id);
    let spent = row?.["system.activities." + cast.id]?.uses?.spent;
    let pending = casts.get(usage.workflow);
    let error = blocked(cast);
    if (pending && (usage.workflow.targets.size !== 1 || !usage.workflow.targets.has(pending.token))) return false;
    if (error || spent !== cast.uses.spent + 1) {
        warn(error ?? "Casting from the bracelet requires one of its remaining uses.");
        return false;
    }
    if (cast.id === shape && spent === 13) Object.assign(row, lead(cast.item));
});

Hooks.on("dnd5e.postActivityConsumption", (activity, usage, message, updates) => {
    let cast = linked(activity.item);
    if (!cast || !activity.consumption.spellSlot) return;
    let row = updates.item.find(entry => entry._id === cast.item.id);
    if (row?.["flags." + moduleId + ".lead"]) ui.notifications.info("The bracelet turns to lead. Its magic is spent.");
    if (row?.["system.activities." + flesh]?.uses?.spent === 3)
        ui.notifications.info("The bracelet's third Flesh to Stone cast unlocks Stone Shape.");
});

registerMedkitRule(feature, ["lead"], (item, changes, saved) => {
    if (!saved.lead) return;
    let data = lead(item);
    changes.name = data.name;
    changes.effects = changes.effects?.filter(effect => effect._id !== ward) ?? [];
    Object.assign(changes.system, {attunement: "", attuned: false, rarity: "", properties: data["system.properties"]});
});

async function earthAffinity(workflow, item, token) {
    let actor = token.actor;
    let {type, race} = actor.system.details;
    let ancestry = [chrisPremades.utils.actorUtils.typeOrRace(actor), race?.name ?? race, type?.subtype,
        actor.type === "npc" ? actor.name : ""].join(" ");
    if (/\b(dwar(?:f|ves|ven)|stone[ -]giants?)\b/i.test(ancestry)) return true;
    let gm = game.users.activeGM;
    if (!gm) {
        warn("An active GM is needed to confirm this creature's earth affinity.");
        return;
    }
    let valid = () => !workflow.aborted && workflow.targets.size === 1 && workflow.targets.has(token) && !blocked(item.system.activities.get(flesh));
    let answer = await buttons({userId: gm.id, valid}, item.name,
        `<p>Is <strong>${foundry.utils.escapeHTML(token.name)}</strong> a creature of flesh strongly tied to earth or stone?</p>
        <p>It gains advantage on these saves. A successful initial save turns the spell against the wearer.</p>`,
        [["Earth affinity", "earth"], ["Ordinary target", "ordinary"], ["Cancel cast", "cancel"]],
        {notice: true, reaction: {feature, stage: "affinity", img: item.img}});
    if (answer === "earth" || answer === "ordinary") return answer === "earth";
}

async function prepare({workflow}) {
    let cast = linked(workflow.item);
    if (!cast || workflow.aborted || !workflow.activity.consumption.spellSlot || casts.has(workflow)) return;
    let error = blocked(cast);
    if (error) return warn(error);
    if (cast.id !== flesh) return;
    let token = workflow.targets.first();
    if (!token?.actor || workflow.targets.size !== 1) return warn("Choose one creature for Flesh to Stone.");
    let earth = await earthAffinity(workflow, cast.item, token);
    if (earth === undefined || workflow.aborted || workflow.targets.size !== 1 || !workflow.targets.has(token) || blocked(cast)) return true;
    casts.set(workflow, {item: cast.item, token, earth});
}

function modifier(actor, mode, condition = "true") {
    return chrisPremades.utils.effectUtils.createEffect(actor, {
        name: "Bracelet of Rock Magic · " + (mode === "advantage" ? "Earth affinity" : "Rebound"),
        duration: {seconds: 6}, transfer: false,
        changes: [change("flags.midi-qol." + mode + ".save.con", condition)]
    }, {animate: false});
}

Hooks.on("midi-qol.preCheckSaves", async workflow => {
    let cast = casts.get(workflow);
    if (!cast?.earth || cast.bonus || workflow.aborted || !workflow.targets.has(cast.token)) return;
    cast.bonus = await modifier(cast.token.actor, "advantage", "workflow?.id === " + JSON.stringify(workflow.id));
});

async function clearAdvantage(workflow) {
    let cast = casts.get(workflow);
    let bonus = cast?.bonus;
    if (!bonus) return;
    delete cast.bonus;
    if (bonus.parent.effects.has(bonus.id)) await remove(bonus);
}

Hooks.on("midi-qol.postCheckSaves", clearAdvantage);
Hooks.on("midi-qol.preCleanup", clearAdvantage);

async function save(actor, mode, label) {
    let bonus = mode && await modifier(actor, mode);
    try {
        let [roll] = await actor.rollSavingThrow({ability: "con", target: 15, midiOptions: {isMagicSave: true}},
            {configure: false}, {data: {flavor: "Bracelet of Rock Magic · " + label + " (DC 15)"}}) ?? [];
        if (Number.isFinite(roll?.total)) return roll.total >= 15;
    } finally {
        if (bonus && actor.effects.has(bonus.id)) await remove(bonus);
    }
}

function animation(item) {
    let {itemUtils} = chrisPremades.utils;
    return itemUtils.getConfig(item, "playAnimation") ? itemUtils.getConfig(item, "stoneImpact") : "";
}

async function impact(token, file) {
    try {
        if (!file || !token || !globalThis.Sequence || (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.8).play();
    } catch (error) {
        console.warn("MMM Bracelet of Rock Magic", error);
    }
}

async function petrify(actor, data) {
    return chrisPremades.utils.effectUtils.createEffect(actor, {
        name: "Bracelet of Rock Magic · Petrified", img: data.img, origin: data.source,
        transfer: false, duration: {}, statuses: ["petrified"], changes: []
    }, {animate: false});
}

function automated(spell) {
    let flags = spell.flags;
    if (flags["chris-premades"]?.macros?.midi?.item?.length || flags["midi-qol"]?.onUseMacroName) return true;
    return spell.effects.some(effect => effect.type !== "enchantment" && (
        effect.flags["chris-premades"]?.macros?.combat?.length || (effect.flags.dae?.macroRepeat && effect.flags.dae.macroRepeat !== "none") ||
        effect.changes.some(c => c.key.includes("OverTime") || c.key.startsWith("macro."))
    )) || spell.system.activities.some(a => a.isOverTimeFlag);
}

async function track(workflow, cast, focus) {
    let {item, token, earth} = cast;
    let actor = token.actor;
    let hold = actor.effects.find(e => e.origin === focus.uuid && e.statuses.has("restrained"));
    if (hold?.flags["chris-premades"]?.macros?.combat?.length) return;
    let data = {focus: focus.uuid, earth, successes: 0, failures: 0, file: animation(item)};
    if (hold) {
        let handlers = hold.flags["chris-premades"]?.macros?.effect ?? [];
        await update(hold, {["flags." + moduleId + ".rockSave"]: data, "flags.chris-premades.macros.combat": [macro],
            "flags.dnd5e.dependentOn": focus.uuid, "flags.chris-premades.macros.effect": [...new Set([...handlers, macro])]});
    } else {
        hold = await chrisPremades.utils.effectUtils.createEffect(actor, {
            name: "Flesh to Stone", img: item.img, origin: focus.uuid, transfer: false, statuses: ["restrained"],
            flags: {[moduleId]: {rockSave: data}, "chris-premades": {macros: {combat: [macro], effect: [macro]}}}
        }, {animate: false, parentEntity: focus});
    }
    if (!hold) return;
    if (!active(focus, workflow.actor)) {
        if (active(hold, actor)) await remove(hold);
        return;
    }
    let handlers = focus.flags["chris-premades"]?.macros?.effect ?? [];
    await update(focus, {
        ["flags." + moduleId + ".rockTarget"]: {actor: actor.uuid, hold: hold.uuid, img: item.img, source: item.uuid, file: data.file},
        "flags.chris-premades.macros.effect": [...new Set([...handlers, macro])]
    });
}

async function finish({workflow}) {
    let cast = casts.get(workflow);
    if (!cast) return;
    await clearAdvantage(workflow);
    casts.delete(workflow);
    let {item, token, earth} = cast;
    if (workflow.aborted || workflow.targets.size !== 1 || !workflow.targets.has(token)) return;
    let id = workflow.chatCard?.getFlag("dnd5e", "use.concentrationId");
    let focus = id ? workflow.actor.effects.get(id) : chrisPremades.utils.effectUtils.getConcentrationEffect(workflow.actor, workflow.item);
    if (workflow.saves?.has(token)) {
        if (focus) await workflow.actor.endConcentration(focus);
        if (!earth) return;
        await update(item, {"system.attuned": false});
        ui.notifications.warn("The curse breaks your attunement. Flesh to Stone rebounds on you!");
        if (await save(workflow.actor, "disadvantage", "Curse rebound") === false) {
            await petrify(workflow.actor, {img: item.img, source: item.uuid});
            void impact(workflow.token, animation(item));
        }
    } else if (focus && failed(workflow).includes(token) && !automated(workflow.item)) {
        await track(workflow, cast, focus);
    }
}

async function repeat({trigger}) {
    let hold = trigger.entity;
    let data = state(hold).rockSave;
    let turn = [game.combat?.id, trigger.previousRound, trigger.previousTurn].join("/");
    if (!data || data.turn === turn || data.failures >= 3 || data.successes >= 3 || rolling.has(hold) || !active(hold, hold.parent)) return;
    rolling.add(hold);
    try {
        let focus = await fromUuid(data.focus);
        if (!focus?.active || state(focus).rockTarget?.hold !== hold.uuid) return;
        let success = await save(hold.parent, data.earth && "advantage", "Flesh to Stone");
        if (success === undefined || !active(hold, hold.parent) || !active(focus, focus.parent)) return;
        let next = {...data, turn};
        next[success ? "successes" : "failures"]++;
        if (next.successes === 3) {
            await focus.parent.endConcentration(focus);
            return;
        }
        let stone = next.failures === 3;
        let progress = stone ? "Petrified" : next.successes + " saves, " + next.failures + " failures";
        let changes = {["flags." + moduleId + ".rockSave"]: next, name: "Flesh to Stone · " + progress};
        if (stone) changes.statuses = ["petrified"];
        await update(hold, changes);
        if (stone && active(focus, focus.parent)) {
            await update(focus, {["flags." + moduleId + ".rockTarget.stone"]: true});
            void impact(trigger.token, data.file);
        }
    } finally {
        rolling.delete(hold);
    }
}

async function ended({trigger}) {
    let focus = trigger.entity;
    let link = state(focus).rockSave;
    if (link) {
        let source = await fromUuid(link.focus);
        if (source?.active && state(source).rockTarget?.hold === focus.uuid)
            await source.parent.endConcentration(source);
        return;
    }
    let target = state(focus).rockTarget;
    if (!target || resolved.has(focus)) return;
    resolved.add(focus);
    if (trigger.options?.["expiry-reason"] !== "times-up:expired") return;
    let actor = await fromUuid(target.actor);
    if (!actor) return;
    await petrify(actor, target);
    if (!target.stone) void impact(chrisPremades.utils.actorUtils.getFirstToken(actor), target.file);
}

registerItemMacros({
    identifier: macro, name: "Bracelet of Rock Magic",
    midi: {actor: [
        {pass: "preItemRoll", priority: 50, macro: prepare},
        {pass: "rollFinished", priority: 50, macro: finish}
    ]},
    combat: [{pass: "turnEnd", priority: 50, macro: repeat}],
    effect: [{pass: "deleted", priority: 50, macro: ended}]
});
