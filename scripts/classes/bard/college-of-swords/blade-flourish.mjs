import {ask, buttons, promptSession} from "../../../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../../../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {registerRequest, requestUser} from "../../../lib/utilities/user-requests.mjs?mmm=c2c558221e75cd487e16";
import {ownsActor} from "../../../lib/utilities/spend-permissions.mjs?mmm=c2c558221e75cd487e16";
import {convertDistance, feetLabel, withinFeet} from "../../../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {isHealingShot} from "../../../items/uncommon/shared/healing-arrow.mjs?mmm=c2c558221e75cd487e16";
import {mobileFlourish} from "./mobile-flourish.mjs?mmm=c2c558221e75cd487e16";

let mod = "motos-meticulous-machinations";
let cpr = "chris-premades";
let id = "bladeFlourish";
let utils = () => chrisPremades.utils;
let movement = new WeakSet();
let attacks = new WeakMap();
let offered = new WeakSet();
let claims = new Set();
let config = (item, key) => utils().itemUtils.getConfig(item, key);
let activity = (item, key) => item.system.activities.get(item.flags[cpr].activityIdentifiers[key]);
let styles = {
    defensive: ["Defensive Flourish", "icons/svg/shield.svg", "#a9dcff"],
    slashing: ["Slashing Flourish", "icons/svg/sword.svg", "#ffce74"],
    mobile: ["Mobile Flourish", "icons/svg/wingfoot.svg", "#ffc0ed"]
};
let visuals = [
    {value: "playAnimation", label: "Play flourish animations", type: "checkbox", default: true},
    ...Object.entries(styles).map(([key, [name, file]]) => ({
        value: key + "File", label: name + " key or path", type: "text", default: file
    })),
    {value: "flourishOpacity", label: "Flourish opacity (%)", type: "number", default: 85}
].map(field => ({...field, category: "animation"}));

registerMedkitRule(id, ["flourishTurn", "speedTurn"], (item, changes) => {
    let previous = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr].config ??= {};
    for (let key of ["canCrit", ...visuals.map(field => field.value)]) {
        if (Object.hasOwn(previous, key)) next[key] = previous[key];
    }
});

async function animate(workflow, item, style, tokens) {
    if (!globalThis.Sequence || !config(item, "playAnimation")) return;
    let file = config(item, style + "File")?.trim();
    let opacity = Math.clamp(Number(config(item, "flourishOpacity")) / 100, 0, 1);
    if (!file || !opacity || (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file))) return;
    let card = workflow.chatCard;
    let sequence = new Sequence();
    for (let token of tokens) {
        let effect = sequence.effect().file(file).atLocation(token).opacity(opacity)
            .scaleToObject(file === styles[style][1] ? 1.15 : 1.8).duration(1450).fadeIn(120).fadeOut(460);
        if (file === styles[style][1]) {
            effect.tint(styles[style][2]).scaleIn(0.18, 360, {ease: "easeOutCubic"});
            if (style === "slashing") effect.rotateIn(-120, 380, {ease: "easeOutCubic"});
            if (style === "mobile") effect.scaleOut(1.6, 520);
        }
        if (card?.blind || token.document.hidden || workflow.token.document.hidden) {
            effect.forUsers(game.users.filter(user => user.isGM).map(user => user.id));
        } else if (card?.whisper?.length) effect.forUsers([...new Set([...card.whisper, game.user.id])]);
    }
    await sequence.play();
}

function turn(token) {
    let combat = game.combat;
    if (!combat?.started) return "";
    if (combat.current.tokenId !== token.id || (combat.scene && combat.scene.id !== token.document.parent.id)) return;
    return [combat.uuid, combat.round, combat.turn].join(".");
}

function attackAction(workflow) {
    let {attackRoll, activity, item, token, actor} = workflow;
    if (!token || !attackRoll || workflow.aborted || workflow.AoO || item.type === "spell" ||
        !["weapon", "unarmed"].includes(activity?.attack?.type.classification) ||
        (activity.effectiveActivationType ?? activity.activation?.type) !== "action") return false;
    let flags = item.flags[cpr];
    if (flags?.trueStrike || flags?.bladeCantrip || ["greenFlameBlade", "boomingBlade"].includes(flags?.info?.identifier)) return false;
    let trigger = workflow.workflowOptions?.triggeringActivityUuid;
    if (trigger && fromUuidSync(trigger)?.item?.type === "spell") return false;
    if (workflow.attackMode?.endsWith("offhand")) {
        let mastery = attackRoll.options.mastery ?? item.system.mastery;
        if (mastery !== "nick" || !actor.system.traits.weaponProf.mastery.value.has(item.system.type.baseItem)) return false;
    }
    return true;
}

function template(item, key) {
    let effectId = activity(item, key)?.effects?.[0]?._id;
    let data = effectId && item.effects.get(effectId)?.toObject();
    if (!data) return;
    delete data._id;
    data.origin = item.uuid;
    if (!game.combat?.started) data.duration = {seconds: 6};
    return data;
}

async function onAttack({trigger: {entity: item}, workflow}) {
    if (!attackAction(workflow) || attacks.has(workflow)) return;
    let current = turn(workflow.token);
    if (current === undefined) return;
    attacks.set(workflow, current);
    if (!current || item.flags[mod].speedTurn === current || movement.has(item)) return;
    let data = template(item, "bladeFlourishMovement");
    if (!data) return;
    movement.add(item);
    try {
        let units = workflow.actor.system.attributes.movement.units || "ft";
        let change = data.changes.find(entry => entry.key === "system.attributes.movement.walk");
        if (change) change.value = String(convertDistance(Number(change.value), "ft", units));
        let effect = await utils().effectUtils.createEffect(workflow.actor, data, {animate: false});
        if (effect) await item.setFlag(mod, "speedTurn", current);
    } finally {
        movement.delete(item);
    }
}

function resources(actor) {
    let {itemUtils} = utils();
    let bardic = itemUtils.getItemByIdentifier(actor, "bardicInspiration");
    if (!bardic) return;
    let classId = config(bardic, "classIdentifier") || "bard";
    let scale = config(bardic, "scaleIdentifier") || "inspiration";
    let formula = actor.system.scale[classId]?.[scale]?.formula;
    let master = !!itemUtils.getItemByIdentifier(actor, "mastersFlourish");
    let paid = bardic.system.uses.value > 0 && !!formula;
    if (master || paid) return {bardic, formula, paid, master};
}

async function commit(sender, {tokenUuid, itemId, bardicId, current, free, formula}) {
    let token = fromUuidSync(tokenUuid)?.object;
    let actor = token?.actor;
    if (!actor || typeof current !== "string" || !ownsActor(sender, actor) || claims.has(actor.uuid) ||
        turn(token) !== current) return false;
    let item = actor.items.get(itemId);
    if (!item?.flags[mod]?.bladeFlourish || (current && item.flags[mod].flourishTurn === current)) return false;
    let pool = resources(actor);
    if (!pool || pool.bardic.id !== bardicId || (free ? !pool.master || formula !== "1d6" :
        !pool.paid || pool.formula !== formula)) return false;
    let updates = [];
    if (current) updates.push({_id: itemId, ["flags." + mod + ".flourishTurn"]: current});
    if (!free) updates.push({_id: bardicId, "system.uses.spent": pool.bardic.system.uses.spent + 1});
    if (!updates.length) return true;
    claims.add(actor.uuid);
    try {
        let changed = await actor.updateEmbeddedDocuments("Item", updates);
        return changed.length === updates.length;
    } finally {
        claims.delete(actor.uuid);
    }
}

registerRequest("spendBladeFlourish", (sender, data) => game.user.id === game.users.activeGM?.id && commit(sender, data));

function adjacent(bard, target) {
    return target.actor && !target.document.hidden && target.document.parent.tokens.has(target.id) &&
        withinFeet(MidiQOL.getDistance(bard, target, {wallsBlock: false, includeCover: false}), 5, bard.document.parent) &&
        utils().tokenUtils.canSee(bard, target);
}

async function slash(session, workflow, item, target, total, type) {
    let bard = workflow.token;
    let nearby = canvas.tokens.placeables.filter(token => token !== bard && token !== target && adjacent(bard, token));
    if (!nearby.length) return [];
    let answer = await ask(session, {
        title: "Slashing Flourish", reaction: {feature: id, stage: "slash", img: activity(item, "slashingFlourish").img},
        content: "<p>Choose any other visible creatures within " + feetLabel(5) +
            " of you to also take <strong>" + total + "</strong> damage. Leave everyone unchecked to hit only the original target.</p>",
        inputs: [["checkbox", nearby.map(token => ({name: token.id, label: token.name,
            options: {image: token.document.texture.src, isChecked: false}})), {displayAsRows: true}]], buttons: "okCancel"
    });
    if (!answer?.buttons || !session.valid()) return [];
    let selected = nearby.filter(token => answer[token.id] && adjacent(bard, token));
    if (selected.length) {
        let data = utils().activityUtils.withChangedDamage(activity(item, "slashingFlourish"), total, [type]);
        await utils().workflowUtils.syntheticActivityDataRoll(data, item, workflow.actor, selected,
            {options: {ignoreUserTargets: true, workflowOptions: {targetConfirmation: "never"}}});
    }
    return selected;
}

async function onDamage({trigger: {entity: item}, workflow}) {
    let current = attacks.get(workflow);
    if (current === undefined || offered.has(workflow) || workflow.isFumble || isHealingShot(workflow) ||
        workflow.activity.attack.type.classification !== "weapon" || !workflow.damageRolls?.length) return;
    let hits = new Set([...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])]);
    let [target] = hits;
    if (hits.size !== 1 || !target?.actor) return;
    let {actor, token} = workflow;
    let scene = token.document.parent;
    let valid = () => !workflow.aborted && canvas.scene === scene && turn(token) === current &&
        scene.tokens.get(token.id)?.object === token && scene.tokens.get(target.id)?.object === target &&
        actor.items.get(item.id) === item && (workflow.hitTargets.has(target) || workflow.hitTargetsEC?.has(target));
    let available = () => valid() && (!current || item.flags[mod].flourishTurn !== current);
    let pool = resources(actor);
    let type = workflow.damageRolls[0].options.type || workflow.defaultDamageType;
    if (!pool || !type || !available()) return;
    offered.add(workflow);
    let session = promptSession(actor, available);
    session.rollMode = workflow.attackRoll.options.rollMode;
    let cost = pool.paid ? "Bardic Inspiration (" + pool.formula + ")" : "Master’s Flourish (1d6)";
    let choice = await buttons(session, item.name,
        "<p>You hit <strong>" + foundry.utils.escapeHTML(target.name) + "</strong>. Add damage with " + cost +
        (pool.paid && pool.master ? " or a free 1d6" : "") + ".</p>" +
        "<p><strong>Defensive</strong> raises AC. <strong>Slashing</strong> reaches nearby creatures. " +
        "<strong>Mobile</strong> lets you push and follow.</p>",
        [...Object.entries(styles).map(([key, [name]]) => [name, key, {image: activity(item, key + "Flourish")?.img}]),
            ["Save the flourish", "skip"]], {reaction: {feature: id, stage: "choose", img: item.img}});
    if (!Object.hasOwn(styles, choice) || !available() || !activity(item, choice + "Flourish")) return;
    let defense = choice === "defensive" && template(item, "defensiveFlourish");
    if (choice === "defensive" && !defense?.changes.some(change => change.key === "system.attributes.ac.bonus")) return;
    let free = !pool.paid;
    if (pool.master && pool.paid) {
        let die = await buttons(session, "Master’s Flourish", "<p>Spend Bardic Inspiration or use the free die?</p>",
            [["Spend one use (" + pool.formula + ")", "paid"], ["Free 1d6", "free"], ["Cancel", "skip"]],
            {reaction: {feature: id, stage: "die", img: item.img}});
        if (!["paid", "free"].includes(die) || !available()) return;
        free = die === "free";
    }
    let formula = free ? "1d6" : pool.formula;
    let data = {tokenUuid: token.document.uuid, itemId: item.id, bardicId: pool.bardic.id, current, free, formula};
    let gm = game.users.activeGM;
    let spent = gm && gm.id !== game.user.id ? await requestUser(gm.id, "spendBladeFlourish", data) : await commit(game.user, data);
    if (!spent) return;
    session.valid = valid;
    let {workflowUtils, effectUtils} = utils();
    await workflowUtils.bonusDamage(workflow, formula, {damageType: type, ignoreCrit: config(item, "canCrit")});
    let total = workflow.damageRolls.at(-1).total;
    let targets = [token];
    if (defense) {
        defense.changes.find(change => change.key === "system.attributes.ac.bonus").value = String(total);
        await effectUtils.createEffect(actor, defense, {animate: false});
    } else if (choice === "slashing") {
        targets = [target, ...await slash(session, workflow, item, target, total, type)];
    }
    void animate(workflow, item, choice, targets).catch(error => console.warn("Blade Flourish animation unavailable", error));
    if (choice === "mobile" && valid()) await mobileFlourish(session, token, target, total, activity(item, "mobileFlourish").img);
}

Hooks.once("ready", () => {
    let macros = globalThis.chrisPremades?.utils?.macroUtils;
    let original = macros?.getMacro(id, "legacy");
    if (!original?.midi?.actor) return;
    let handlers = {attackRollComplete: onAttack, damageRollComplete: onDamage};
    let actor = original.midi.actor.map(entry => ({...entry, macro: args =>
        args.trigger.entity.flags[mod]?.bladeFlourish && handlers[entry.pass] ? handlers[entry.pass](args) : entry.macro(args)}));
    let settings = original.config.map(field => field.value === "canCrit" ?
        {...field, label: "Limit the flourish to one die on critical hits"} : field);
    macros.registerMacros([{...original, identifier: id, rules: "legacy", midi: {...original.midi, actor},
        config: [...settings, ...visuals], hasAnimation: true}]);
});
