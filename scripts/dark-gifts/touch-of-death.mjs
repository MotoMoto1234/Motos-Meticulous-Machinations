import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {moduleId, identifier} from "../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {unarmed} from "../lib/utilities/damage.mjs?mmm=4f20b322f76d35425579";

let cprId = "chris-premades";
let featureId = "touchOfDeath";
let deathTouchId = "deathTouch";
let tentacleId = "tentacleOfTheDeeps";
let tentacleAttackId = "tentacleOfTheDeepsAttack";
let bloodiedFlag = "touchOfDeathBloodied";
let hpPath = "system.attributes.hp.value";
let handledCrossings = new WeakSet();
let handledDamage = new WeakSet();
let handledGrapples = new WeakSet();
let sneakGuards = new Map();

let cpr = () => chrisPremades.utils;
let escape = text => foundry.utils.escapeHTML(String(text));

function featureFor(actor) {
    return actor && cpr().itemUtils.getItemByIdentifier(actor, featureId);
}

function hitTokens(workflow) {
    if (workflow.aborted || !workflow.attackRoll) return new Set();
    return new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]);
}

function totalLevel(actor) {
    return Number(actor.system.details?.level) ||
        Object.values(actor.classes ?? {}).reduce((total, item) => total + (Number(item.system.levels) || 0), 0) || 1;
}

function deathDice(level) {
    return 1 + Number(level >= 5) + Number(level >= 11) + Number(level >= 17);
}

function warlockDC(actor) {
    let spellcasting = actor.classes?.warlock?.system?.spellcasting;
    if (spellcasting?.save > 0) return spellcasting.save;
    let ability = spellcasting?.ability || "cha";
    let dc = Number(actor.system.abilities?.[ability]?.dc);
    return dc > 0 ? dc : 8 + (Number(actor.system.attributes?.prof) || 0) +
        (Number(actor.system.abilities?.[ability]?.mod) || 0);
}

function tentacleFor(workflow, feature) {
    if (!workflow.activity) return;
    let {activityUtils, effectUtils} = cpr();
    let token = workflow.token;
    let directAttack = token?.actor?.flags?.[cprId]?.summons?.control?.actor;
    if (!directAttack && activityUtils.getIdentifier(workflow.activity) !== tentacleAttackId) return;
    let scene = token?.document?.parent;
    let actor = directAttack ? fromUuidSync(directAttack) : workflow.actor;
    if (!actor || !scene) return;
    if (directAttack || !feature) feature = featureFor(actor);
    if (!feature) return;
    let effect = effectUtils.getEffectByIdentifier(actor, tentacleId);
    let summons = effect?.flags?.[cprId]?.summons;
    let ids = summons?.ids?.[effect?.name] ?? [];
    let scenes = summons?.scenes?.[effect?.name] ?? [];
    if (!effect || effect.active === false || effect.updateDuration?.()?.remaining === 0) return;
    let index = ids.findIndex((id, i) => (!directAttack || id === token.id) &&
        (!scenes[i] || scenes[i] === scene.id) && !!scene.tokens.get(id)?.object);
    if (index < 0) return;
    let tentacle = scene.tokens.get(ids[index])?.object;
    return tentacle ? {actor, feature, effect, tentacle} : undefined;
}

function isUnarmed(item) {
    return cpr().constants.unarmedAttacks.includes(identifier(item)) ||
        unarmed({item}) || item.system.identifier === "unarmed-strike" || item.name === "Unarmed Strike";
}

function weaponAttacks(actor, strikesOnly = false) {
    return actor.items.filter(item => strikesOnly ? isUnarmed(item) :
        item.type === "weapon" && item.system.equipped && (item.system.quantity ?? 1) > 0 && !isUnarmed(item))
        .flatMap(item => Array.from(item.system.activities ?? []).filter(activity => activity.attack &&
            !activity.activation?.type?.startsWith("reaction") && !(activity.uses?.max && activity.uses.value <= 0)));
}

function inRange(activity, source, target) {
    return MidiQOL.checkActivityRange(activity, source, new Set([target]), false).result !== "fail";
}

async function useAttack(activity, target, cause, attackId) {
    let strike = activity.uuid;
    if (cause !== deathTouchId) {
        let activation = `system.activities.${activity.id}.activation`;
        let weapon = cpr().itemUtils.cloneItem(activity.item, {
            [activation + ".override"]: true,
            [activation + ".type"]: "special"
        });
        strike = weapon.system.activities.get(activity.id);
    }
    return MidiQOL.completeActivityUse(strike, {
        consume: {action: false, spellSlot: false, resources: true},
        midiOptions: {
            ignoreUserTargets: true,
            targetUuids: [target.document.uuid],
            workflowOptions: {
                autoRollAttack: true,
                autoRollDamage: "onHit",
                fastForwardAttack: cause !== deathTouchId,
                fastForwardDamage: cause !== deathTouchId,
                notReaction: true,
                notBonusAction: true,
                machinationsTouchOfDeath: cause,
                mmmVecnaAttack: attackId
            }
        }
    }, {configure: false});
}

async function useDeathTouch(workflow) {
    if (workflow.aborted || workflow.activity?.midiProperties?.identifier !== deathTouchId) return;
    let source = workflow.token;
    let target = workflow.targets?.first();
    if (!source || !target || workflow.targets.size !== 1) {
        ui.notifications.warn("Death Touch requires one target and a token for the attacker.");
        return;
    }
    let strikes = weaponAttacks(workflow.actor, true);
    let strike = strikes.find(activity => inRange(activity, source, target));
    if (!strike) {
        ui.notifications.warn("Death Touch needs an Unarmed Strike activity that can reach the target.");
        return;
    }
    await useAttack(strike, target, deathTouchId);
}

async function enemyAttack(actor, activity, target) {
    let {itemUtils, genericUtils, macroUtils} = cpr();
    let sneak = itemUtils.getItemByIdentifier(actor, "sneakAttack");
    let definition = sneak && macroUtils.getMacro("sneakAttack", genericUtils.getRules(sneak));
    let entry = definition?.midi?.actor?.find(e => e.pass === "damageRollComplete");
    if (typeof entry?.macro !== "function") return useAttack(activity, target, "enemy");
    let guard = sneakGuards.get(entry);
    if (!guard) {
        let original = entry.macro;
        let active = new Set();
        let wrapped = function (args) {
            if (active.has(args.workflow.workflowOptions?.mmmVecnaAttack)) return;
            return original.call(this, args);
        };
        entry.macro = wrapped;
        guard = {original, active, wrapped};
        sneakGuards.set(entry, guard);
    }
    let id = foundry.utils.randomID();
    guard.active.add(id);
    try {
        return await useAttack(activity, target, "enemy", id);
    } finally {
        guard.active.delete(id);
        if (!guard.active.size) {
            if (entry.macro === guard.wrapped) entry.macro = guard.original;
            sneakGuards.delete(entry);
        }
    }
}

function sneakDice(actor) {
    let {itemUtils} = cpr();
    let item = itemUtils.getItemByIdentifier(actor, "sneakAttack");
    let classId = (item && itemUtils.getConfig(item, "classIdentifier")) || "rogue";
    let scaleId = (item && itemUtils.getConfig(item, "scaleIdentifier")) || "sneak-attack";
    let scale = actor.system.scale?.[classId]?.[scaleId];
    if (scale?.number > 0 && scale.faces > 0) return {number: scale.number, faces: scale.faces};
    let rogueLevel = Number(actor.classes?.[classId]?.system?.levels) || 0;
    if (rogueLevel > 0) return {number: Math.ceil(rogueLevel / 2), faces: 6};
}

async function addAttackDamage(workflow, feature) {
    if (handledDamage.has(workflow) || !hitTokens(workflow).size) return;
    let cause = workflow.workflowOptions?.machinationsTouchOfDeath;
    let tentacle = tentacleFor(workflow, feature);
    if (!feature && !tentacle) return;
    pierceNecroticResistance(workflow);
    if (!workflow.damageRolls?.length || (!tentacle && cause !== deathTouchId && cause !== "enemy")) return;
    handledDamage.add(workflow);
    let actor = tentacle?.actor ?? workflow.actor;
    let {workflowUtils} = cpr();
    if (tentacle || cause === deathTouchId) {
        await workflowUtils.bonusDamage(workflow, `${deathDice(totalLevel(actor))}d10[necrotic]`, {damageType: "necrotic"});
    } else {
        let dice = sneakDice(actor);
        let damageType = workflow.damageRolls[0]?.options?.type ?? workflow.defaultDamageType;
        if (dice && damageType) {
            await workflowUtils.bonusDamage(workflow, `${2 * dice.number}d${dice.faces}[${damageType}]`, {damageType});
        } else {
            await gmNote(actor, "Sneak Attack dice could not be read. Resolve the extra damage manually.");
        }
    }
}

function pierceNecroticResistance(workflow) {
    let activity = workflow.activity;
    let key = "idr.necrotic";
    let existing = activity?.midiProperties?.ignoreTraits;
    if (!existing || existing.has(key)) return;
    let clone = activity.item.clone({}, {keepId: true});
    let attack = clone.system.activities.get(activity.id);
    if (!attack?.midiProperties?.ignoreTraits) return;
    attack.midiProperties.ignoreTraits.add(key);
    workflow.activity = attack;
}

async function grappleTendrilHits(workflow) {
    if (handledGrapples.has(workflow) || !workflow.attackRoll || workflow.aborted) return;
    let hits = hitTokens(workflow);
    if (!hits.size) return;
    let tether = tentacleFor(workflow);
    if (!tether) return;
    handledGrapples.add(workflow);
    let {tokenUtils, effectUtils} = cpr();
    let {actor, feature, effect, tentacle} = tether;
    for (let target of hits) {
        if (!target.actor || tokenUtils.isGrappledBy(target, tentacle)) continue;
        await tokenUtils.grappleHelper(tentacle, target, feature, {noContest: true, flatDC: warlockDC(actor), ignoreSizeLimit: true});
        let grapple = effectUtils.getAllEffectsByIdentifier(tentacle.actor, "grappling")
            .find(entry => entry.flags?.[cprId]?.grapple?.tokenId === target.id);
        if (grapple) await effectUtils.addDependent(effect, [grapple]);
    }
}

function captureHP(actor, update, options) {
    let next = foundry.utils.getProperty(update, hpPath);
    if (next === undefined) return;
    let hp = actor.system.attributes.hp;
    let max = hp.effectiveMax ?? hp.max;
    if (!(max > 0 && hp.value >= max / 2 && next < hp.value)) return;
    (options.mmmTouchOfDeathHP ??= {})[actor.uuid] = hp.value;
}

function combatantFor(actor) {
    let find = combat => combat?.started && combat.combatants.find(entry => entry.actor?.uuid === actor.uuid);
    return find(game.combat) || (game.combats?.contents ?? []).map(find).find(Boolean);
}

function onHPChange(actor, _update, options) {
    let previous = options.mmmTouchOfDeathHP?.[actor.uuid];
    if (previous === undefined) return;
    let hp = actor.system.attributes.hp;
    if (!(hp.value < previous && hp.value < (hp.effectiveMax ?? hp.max) / 2) || !game.user.isActiveGM) return;
    let combatant = combatantFor(actor);
    if (!combatant || handledCrossings.has(combatant) || combatant.getFlag(moduleId, bloodiedFlag) || !featureFor(actor)) return;
    handledCrossings.add(combatant);
    return resolveBloodied(actor, combatant).catch(error => {
        console.error("Machinations could not resolve Touched by Vecna", error);
        return gmNote(actor, "Check the Reaction and resolve Touched by Vecna manually if needed.");
    }).finally(() => handledCrossings.delete(combatant));
}

async function gmNote(actor, text) {
    let chat = ChatMessage.implementation;
    await chat.create({
        speaker: chat.getSpeaker({actor}),
        whisper: chat.getWhisperRecipients("GM").map(user => user.id),
        content: `<p><strong>Touched by Vecna</strong></p><p>${escape(text)}</p>`
    });
}

function reactionReady(actor) {
    return actor.system.attributes.hp.value > 0 && !MidiQOL.hasUsedReaction(actor) &&
        !MidiQOL.checkIncapacitated(actor, false, false);
}

function targetAndWeapons(source) {
    let disposition = source.document.disposition;
    let {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    if (disposition !== FRIENDLY && disposition !== HOSTILE) return;
    let attacks = weaponAttacks(source.actor);
    if (!attacks.length) return;
    let candidates = source.document.parent.tokens.contents
        .map(doc => doc.object)
        .filter(target => target?.actor && target.actor.uuid !== source.actor.uuid &&
            (target.document.disposition === FRIENDLY || target.document.disposition === HOSTILE) &&
            !target.actor.statuses.has("dead") && MidiQOL.canSee(source, target))
        .map(target => ({target, ally: target.document.disposition === disposition,
            distance: MidiQOL.getDistance(source, target, {wallsBlock: true, includeCover: true})}))
        .filter(entry => entry.distance >= 0)
        .sort((first, second) => Number(second.ally) - Number(first.ally) ||
            first.distance - second.distance || first.target.document.uuid.localeCompare(second.target.document.uuid));
    for (let entry of candidates) {
        let weapons = attacks.filter(activity => inRange(activity, source, entry.target));
        if (weapons.length) return {...entry, weapons};
    }
}

async function chooseWeapon(actor, choice) {
    let options = choice.weapons.map(activity =>
        `<option value="${escape(activity.uuid)}">${escape(activity.item.name)} (${escape(activity.name)})</option>`).join("");
    let content = `<section style="padding:14px;border:1px solid #8e6baa;border-radius:10px;background:linear-gradient(135deg,#271831,#15131d);color:#f1e7fa;overflow-wrap:anywhere">
        <h2 style="margin:0 0 8px;padding:0;border:0;color:#edc7ff">Touched by Vecna</h2>
        <p><strong>${escape(actor.name)}</strong> has spent their Reaction and must attack <strong>${escape(choice.target.name)}</strong>, the nearest eligible ${choice.ally ? "ally" : "enemy"}.</p>
        ${choice.ally ? "" : "<p>On a hit, add twice the normal Sneak Attack dice.</p>"}
        <label for="mmm-death-touch-weapon">Weapon</label>
        <select id="mmm-death-touch-weapon" name="weapon" style="width:100%;max-width:100%">${options}</select>
    </section>`;
    let selected = await foundry.applications.api.DialogV2.wait({
        window: {title: "Touched by Vecna"}, modal: false, rejectClose: false,
        position: {width: 410},
        content,
        buttons: [{action: "attack", label: "Roll the Attack", default: true,
            callback: (_event, button) => button.form.elements.weapon.value},
            {action: "manual", label: "Resolve Manually"}]
    });
    return choice.weapons.find(activity => activity.uuid === selected);
}

async function resolveBloodied(actor, combatant) {
    await combatant.setFlag(moduleId, bloodiedFlag, true);
    if (!game.user.isActiveGM || !combatant.parent.started || !reactionReady(actor)) return;
    let source = combatant.token?.object;
    if (!source || source.document.parent.id !== canvas.scene?.id || !canvas.ready) {
        await gmNote(actor, "Resolve the Reaction manually. The active GM is not viewing the encounter.");
        return;
    }
    let choice = targetAndWeapons(source);
    let reactionsBefore = Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0);
    await MidiQOL.setReactionUsed(actor);
    if (Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0) <= reactionsBefore) {
        await gmNote(actor, "Midi-QOL did not record the Reaction. Mark it spent and resolve the attack manually.");
        return;
    }
    if (!choice) {
        await gmNote(actor, "The Reaction was spent. No visible creature was within range of an equipped weapon.");
        return;
    }
    let selected = await chooseWeapon(actor, choice);
    if (!selected) {
        await gmNote(actor, "The Reaction was spent. The weapon chooser was closed. Resolve the forced attack manually.");
        return;
    }
    let current = game.user.isActiveGM && combatant.parent.started && combatant.token?.object === source &&
        combatant.parent.combatants.get(combatant.id) === combatant && source.actor === actor && canvas.ready &&
        canvas.scene === source.document.parent && actor.system.attributes.hp.value > 0 &&
        !MidiQOL.checkIncapacitated(actor, false, false) && featureFor(actor) && targetAndWeapons(source);
    let weapon = current && current.weapons.find(activity => activity.uuid === selected.uuid);
    if (!weapon || current.target !== choice.target || current.ally !== choice.ally) {
        await gmNote(actor, "The encounter changed while the weapon was being chosen. Resolve the attack manually if it still applies.");
        return;
    }
    let attack = choice.ally ? await useAttack(weapon, choice.target, "ally") : await enemyAttack(actor, weapon, choice.target);
    if (!attack || attack.aborted || !attack.attackRoll) {
        await gmNote(actor, "The Reaction was spent, but the weapon attack did not complete. Resolve it manually if needed.");
        return;
    }
    if (!hitTokens(attack).size) return;
    let feature = featureFor(actor);
    let src = feature && String(cpr().itemUtils.getConfig(feature, "impactSound") ?? "").trim();
    if (src) {
        let recipients = game.users.filter(user => user.active && user.id !== game.user.id &&
            user.viewedScene === source.document.parent.id).map(user => user.id);
        try {
            await foundry.audio.AudioHelper.play({src, volume: 0.8}, recipients.length ? {recipients} : false);
        } catch (error) {
            console.warn("MMM could not play the Touched by Vecna hit sound", error);
        }
    }
}

registerItemMacros({
    identifier: "mmmTouchOfDeath", name: "Touched by Vecna",
    midi: {
        item: [{pass: "rollFinished", priority: 50, macro: ({workflow}) => useDeathTouch(workflow)}],
        actor: [{pass: "damageRollComplete", priority: 500, macro: ({workflow, trigger}) => addAttackDamage(workflow, trigger.entity)}]
    }
});

Hooks.once("ready", function registerTouchOfDeath() {
    Hooks.on("midi-qol.DamageRollComplete", workflow => {
        if (workflow.token?.actor?.flags?.[cprId]?.summons?.control?.actor) return addAttackDamage(workflow);
    });
    Hooks.on("midi-qol.preApplyDynamicEffects", grappleTendrilHits);
    Hooks.on("preUpdateActor", captureHP);
    Hooks.on("updateActor", onHPChange);
});
