import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {damagedAmmunitionTarget, finishAmmunitionRiders, queueAmmunitionRider} from "../shared/selected-ammunition.mjs?mmm=4f20b322f76d35425579";
import {utility} from "../../lib/utilities/activity.mjs?mmm=4f20b322f76d35425579";
import {confirmed} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";
let cpr = "chris-premades";
let rune = "icons/magic/symbols/rune-sigil-rough-white-teal.webp";
let opening = new WeakSet();
let properties = [
    ["banishment", "Banishment", "fa-moon", "#cabaff", "DC 15 CHA · 1 minute · No concentration"],
    ["fulguration", "Fulguration", "fa-bolt", "#8ad9ff", "2d8 lightning · 10 ft burst · DC 15 CON or 1d8 thunder"],
    ["stunning", "Stunning", "fa-sun", "#ffd48c", "1d10 force · Stunned until your next turn ends"],
    ["tracking", "Tracking", "fa-compass", "#78e3cd", "Glowing rune · Sense direction for 24 hours"]
];

function panel(title, subtitle, body) {
    return `<section class="mmm-althemone">
        <header><small>✦ &nbsp; ALTHEMONE &nbsp; ✦</small>
        <h2>${foundry.utils.escapeHTML(title)}</h2><div>${subtitle}</div></header>${body}</section>`;
}

function display(title, content) {
    return new foundry.applications.api.DialogV2({
        window: {title, icon: "fa-solid fa-compass"}, position: {width: 470}, modal: false, content,
        buttons: [{action: "dismiss", label: "Dismiss", default: true}]
    }).render({force: true});
}

function rows(counts, manual) {
    return properties.map(([key, name, icon, color, rule], index) => {
        if (counts && !counts[index]) return "";
        let quantity = counts ? `<strong>× ${counts[index]}</strong>` : "";
        if (manual) quantity = `<input type="number" name="${key}" aria-label="${name}" min="0" max="8" step="1" value="0">`;
        return `<label style="--sigil:${color}"><i class="fa-solid ${icon}"></i>
            <span><b>${name}</b><br><small>${rule}</small></span>${quantity}</label>`;
    }).join("");
}

function validMix(counts) {
    let n = counts.reduce((sum, count) => sum + count, 0);
    return counts.every(count => Number.isInteger(count) && count >= 0) && n >= 5 && n <= 8;
}

async function choosePouch(item) {
    let gm = game.user.isGM;
    let read = root => properties.map(([key]) => root.querySelector(`input[name="${key}"]`).valueAsNumber);
    let buttons = [{action: "random", label: "Roll Pouch", icon: "fa-solid fa-dice-d4", default: !gm}];
    if (gm) buttons.push({action: "manual", label: "Use Mix", icon: "fa-solid fa-scale-balanced",
        callback: (event, button) => read(button.form)});
    buttons.push({action: "cancel", label: "Cancel"});
    let content = panel(item.name, "+2 attack &amp; damage &nbsp; · &nbsp; Misses return",
        rows(null, gm) + `<footer>Roll 1d4 + 4 rounds, then 1d4 for each property.
        ${gm ? "<div>Or choose 5–8 rounds &nbsp; <strong data-total></strong></div>" : ""}</footer>`);
    let choice = await foundry.applications.api.DialogV2.wait({
        window: {title: "Open Pouch", icon: "fa-solid fa-sack"}, position: {width: 490}, modal: false, content, buttons,
        render: (event, dialog) => {
            if (!gm) return;
            let root = dialog.element;
            let update = () => {
                let counts = read(root);
                let total = counts.reduce((n, value) => n + (value || 0), 0);
                root.querySelector("[data-total]").textContent = total + " / 8";
                root.querySelector(`[data-action="manual"]`).disabled = !validMix(counts);
            };
            root.querySelector(".mmm-althemone").addEventListener("input", update);
            update();
        }
    });
    if (choice === "random") {
        let quantity = await new Roll("1d4 + 4").evaluate();
        let dice = await new Roll(quantity.total + "d4").evaluate();
        choice = properties.map((_, i) => dice.dice[0].results.filter(die => die.result === i + 1).length);
    } else if (!gm) return;
    if (Array.isArray(choice) && choice.length === properties.length && validMix(choice)) return choice;
}

function stack(pouch, container, index, quantity) {
    let [key, name] = properties[index];
    let data = pouch.flags[mod].althemone;
    let {config, customConfig} = pouch.flags[cpr];
    let activity = data[key];
    let base = {};
    if (key === "fulguration") base = {number: 2, denomination: 8, types: ["lightning"]};
    if (key === "stunning") base = {number: 1, denomination: 10, types: ["force"]};
    return {
        _id: foundry.utils.randomID(), type: "consumable", name: data.label + " of Althemone · " + name, img: data.img,
        system: {
            container, quantity, type: {value: "ammo", subtype: data.subtype}, rarity: "veryRare", identified: true,
            source: {rules: "2014"}, properties: ["mgc", "ret"], magicalBonus: 2, uses: {spent: 0, autoDestroy: false},
            damage: {base, replace: false}, activities: activity ? {[activity._id]: foundry.utils.deepClone(activity)} : {}
        },
        flags: {
            [mod]: {althemone: {property: key, save: activity?._id}},
            [cpr]: foundry.utils.deepClone({config, customConfig}),
            "midi-qol": {onUseMacroName: data.onUseMacroName}, autoanimations: {isEnabled: false}
        }
    };
}

async function openPouch({workflow}) {
    let actor = workflow.actor;
    let item = actor.items.get(workflow.item.id);
    if (workflow.aborted || !item?.isOwner || !item.flags[mod]?.althemone?.subtype || opening.has(item)) return true;
    let quantity = item.system.quantity;
    if (!(quantity > 0)) return true;
    let available = () => actor.items.get(item.id) === item && item.system.quantity === quantity && item.isOwner;
    opening.add(item);
    try {
        let counts = await choosePouch(item);
        if (!counts || !available() || workflow.aborted) return true;
        let id = foundry.utils.randomID();
        let container = {_id: id, type: "container", name: item.name + " · Pouch", img: item.img,
            system: {capacity: {count: 8}, container: item.system.container ?? null, source: {rules: "2014"}}};
        let grants = [container];
        counts.forEach((count, index) => {
            if (count) grants.push(stack(item, id, index, count));
        });
        let ids = grants.map(doc => doc._id);
        try {
            await chrisPremades.utils.genericUtils.createEmbeddedDocuments(actor, "Item", grants, {keepId: true});
            if (!available() || workflow.aborted || !ids.every(key => actor.items.has(key))) throw new Error("Pouch contents changed.");
            if (quantity === 1) await item.delete();
            else await item.update({"system.quantity": quantity - 1});
            if (available()) throw new Error("Could not spend the sealed pouch.");
        } catch (error) {
            let partial = ids.filter(key => actor.items.has(key));
            if (partial.length) await actor.deleteEmbeddedDocuments("Item", partial);
            throw error;
        }
        let total = counts.reduce((n, count) => n + count, 0);
        await display(item.name, panel("Pouch opened", total + " rounds · Select a property when attacking", rows(counts)));
    } catch (error) {
        console.error("Althemone pouch", error);
        ui.notifications.error("Althemone could not finish opening the pouch. Check the inventory.");
    } finally {
        opening.delete(item);
    }
    return true;
}

async function locate({workflow}) {
    let data = workflow.item.flags[mod]?.tracking;
    if (workflow.aborted || !data || data.shooter !== workflow.actor.uuid) return true;
    let token = workflow.token;
    let target = await fromUuid(data.token);
    let mark = await fromUuid(data.mark);
    if (!target || !token || target.parent?.id !== token.document.parent?.id || !target.object) {
        ui.notifications.info("Ask the GM for the bearing when the tokens are on different maps.");
        return true;
    }
    if (!mark || mark.disabled || mark.isSuppressed || (mark.duration?.remaining ?? 1) <= 0 || mark.parent?.uuid !== target.actor?.uuid) {
        ui.notifications.info("The tracking rune is no longer active.");
        return true;
    }
    let dx = target.object.center.x - token.center.x;
    let dy = target.object.center.y - token.center.y;
    let angle = (Math.atan2(dx, -dy) * 180 / Math.PI + 360) % 360;
    let bearing = ["North", "Northeast", "East", "Southeast", "South", "Southwest", "West", "Northwest"][Math.round(angle / 45) % 8];
    let compass = dx || dy ? `<div class="mmm-bearing"><i class="fa-solid fa-arrow-up-long" style="transform:rotate(${angle}deg)"></i></div>` : "";
    await display("Locate Marked Creature", panel(data.name, compass ? bearing : "At your position", compass));
    return true;
}

for (let [identifier, name, macro] of [
    ["mmmAlthemonePouch", "Open Pouch", openPouch], ["mmmAlthemoneLocate", "Locate Marked Creature", locate]
]) registerItemMacros({identifier, name, midi: {item: [{pass: "preItemRoll", priority: 50, macro}]}});

async function animate(ammo, target, key, mark) {
    let {itemUtils} = chrisPremades.utils;
    if (!globalThis.Sequence || !itemUtils.getConfig(ammo, "playAnimation")) return;
    let path = itemUtils.getConfig(ammo, key + "Animation");
    if (!path?.trim()) return;
    let file = animationSource(path) ?? (mark ? rune : null);
    if (!file) return;
    let opacity = Number(itemUtils.getConfig(ammo, "opacity"));
    let effect = new Sequence().effect().file(file).opacity(Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 0.9);
    if (mark) effect.attachTo(target).scaleToObject(0.68).persist().tieToDocuments([target.document, mark]).fadeIn(400).fadeOut(400);
    else effect.atLocation(target).scaleToObject(key === "fulguration" ? 3 : 1.6);
    await effect.play();
}

function play(ammo, target, key, mark) {
    void animate(ammo, target, key, mark).catch(error => console.warn("Althemone animation", error));
}

async function track(workflow, ammo, target) {
    let {effectUtils, itemUtils} = chrisPremades.utils;
    let mark = await effectUtils.createEffect(target.actor, {
        name: "Althemone · Tracking Rune", img: rune, origin: ammo.uuid,
        duration: {seconds: 86400}, flags: {dae: {stackable: "multi"}, [mod]: {shooter: workflow.actor.uuid}}
    });
    if (!mark) return;
    let action = utility("AlthLocateMarked", "Locate Marked Creature");
    let data = {mark: mark.uuid, shooter: workflow.actor.uuid, name: target.name, token: target.document.uuid};
    await itemUtils.createItems(workflow.actor, [{
        name: "Locate Marked Creature · " + target.name, type: "feat", img: rune,
        system: {activities: {[action._id]: action}, source: {rules: "2014"}},
        flags: {[mod]: {tracking: data}, [cpr]: {macros: {midi: {item: ["mmmAlthemoneLocate"]}}}, autoanimations: {isEnabled: false}}
    }], {parentEntity: mark});
    play(ammo, target, "tracking", mark);
}

function creature(token) {
    return token.actor && token.actor.type !== "vehicle" && chrisPremades.utils.actorUtils.typeOrRace(token.actor) !== "object";
}

function save(ammo, targetUuids) {
    let activity = ammo.system.activities.get(ammo.flags[mod].althemone.save);
    return MidiQOL.completeActivityUse(activity, {
        consume: false,
        midiOptions: {targetUuids, ignoreUserTargets: true, workflowOptions: {
            targetConfirmation: "none", autoRollDamage: "always", autoFastDamage: true
        }}
    }, {configure: false});
}

async function banish(ammo, target) {
    let result = await save(ammo, [target.document.uuid]);
    if (!result || result.aborted || !result.failedSaves?.size) return;
    let spell = chrisPremades.utils.macroUtils.getMacro("banishment", "legacy");
    let handler = spell?.midi?.item?.find(entry => entry.pass === "rollFinished");
    if (!handler) return ui.notifications.warn("CPR Banishment unavailable. Resolve the failed save for one minute without concentration.");
    play(ammo, target, "banishment");
    await handler.macro({workflow: result});
}

async function onHit(ammo, target, key) {
    play(ammo, target, key);
    if (key === "fulguration") {
        let nearby = MidiQOL.findNearby(null, target, sceneFeet(canvas.scene, 10), {includeIncapacitated: true});
        let uuids = new Set(nearby.filter(creature).map(token => token.document.uuid));
        uuids.delete(target.document.uuid);
        if (uuids.size) await save(ammo, [...uuids]);
    } else if (creature(target) && !chrisPremades.utils.actorUtils.checkTrait(target.actor, "ci", "stunned")) {
        let combat = game.combat;
        let duration = combat?.started ? {rounds: 1, turns: 1, startRound: combat.round, startTurn: combat.turn} : {seconds: 6};
        await chrisPremades.utils.effectUtils.createEffect(target.actor, {
            name: "Althemone · Stunned", img: ammo.img, origin: ammo.uuid, statuses: ["stunned"], duration,
            flags: {dae: {specialDuration: ["turnEndSource", "combatEnd"], stackable: "multi"}}
        });
    }
}

export async function althemoneShot({workflow, macroItem: ammo, args}) {
    if (workflow.aborted || !workflow.activity?.attack || !ammo?.uuid || workflow.ammunition?.uuid !== ammo.uuid) return;
    let key = ammo.flags[mod]?.althemone?.property;
    if (!properties.some(([value]) => value === key)) return;
    let pass = args[0].macroPass;
    if (pass === "preDamageApplication") {
        if (key !== "banishment" && key !== "tracking") return;
        let target = damagedAmmunitionTarget(workflow);
        if (target && creature(target)) queueAmmunitionRider(workflow, target, () =>
            key === "tracking" ? track(workflow, ammo, target) : banish(ammo, target));
        return;
    }
    if (pass !== "postRollFinished" || !claim(workflow, "althemone")) return;
    let hits = confirmed(workflow);
    let live = workflow.actor.items.get(ammo.id);
    if (!hits.size || !live?.system.quantity || live.uuid !== ammo.uuid) return;
    await live.update({"system.quantity": live.system.quantity - 1});
    if (key === "fulguration" || key === "stunning") {
        for (let target of hits) if (target.actor && !workflow.aborted) await onHit(live, target, key);
    } else await finishAmmunitionRiders(workflow);
}
