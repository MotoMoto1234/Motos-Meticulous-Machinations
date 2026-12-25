import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {identifier, wearing} from "../../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {qualifiedDamageTotal} from "../../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";
import {distanceInFeet} from "../../lib/utilities/token.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";

let tattoo = "bloodFuryTattoo";
let marker = "mmmBloodFury";
let incoming = new WeakMap();
let retaliation = new WeakMap();
let strikes = new WeakMap();
let available = item => wearing(item) && item.system.quantity > 0 && item.system.uses.value > 0;
let activity = (item, key) => chrisPremades.utils.activityUtils.getActivityByIdentifier(item, key);

registerMedkitRule(tattoo, [], (item, changes) => {
    changes.system.attuned = item.system.attuned;
    changes.system.equipped = item.system.equipped;
    let flags = changes.flags["chris-premades"];
    for (let option of flags.customConfig) flags.config[option.value] ??= option.default;
});

async function animate(item, token, key) {
    try {
        let config = item.flags["chris-premades"].config;
        let file = config[key]?.trim();
        if (!config.playAnimation || !file || !token || !chrisPremades.utils.animationUtils.sequencerCheck()) return;
        if (file.startsWith("jb2a.") && !Sequencer.Database.entryExists(file)) return;
        await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.6)
            .opacity(Math.clamp(Number(config.opacity), 0, 1)).play();
    } catch (error) {
        console.warn("Blood Fury Tattoo animation unavailable", error);
    }
}

function captureDamage({workflow, trigger, ditem}) {
    if (!ditem.wasHit || !workflow.token?.actor || workflow.actor === trigger.token.actor || !available(trigger.entity)) return;
    if (!incoming.has(workflow)) incoming.set(workflow, new Map());
    let targets = incoming.get(workflow);
    if (!targets.has(trigger.token)) targets.set(trigger.token, new Map());
    targets.get(trigger.token).set(ditem.damageSelector, ditem);
}

function canReact(item, token, target) {
    let actor = token?.actor;
    return actor && actor.items.get(item.id) === item && available(item) && token.document.object === token &&
        target?.actor && target.document.object === target && target.actor !== actor &&
        !chrisPremades.utils.actorUtils.hasUsedReaction(actor) && !MidiQOL.checkIncapacitated(actor, false) &&
        chrisPremades.utils.tokenUtils.canSee(token, target);
}

function attacks(token, target) {
    let {tokenUtils, constants} = chrisPremades.utils;
    let distance = distanceInFeet(tokenUtils.getDistance(token, target), token.document.parent);
    if (!(distance >= 0)) return [];
    let choices = [];
    for (let weapon of token.actor.itemTypes.weapon) {
        let system = weapon.system;
        if (!system.equipped || !system.prof.hasProficiency || !constants.meleeWeaponTypes.includes(system.type.value)) continue;
        let reach = dnd5e.utils.convertLength(system.range.reach, system.range.units, "ft");
        if (!(reach >= distance)) continue;
        for (let attack of weapon.system.activities) {
            if (attack.actionType !== "mwak" || !attack.attack || attack.canUse === false ||
                attack.midiProperties?.automationOnly || weapon.flags.dnd5e?.riders?.activity?.includes(attack.id) ||
                attack.activation.type?.startsWith("reaction") || (attack.uses.max && !attack.uses.value)) continue;
            if (MidiQOL.checkActivityRange(attack, token, new Set([target]), false).result !== "fail") choices.push(attack);
        }
    }
    return choices;
}

async function offerRetaliation({workflow, trigger: {entity: item, token}}) {
    let targets = incoming.get(workflow);
    let rows = targets?.get(token);
    if (!rows) return;
    targets.delete(token);
    let target = workflow.token;
    let used = () => token.actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0;
    let previous = used();
    let valid = () => !workflow.aborted && used() === previous && canReact(item, token, target);
    if (![...rows.values()].some(row => row.wasHit && qualifiedDamageTotal(row.damageDetail)) || !valid()) return;
    let reaction = activity(item, "reaction");
    let options = attacks(token, target);
    if (!reaction || !options.length) return;
    let session = promptSession(token.actor, valid);
    let choices = options.map(attack => {
        let label = attack.item.name;
        if (options.some(other => other !== attack && other.item === attack.item)) label += " · " + attack.name;
        return [label, attack.uuid];
    });
    let name = foundry.utils.escapeHTML(target.name);
    let cost = previous === 1 ? "your second reaction" : "1 reaction";
    let content = `<p>Strike back at <strong>${name}</strong> with advantage?</p>
        <p>Spend <strong>${cost}</strong> and <strong>1 charge</strong> (${item.system.uses.value} available).</p>`;
    let selection = await buttons(session, item.name, content, [...choices, ["Decline", "decline"]], {
        reaction: {feature: tattoo, stage: "owner", img: item.img}
    });
    if (!options.some(attack => attack.uuid === selection) || !valid()) return;
    await MidiQOL.completeActivityUse(reaction, {
        consume: {resources: true, spellSlot: false},
        midiOptions: {asUser: session.userId, ignoreUserTargets: true, targetUuids: [target.document.uuid],
            workflowOptions: {mmmBloodFuryAttack: selection, mmmBloodFuryUsed: previous, targetConfirmation: "never"}}
    }, {configure: false});
}

function prepareRetaliation({activity, actor, token, config}) {
    let {targetsToUse, workflowOptions} = config.midiOptions;
    if (targetsToUse?.size !== 1) return true;
    let item = actor.items.get(activity.item.id);
    let target = targetsToUse.first();
    if (!item || !canReact(item, token, target) ||
        (actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0) !== workflowOptions.mmmBloodFuryUsed) return true;
    let attack = attacks(token, target).find(choice => choice.uuid === workflowOptions.mmmBloodFuryAttack);
    if (!attack) return true;
    retaliation.set(config.workflow, {attack, target});
}

async function strikeBack({workflow}) {
    let chosen = retaliation.get(workflow);
    if (!chosen || workflow.aborted) return;
    retaliation.delete(workflow);
    void animate(workflow.item, workflow.token, "reactionAnimation");
    let activation = `system.activities.${chosen.attack.id}.activation`;
    let weapon = chrisPremades.utils.itemUtils.cloneItem(chosen.attack.item, {
        [activation + ".override"]: true,
        [activation + ".type"]: "special"
    });
    await MidiQOL.completeActivityUse(weapon.system.activities.get(chosen.attack.id), {
        consume: {action: false, resources: true, spellSlot: false},
        midiOptions: {ignoreUserTargets: true, targetUuids: [chosen.target.document.uuid],
            workflowOptions: {notReaction: true, notBonusAction: true, advantage: true,
                targetConfirmation: "never", autoRollAttack: true, autoRollDamage: "onHit"}}
    }, {configure: false});
}

function strikeItem(workflow) {
    if (!workflow?.attackRoll || workflow.aborted || strikes.has(workflow) || !workflow.hitTargets.size ||
        !chrisPremades.utils.workflowUtils.isAttackType(workflow, "weaponAttack")) return;
    return workflow.actor.items.find(item => identifier(item) === tattoo && available(item));
}

Hooks.once("ready", () => {
    CONFIG.MachinationsBloodFury = {
        eligible: workflow => Boolean(strikeItem(workflow)),
        select({workflow, args}) {
            let item = strikeItem(workflow);
            if (item) strikes.set(workflow, {item, target: workflow.hitTargets.first()});
            return args[0].roll;
        }
    };
});

async function bonusDamage({workflow, trigger: {entity: item}}) {
    let strike = strikes.get(workflow);
    if (strike?.item !== item || strike.started || workflow.aborted || !available(item) || !workflow.hitTargets.has(strike.target)) return;
    strike.started = true;
    let damage = activity(item, "damage");
    let part = damage?.damage.parts[0];
    if (!part || !activity(item, "heal")) return;
    let roll = await new CONFIG.Dice.DamageRoll(part.formula, workflow.activity.getRollData(), {
        type: part.types.first(), properties: [marker, "mgc"], isCritical: workflow.isCritical
    }).evaluate();
    if (workflow.aborted || !available(item) || !await damage.consume({consume: {resources: true}}, {})) return;
    await workflow.setDamageRolls([...workflow.damageRolls, roll]);
    void animate(item, strike.target, "hitAnimation");
}

function captureStrike({workflow, trigger, ditem}) {
    let strike = strikes.get(workflow);
    if (strike?.item === trigger.entity && ditem.wasHit && ditem.damageSelector === "combinedDamage" &&
        ditem.targetUuid === strike.target.document.uuid) strike.row = ditem;
}

async function heal({workflow, trigger: {entity: item}}) {
    let strike = strikes.get(workflow);
    if (strike?.item !== item || !strike.row || strike.healed || workflow.aborted) return;
    strike.healed = true;
    let row = strike.row;
    let amount = Math.floor(Math.min(qualifiedDamageTotal(row.damageDetail),
        qualifiedDamageTotal(row.damageDetail.filter(part => part.properties?.has(marker)))));
    if (!amount) return;
    let {activityUtils, workflowUtils} = chrisPremades.utils;
    let data = activityUtils.withChangedDamage(activity(item, "heal"), amount);
    void animate(item, workflow.token, "healAnimation");
    await workflowUtils.syntheticActivityDataRoll(data, item, workflow.actor, [workflow.token], {
        options: {ignoreUserTargets: true, workflowOptions: {targetConfirmation: "never"}}
    });
}

registerItemMacros({
    identifier: "mmmBloodFuryTattoo",
    name: "Blood Fury Tattoo",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 100, macro: captureDamage},
            {pass: "targetRollFinished", priority: 100, macro: offerRetaliation},
            {pass: "damageRollComplete", priority: 100, macro: bonusDamage},
            {pass: "applyDamage", priority: 100, macro: captureStrike},
            {pass: "rollFinished", priority: 100, macro: heal}
        ],
        item: [
            {pass: "preTargeting", activities: ["reaction"], priority: 50, macro: prepareRetaliation},
            {pass: "rollFinished", activities: ["reaction"], priority: 50, macro: strikeBack}
        ]
    }
});
