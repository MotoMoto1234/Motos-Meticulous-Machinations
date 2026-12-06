const moduleId = "motos-meticulous-machinations";
const cprId = "chris-premades";
const featureId = "touchOfDeath";
const deathTouchId = "deathTouch";
const tentacleId = "tentacleOfTheDeeps";
const tentacleAttackId = "tentacleOfTheDeepsAttack";
const bloodiedFlag = "touchOfDeathBloodied";
const hpPath = "system.attributes.hp.value";
const handledCrossings = new WeakSet();
const handledDamage = new WeakSet();
const handledGrapples = new WeakSet();
const guardedSneakAttack = new WeakSet();

const cpr = () => globalThis.chrisPremades?.utils;
const identifier = document => document?.flags?.[cprId]?.info?.identifier;
const escape = text => foundry.utils.escapeHTML(String(text));

function featureFor(actor) {
    return actor?.items?.find(item => identifier(item) === featureId);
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
    const spellcasting = actor.classes?.warlock?.system?.spellcasting;
    if (spellcasting?.save > 0) return spellcasting.save;
    const ability = spellcasting?.ability || "cha";
    const dc = Number(actor.system.abilities?.[ability]?.dc);
    return dc > 0 ? dc : 8 + (Number(actor.system.attributes?.prof) || 0) +
        (Number(actor.system.abilities?.[ability]?.mod) || 0);
}

function tentacleFor(workflow) {
    if (!cpr() || !workflow.activity) return;
    const {activityUtils, effectUtils} = cpr();
    const token = workflow.token;
    const activityId = activityUtils.getIdentifier(workflow.activity);
    const directAttack = token?.actor?.flags?.[cprId]?.summons?.control?.actor;
    if (activityId !== tentacleAttackId && !directAttack) return;
    const scene = token?.document?.parent;
    const actor = directAttack ? fromUuidSync(directAttack) : workflow.actor;
    const feature = featureFor(actor);
    if (!feature || !scene) return;
    const effect = effectUtils.getEffectByIdentifier(actor, tentacleId);
    const summons = effect?.flags?.[cprId]?.summons;
    const ids = summons?.ids?.[effect?.name] ?? [];
    const scenes = summons?.scenes?.[effect?.name] ?? [];
    if (!effect || effect.active === false) return;
    const index = ids.findIndex((id, i) => (!directAttack || id === token.id) &&
        (!scenes[i] || scenes[i] === scene.id) && !!scene.tokens.get(id)?.object);
    const tentacle = scene.tokens.get(ids[index])?.object;
    return tentacle ? {actor, feature, effect, tentacle} : undefined;
}

function isUnarmed(item) {
    return cpr().constants.unarmedAttacks.includes(identifier(item)) ||
        item.system?.identifier === "unarmed-strike" || item.name === "Unarmed Strike";
}

function weaponAttacks(actor, unarmed = false) {
    return actor.items.filter(item => unarmed ? isUnarmed(item) :
        item.type === "weapon" && item.system.equipped && (item.system.quantity ?? 1) > 0 && !isUnarmed(item))
        .flatMap(item => Array.from(item.system.activities ?? []).filter(activity => activity.attack &&
            !activity.activation?.type?.startsWith("reaction") && !(activity.uses?.max && activity.uses.value <= 0)));
}

function inRange(activity, source, target) {
    return globalThis.MidiQOL.checkActivityRange(activity, source, new Set([target]), false).result !== "fail";
}

async function useAttack(activity, target, cause) {
    return globalThis.MidiQOL.completeActivityUse(activity.uuid, {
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
                machinationsTouchOfDeath: cause
            }
        }
    }, {configure: false});
}

async function useDeathTouch(workflow) {
    if (workflow.aborted || workflow.activity?.midiProperties?.identifier !== deathTouchId || !cpr()) return;
    const source = workflow.token;
    const target = workflow.targets?.first();
    if (!source || !target || workflow.targets.size !== 1) {
        ui.notifications.warn("Death Touch requires one target and a token for the attacker.");
        return;
    }
    const strikes = weaponAttacks(workflow.actor, true);
    const strike = strikes.find(activity => inRange(activity, source, target));
    if (!strike) {
        ui.notifications.warn("Death Touch needs an Unarmed Strike activity that can reach the target.");
        return;
    }
    await useAttack(strike, target, deathTouchId);
}

function vecnaFallback(workflow) {
    return workflow.workflowOptions?.machinationsTouchOfDeath === "enemy";
}

function guardCPRSneakAttack() {
    for (const rules of ["legacy", "modern"]) {
        const sneakAttack = cpr().macroUtils.getMacro("sneakAttack", rules);
        for (const entry of sneakAttack?.midi?.actor ?? []) {
            if (entry.pass !== "damageRollComplete" || typeof entry.macro !== "function" || guardedSneakAttack.has(entry)) continue;
            const original = entry.macro;
            entry.macro = function (args) {
                if (!vecnaFallback(args.workflow)) return original.call(this, args);
            };
            guardedSneakAttack.add(entry);
        }
    }
}

function sneakDice(actor) {
    const {itemUtils} = cpr();
    const item = itemUtils.getItemByIdentifier(actor, "sneakAttack");
    const classId = (item && itemUtils.getConfig(item, "classIdentifier")) || "rogue";
    const scaleId = (item && itemUtils.getConfig(item, "scaleIdentifier")) || "sneak-attack";
    const scale = actor.system.scale?.[classId]?.[scaleId];
    if (scale?.number > 0 && scale.faces > 0) return {number: scale.number, faces: scale.faces};
    const rogueLevel = Number(actor.classes?.[classId]?.system?.levels) || 0;
    if (rogueLevel > 0) return {number: Math.ceil(rogueLevel / 2), faces: 6};
}

async function addAttackDamage(workflow) {
    if (!cpr() || !hitTokens(workflow).size || !workflow.damageRolls?.length || handledDamage.has(workflow)) return;
    const cause = workflow.workflowOptions?.machinationsTouchOfDeath;
    const tentacle = tentacleFor(workflow);
    const actor = tentacle?.actor ?? workflow.actor;
    if (!featureFor(actor) || (!tentacle && cause !== deathTouchId && cause !== "enemy")) return;
    handledDamage.add(workflow);
    const {workflowUtils} = cpr();
    if (tentacle || cause === deathTouchId) {
        await workflowUtils.bonusDamage(workflow, `${deathDice(totalLevel(actor))}d10[necrotic]`, {damageType: "necrotic"});
    } else {
        const dice = sneakDice(actor);
        const damageType = workflow.damageRolls[0]?.options?.type ?? workflow.defaultDamageType;
        if (dice && damageType) {
            await workflowUtils.bonusDamage(workflow, `${2 * dice.number}d${dice.faces}[${damageType}]`, {damageType});
        } else {
            await gmNote(actor, "Sneak Attack dice could not be read. Resolve the extra damage manually.");
        }
    }
}

function pierceNecroticResistance(workflow) {
    const activity = workflow.activity;
    const key = "idr.necrotic";
    const existing = activity?.midiProperties?.ignoreTraits;
    if (!existing || existing.has(key) || !hitTokens(workflow).size ||
        !(featureFor(workflow.actor) || tentacleFor(workflow))) return;
    const clone = activity.item.clone({}, {keepId: true});
    const attack = clone.system.activities.get(activity.id);
    if (!attack?.midiProperties?.ignoreTraits) return;
    attack.midiProperties.ignoreTraits.add(key);
    workflow.activity = attack;
}

async function grappleTendrilHits(workflow) {
    const hits = hitTokens(workflow);
    if (!hits.size || handledGrapples.has(workflow)) return;
    const tether = tentacleFor(workflow);
    if (!tether) return;
    handledGrapples.add(workflow);
    const {tokenUtils, effectUtils} = cpr();
    const {actor, feature, effect, tentacle} = tether;
    for (const target of hits) {
        if (!target.actor || tokenUtils.isGrappledBy(target, tentacle)) continue;
        await tokenUtils.grappleHelper(tentacle, target, feature, {noContest: true, flatDC: warlockDC(actor), ignoreSizeLimit: true});
        const grapple = effectUtils.getAllEffectsByIdentifier(tentacle.actor, "grappling")
            .find(entry => entry.flags?.[cprId]?.grapple?.tokenId === target.id);
        if (grapple) await effectUtils.addDependent(effect, [grapple]);
    }
}

function captureHP(actor, update, options) {
    if (update[hpPath] === undefined && foundry.utils.getProperty(update, hpPath) === undefined) return;
    if (!featureFor(actor)) return;
    const hp = actor.system.attributes.hp;
    options.mmmTouchOfDeathHP = {value: hp.value, max: hp.effectiveMax ?? hp.max};
}

function combatantFor(actor) {
    const find = combat => combat?.started && combat.combatants.find(entry => entry.actor?.uuid === actor.uuid);
    return find(game.combat) || (game.combats?.contents ?? []).map(find).find(Boolean);
}

function onHPChange(actor, _update, options) {
    if (game.users.activeGM?.id !== game.user.id || !options.mmmTouchOfDeathHP || !cpr() || !featureFor(actor)) return;
    const hp = actor.system.attributes.hp;
    const previous = options.mmmTouchOfDeathHP;
    if (!(previous.max > 0 && previous.value >= previous.max / 2 && hp.value < previous.value &&
        hp.value < (hp.effectiveMax ?? hp.max) / 2)) return;
    const combatant = combatantFor(actor);
    if (!combatant || handledCrossings.has(combatant) || combatant.getFlag(moduleId, bloodiedFlag)) return;
    handledCrossings.add(combatant);
    void resolveBloodied(actor, combatant).catch(error => console.error("Machinations could not resolve Touch of Death", error));
}

async function gmNote(actor, text) {
    const chat = ChatMessage.implementation;
    await chat.create({
        speaker: chat.getSpeaker({actor}),
        whisper: chat.getWhisperRecipients("GM").map(user => user.id),
        content: `<p><strong>Touched by Vecna</strong></p><p>${escape(text)}</p>`
    });
}

function reactionReady(actor) {
    return actor.system.attributes.hp.value > 0 && !globalThis.MidiQOL.hasUsedReaction(actor) &&
        !globalThis.MidiQOL.checkIncapacitated(actor, false, false);
}

function targetAndWeapons(source) {
    const disposition = source.document.disposition;
    const {FRIENDLY, HOSTILE} = CONST.TOKEN_DISPOSITIONS;
    if (disposition !== FRIENDLY && disposition !== HOSTILE) return;
    const attacks = weaponAttacks(source.actor);
    if (!attacks.length) return;
    const candidates = source.document.parent.tokens.contents
        .map(doc => doc.object)
        .filter(target => target?.actor && target.actor.uuid !== source.actor.uuid &&
            (target.document.disposition === FRIENDLY || target.document.disposition === HOSTILE) &&
            !target.actor.statuses.has("dead") && globalThis.MidiQOL.canSee(source, target))
        .map(target => ({target, ally: target.document.disposition === disposition,
            distance: globalThis.MidiQOL.getDistance(source, target, {wallsBlock: true, includeCover: true})}))
        .filter(entry => entry.distance >= 0)
        .sort((first, second) => Number(second.ally) - Number(first.ally) ||
            first.distance - second.distance || first.target.document.uuid.localeCompare(second.target.document.uuid));
    for (const entry of candidates) {
        const weapons = attacks.filter(activity => inRange(activity, source, entry.target));
        if (weapons.length) return {...entry, weapons};
    }
}

async function chooseWeapon(actor, choice) {
    const options = choice.weapons.map(activity =>
        `<option value="${escape(activity.uuid)}">${escape(activity.item.name)} (${escape(activity.name)})</option>`).join("");
    const content = `<section style="padding:14px;border:1px solid #8e6baa;border-radius:10px;background:linear-gradient(135deg,#271831,#15131d);color:#f1e7fa;overflow-wrap:anywhere">
        <h2 style="margin:0 0 8px;padding:0;border:0;color:#edc7ff">Touched by Vecna</h2>
        <p><strong>${escape(actor.name)}</strong> must spend their Reaction to attack <strong>${escape(choice.target.name)}</strong>, the nearest eligible ${choice.ally ? "ally" : "enemy"}.</p>
        ${choice.ally ? "" : "<p>On a hit, add twice the normal Sneak Attack dice.</p>"}
        <label for="mmm-death-touch-weapon">Weapon</label>
        <select id="mmm-death-touch-weapon" name="weapon" style="width:100%;max-width:100%">${options}</select>
    </section>`;
    const selected = await foundry.applications.api.DialogV2.wait({
        window: {title: "Touched by Vecna"},
        position: {width: 410},
        content,
        buttons: [{action: "attack", label: "Roll the Attack", default: true,
            callback: (_event, button) => button.form.elements.weapon.value}]
    });
    return choice.weapons.find(activity => activity.uuid === selected) ?? choice.weapons[0];
}

async function resolveBloodied(actor, combatant) {
    try {
        await combatant.setFlag(moduleId, bloodiedFlag, true);
    } catch (error) {
        handledCrossings.delete(combatant);
        throw error;
    }
    if (!reactionReady(actor)) return;
    const source = combatant.token?.object;
    if (!source || source.document.parent.id !== canvas.scene?.id || !canvas.ready) {
        await gmNote(actor, "Resolve the Reaction manually. The active GM is not viewing the encounter.");
        return;
    }
    const choice = targetAndWeapons(source);
    const reactionsBefore = Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0);
    await globalThis.MidiQOL.setReactionUsed(actor);
    if (Number(actor.getFlag("midi-qol", "actions")?.reactionsUsed ?? 0) <= reactionsBefore) {
        await gmNote(actor, "Midi-QOL did not record the Reaction. Mark it spent and resolve the attack manually.");
        return;
    }
    if (!choice) {
        await gmNote(actor, "The Reaction was spent. No visible creature was within range of an equipped weapon.");
        return;
    }
    const selected = await chooseWeapon(actor, choice);
    const weapon = weaponAttacks(actor).find(activity => activity.uuid === selected.uuid);
    if (!combatant.parent.started || !canvas.ready || canvas.scene?.id !== source.document.parent.id ||
        !source.document.parent.tokens.has(choice.target.id) || !globalThis.MidiQOL.canSee(source, choice.target) ||
        !weapon || !inRange(weapon, source, choice.target) || actor.system.attributes.hp.value <= 0 ||
        globalThis.MidiQOL.checkIncapacitated(actor, false, false)) {
        await gmNote(actor, "The encounter changed while the weapon was being chosen. Resolve the attack manually if it still applies.");
        return;
    }
    if (!choice.ally) guardCPRSneakAttack();
    const attack = await useAttack(weapon, choice.target, choice.ally ? "ally" : "enemy");
    if (!attack || attack.aborted || !attack.attackRoll) {
        await gmNote(actor, "The Reaction was spent, but the weapon attack did not complete. Resolve it manually if needed.");
        return;
    }
    if (!hitTokens(attack).size) return;
    const feature = featureFor(actor);
    const src = feature && String(cpr().itemUtils.getConfig(feature, "impactSound") ?? "").trim();
    if (src) {
        const recipients = game.users.filter(user => user.active && user.id !== game.user.id &&
            user.viewedScene === source.document.parent.id).map(user => user.id);
        await foundry.audio.AudioHelper.play({src, volume: 0.8}, recipients.length ? {recipients} : false);
    }
}

Hooks.once("ready", () => {
    const module = game.modules.get(moduleId);
    module.api = {...module.api, touchOfDeath: {use: useDeathTouch}};
    Hooks.on("midi-qol.DamageRollComplete", addAttackDamage);
    Hooks.on("midi-qol.preAllRollsComplete", pierceNecroticResistance);
    Hooks.on("midi-qol.preApplyDynamicEffects", grappleTendrilHits);
    Hooks.on("preUpdateActor", captureHP);
    Hooks.on("updateActor", onHPChange);
});
