import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {ask} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {feetLabel, rangeInFeet, withinFeet} from "../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";

let identifier = "stormOfContamination", cpr = "chris-premades", activityId = "saveStorOfContII";
let title = "Storm of Contamination", contamination = "flags.drakkenheim.contamination";
let casts = new WeakMap();
let escape = value => foundry.utils.escapeHTML(String(value ?? ""));
let banner = (item, stage) => ({feature: identifier, stage, img: item.img});
let level = actor => Math.max(0, Math.min(6, Number(actor.flags.drakkenheim?.contamination) || 0));

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {}, next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig ?? []) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
});

function price(item) {
    let {value, denomination} = item.system.price ?? {};
    return value / CONFIG.DND5E.currencies[denomination]?.conversion;
}

function fragment(item) {
    return item?.system.quantity >= 1 && ["loot", "equipment", "consumable"].includes(item.type) &&
        /\bdelerium\b/i.test(item.name) && /\bfragments?\b/i.test(item.name) &&
        Number.isFinite(price(item)) && price(item) >= 100;
}

function object(token) {
    let actor = token.actor, type = actor.system.details?.type;
    return actor.type === "vehicle" || (actor.type === "npc" &&
        [type?.value, type?.custom].some(name => name?.trim().toLowerCase() === "object"));
}

function present(token) {
    return canvas.ready && token?.actor && !token.destroyed && token.document.parent === canvas.scene &&
        canvas.scene.tokens.get(token.id)?.object === token;
}

function eligible(origin, target, feet) {
    if (!present(target) || !MidiQOL.isTargetable(target) || !(target.actor.system.isCreature || object(target)) ||
        target.actor.statuses.has("coverTotal")) return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(origin, target, {wallsBlock: true, checkCover: true});
    return withinFeet(distance, feet, canvas.scene);
}

function first(workflow, token) {
    let caster = workflow.token;
    return present(caster) && eligible(caster, token, rangeInFeet(workflow.activity.range, 150)) &&
        (caster === token || chrisPremades.utils.tokenUtils.canSee(caster, token));
}

function link(primary, token) {
    return token !== primary && eligible(primary, token, 30);
}

function option(token, index, checked = false) {
    if (!game.user.isGM && !token.isVisible) {
        return {name: token.id, label: "Unseen target " + (index + 1), options: {isChecked: checked}};
    }
    return {name: token.id, label: escape(token.name) + (object(token) ? " · Object" : ""),
        options: {image: token.document.texture?.src, isChecked: checked}};
}

function cancel(reason) {
    ui.notifications.warn(reason);
    return true;
}

async function choose(workflow, cast) {
    let {actor, token, item, targets, activity} = workflow;
    if (!present(token)) return cancel("Place the caster on the active scene first.");
    let material = actor.items.filter(fragment).sort((a, b) => price(a) - price(b))[0];
    if (!material) return cancel("Storm of Contamination requires a Delerium Fragment worth at least 100 GP.");
    let valid = () => !workflow.aborted && present(token) && actor.items.get(material.id) === material && fragment(material);
    let session = {userId: game.user.id, actorName: actor.name, valid, rollMode: "gmroll"};
    let primary;
    if (targets.size === 1) [primary] = targets;
    else {
        let options = canvas.tokens.placeables.filter(t => first(workflow, t));
        if (!options.length) return cancel("There are no visible targets within range.");
        let result = await ask(session, {
            title, reaction: banner(item, "primary"),
            content: `<p>Choose a creature or object you can see within <strong>${feetLabel(rangeInFeet(activity.range, 150))}</strong>.</p>`,
            inputs: [["radio", options.map((t, i) => option(t, i)), {radioName: "primary", displayAsRows: true}]],
            requiredRadio: {name: "primary", buttons: ["true"]}, buttons: "okCancel"
        });
        if (!result?.buttons) return true;
        primary = options.find(t => t.id === result.primary);
    }
    if (!valid() || !first(workflow, primary)) return cancel("The first target must be visible and within range.");
    let checked = new Set(targets), feedback = "";
    while (valid() && first(workflow, primary)) {
        let candidates = canvas.tokens.placeables.filter(t => link(primary, t));
        let rows = candidates.map((t, i) => option(t, i, checked.has(t)));
        let response = await ask(session, {
            title, reaction: banner(item, "branches"), buttons: "okCancel",
            content: `<p>First strike · <strong>${escape(primary.name)}</strong></p>
                <p>${rows.length ? "Each bolt leaps from the first target. Choose up to five within " + feetLabel(30) + ", or leave all unchecked." : "No other targets are within reach. Cast on the first target alone?"}</p>
                <p>Consume one <strong>${escape(material.name)}</strong> (${price(material)} GP). Your Contamination Level will be <strong>${Math.min(6, level(actor) + 1)} / 6</strong>.</p>${feedback}`,
            inputs: rows.length ? [["checkbox", rows, {displayAsRows: true}]] : []
        });
        if (!response?.buttons) return true;
        let selected = candidates.filter(t => response[t.id] === true);
        checked = new Set(selected);
        if (selected.length > 5) {
            feedback = "<p><strong>Too many bolts. Select five or fewer.</strong></p>";
            continue;
        }
        if (!valid() || !first(workflow, primary) || !selected.every(t => link(primary, t))) break;
        let chosen = [primary, ...selected];
        cast.primary = primary;
        cast.targets = chosen;
        cast.material = material;
        workflow.setTargets(new Set(chosen));
        workflow.workflowOptions.ignoreUserTargets = true;
        return;
    }
    return cancel("The targets or fragment changed. Cast again to choose new targets.");
}

function prepare({workflow}) {
    if (workflow.activity.id !== activityId) return;
    if (casts.has(workflow)) return casts.get(workflow).pending;
    let cast = {};
    casts.set(workflow, cast);
    cast.pending = choose(workflow, cast).catch(error => {
        console.warn(title, error);
        return cancel("Storm of Contamination could not confirm its targets. No costs were spent.");
    });
    return cast.pending;
}

Hooks.on("dnd5e.activityConsumption", (activity, {workflow}, message, updates) => {
    if (activity.id !== activityId || activity.item.flags?.[cpr]?.info?.identifier !== identifier) return;
    let cast = casts.get(workflow), actor = activity.actor;
    let material = cast?.material;
    if (!material || cast.charged || workflow.aborted || actor.items.get(material.id) !== material ||
        !fragment(material) || updates.item.some(entry => entry._id === material.id) || updates.delete?.includes(material.id) ||
        workflow.targets.size !== cast.targets.length || !cast.targets.every(t => workflow.targets.has(t)) ||
        !first(workflow, cast.primary) || !cast.targets.slice(1).every(t => link(cast.primary, t))) {
        cancel("Storm of Contamination cancelled. Check the targets and the Delerium Fragment.");
        return false;
    }
    cast.charged = true;
    updates.item.push({_id: material.id, "system.quantity": material.system.quantity - 1});
    updates.actor[contamination] = Math.min(6, level(actor) + 1);
});

async function play(workflow, phase, token, destination, delay = 0, audio = true) {
    if (!globalThis.Sequence || !token) return;
    try {
        let config = key => chrisPremades.utils.itemUtils.getConfig(workflow.item, key);
        if (!config("playAnimation")) return;
        let card = workflow.chatCard;
        let privateOnly = card?.blind || workflow.token.document.hidden || token.document.hidden || destination?.document.hidden;
        let users = privateOnly ? game.users.filter(u => u.isGM).map(u => u.id) :
            card?.whisper?.length ? [...new Set([...card.whisper, game.user.id])] : null;
        if (users?.length === 0) return;
        let sequence = new Sequence(), ready = false;
        let file = config(phase + "File")?.trim(), sound = audio && config(phase + "Sound")?.trim();
        let opacity = Math.clamp(Number(config("opacity")) / 100, 0, 1);
        let volume = Math.clamp(Number(config("volume")) / 100, 0, 1);
        if (file && opacity && (!file.startsWith("jb2a.") || Sequencer.Database.entryExists(file))) {
            let part = sequence.effect().file(file).atLocation(token).opacity(opacity).delay(delay);
            if (destination && token !== destination) {
                part.stretchTo(destination).tint(phase === "primary" ? 0xd1adff : 0x99eaff);
            } else part.scaleToObject(1.7).tint(0xe29cff);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (sound && volume) {
            let part = sequence.sound().file(sound).volume(volume).delay(delay);
            if (users) part.forUsers(users);
            ready = true;
        }
        if (ready) await sequence.play();
    } catch (error) {
        console.warn("Storm of Contamination media unavailable", error);
    }
}

async function strike({workflow}) {
    let cast = casts.get(workflow);
    if (!cast?.charged || workflow.aborted || cast.struck) return;
    cast.struck = true;
    let primary = cast.primary;
    void play(workflow, "pulse", workflow.token);
    void play(workflow, "primary", workflow.token, primary);
    let branches = cast.targets.filter(t => t !== primary && workflow.targets.has(t));
    branches.forEach((t, i) => void play(workflow, "branch", primary, t, 400 + i * 55, i === 0));
    await chrisPremades.utils.genericUtils.updateTargets(workflow.targets);
}

Hooks.on("midi-qol.preCheckSaves", workflow => {
    let cast = casts.get(workflow);
    if (!cast?.charged || workflow.aborted || cast.checking) return;
    cast.checking = true;
    cast.objects = [];
    for (let field of ["hitTargets", "hitTargetsEC"]) {
        let current = workflow[field];
        let objects = [...current].filter(t => object(t) && cast.targets.includes(t));
        if (!objects.length) continue;
        cast.objects.push(...objects);
        workflow[field] = new Set([...current].filter(t => !objects.includes(t)));
    }
    let original = workflow.calculateCoverSaveBonus;
    let own = Object.hasOwn(workflow, "calculateCoverSaveBonus");
    workflow.calculateCoverSaveBonus = function (target, template, ability) {
        return original.call(this, target, target === cast.primary ? template : cast.primary, ability);
    };
    cast.restore = () => {
        if (own) workflow.calculateCoverSaveBonus = original;
        else delete workflow.calculateCoverSaveBonus;
    };
});

Hooks.on("midi-qol.postCheckSaves", workflow => {
    let cast = casts.get(workflow);
    if (!cast?.checking) return;
    cast.checking = false;
    cast.restore();
    let objects = [...new Set(cast.objects)].filter(t => workflow.targets.has(t) && present(t));
    if (!objects.length) return;
    if (!workflow.hitTargets.size && !workflow.hitTargetsEC.size) workflow.saveDisplayFlavor = "Objects automatically fail the Dexterity save.";
    workflow.hitTargets = new Set([...workflow.hitTargets, ...objects]);
    for (let target of objects) {
        workflow.updateSaveFailSets(target, false);
        workflow.saveDisplayData.push({
            target, id: target.id, gmName: escape(target.name), playerName: MidiQOL.getTokenPlayerName(target),
            img: target.actor.img, targetClass: "midi-qol-npc-target", saveClass: "failure",
            saveSymbol: "midi-qol-npc-save-symbol midi-qol-save-symbol fa-xmark",
            rollTotal: "Automatic failure", saveTooltip: "Object · No Dexterity roll"
        });
    }
});

async function resolve({workflow}) {
    let cast = casts.get(workflow);
    if (!cast?.charged || workflow.aborted || cast.resolved) return;
    cast.resolved = true;
    let rolls = workflow.tokenSaves, seen = new Set();
    for (let target of workflow.failedSaves) {
        if (!cast.targets.includes(target) || !workflow.targets.has(target) || workflow.saves.has(target) ||
            !target.actor?.system.isCreature || object(target) || !Number.isFinite(rolls?.[target.document.uuid]?.total)) continue;
        let actor = target.actor;
        if (seen.has(actor.uuid)) continue;
        seen.add(actor.uuid);
        try {
            let old = level(actor);
            if (old < 6) await chrisPremades.utils.genericUtils.update(actor, {[contamination]: old + 1});
            void play(workflow, "pulse", target, undefined, 0, seen.size === 1);
        } catch (error) {
            console.warn(title, error);
            ui.notifications.warn("Check the Contamination Level for " + escape(target.name) + ". The automatic update failed.");
        }
    }
}

registerItemMacros({
    identifier: "mmmStormOfContamination", name: title,
    midi: {item: [
        {pass: "preItemRoll", priority: 10, macro: prepare},
        {pass: "preambleComplete", priority: 50, macro: strike},
        {pass: "savesComplete", priority: 50, macro: resolve}
    ]}
});
