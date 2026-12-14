import {itemBy, localToken, updateChanged, withLock} from "../../shared/permanent-companions.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {state, statePath, artificerLevel, intMod, ownerId, escape, online, isDead, living, distance, pair, panel, animate} from "./steel-defender.mjs?mmm=2fbf96c57a942fd1079a";

function magicWeapon(workflow) {
    return workflow.item.type === "weapon" && chrisPremades.utils.workflowUtils.isAttackType(workflow, "weaponAttack") &&
        workflow.item.system.properties?.has("mgc");
}

function battleReady(workflow) {
    if (!magicWeapon(workflow)) return;
    let attack = workflow.activity.attack;
    if (attack.flat || (attack.ability && !["str", "dex"].includes(attack.ability))) return;
    let baseline = attack.ability || workflow.activity.ability || "str";
    let abilities = [baseline, "int"];
    if (workflow.item.system.properties.has("fin")) abilities.push("dex");
    if (chrisPremades.utils.actorUtils.getBestAbility(workflow.actor, abilities) !== "int") return;
    let activity = workflow.activity.clone({"attack.ability": "int"}, {keepId: true});
    workflow.item = chrisPremades.utils.itemUtils.cloneItem(workflow.item, {[`system.activities.${activity.id}`]: activity});
    workflow.activity = workflow.item.system.activities.get(activity.id);
}

function improved(smith) {
    return artificerLevel(smith) >= 15 && Boolean(itemBy(smith, "battleSmithImprovedDefender"));
}

function combatTurn() {
    let combat = game.combat;
    if (!combat?.started) return null;
    return `${combat.uuid}:${combat.round}:${combat.turn}`;
}

function healRecipients(smithToken, hit, userId) {
    if (!smithToken) return [];
    let user = game.users.get(userId);
    return canvas.tokens.placeables.filter(target => {
        if (!target.actor || (target.document.hidden && !user?.isGM) ||
            (target.actor.system.attributes?.hp?.max ?? 0) <= 0 || isDead(target.actor)) return false;
        let feet = distance(hit, target);
        return feet >= 0 && feet <= 30 && (target === smithToken || chrisPremades.utils.tokenUtils.canSee(smithToken, target));
    });
}

let joltOffers = new WeakSet();

export async function arcaneJolt(workflow, fromDefender) {
    if (joltOffers.has(workflow)) return;
    if (workflow.aborted || !workflow.token || !workflow.activity.attack || !workflow.hitTargets.size) return;
    joltOffers.add(workflow);
    let smith = workflow.actor;
    if (fromDefender) {
        let bond = await pair(workflow.actor);
        if (!bond.smith || !state(bond.defender).built || !living(bond.defender) ||
            !workflow.token.document.actorLink) return;
        smith = bond.smith;
    } else if (!magicWeapon(workflow)) return;
    if (!living(smith) || MidiQOL.checkIncapacitated(smith, false)) return;
    let jolt = itemBy(smith, "battleSmithArcaneJolt");
    let turn = combatTurn();
    if (!jolt || jolt.system.uses.value <= 0 || (turn && state(jolt).lastJoltTurn === turn)) return;
    let userId = ownerId(smith);
    if (!online(userId)) return;
    await withLock(jolt.uuid, async () => {
        if (jolt.system.uses.value <= 0 || (turn && state(jolt).lastJoltTurn === turn)) return;
        let hit = workflow.hitTargets.first();
        if (workflow.hitTargets.size > 1) {
            let selection = await chrisPremades.utils.dialogUtils.selectTargetDialog("Arcane Jolt",
                panel("Choose the Triggering Hit", "<p>Choose which hit can carry Arcane Jolt this turn, or close this dialog to pass.</p>"),
                Array.from(workflow.hitTargets), {skipDeadAndUnconscious: false, displayDistance: false, userId});
            hit = selection?.[0];
            if (!hit) return;
        }
        let smithToken = fromDefender ? localToken(smith, workflow.token.document.parent) : workflow.token;
        let dice = improved(smith) ? "4d6" : "2d6";
        let recipients = healRecipients(smithToken, hit, userId);
        let buttons = [[`Destructive Energy (${dice} Force)`, "force"]];
        if (recipients.length) buttons.push([`Restorative Energy (${dice} healing)`, "healing"]);
        buttons.push(["Pass", "pass"]);
        let choice = await chrisPremades.utils.dialogUtils.buttonDialog("Arcane Jolt",
            panel("Channel Arcane Jolt", `<p><strong>${escape(workflow.token.name)}</strong> hit <strong>${escape(hit.name)}</strong>. Spend one of your ${jolt.system.uses.value} remaining uses to deal extra Force damage or heal a target within 30 feet of the hit.</p>`),
            buttons, {userId});
        if (!["force", "healing"].includes(choice)) return;
        let recipient;
        if (choice === "healing") {
            let selected = await chrisPremades.utils.dialogUtils.selectTargetDialog("Restorative Energy",
                panel("Route the Pulse", "<p>Choose a creature or object the Artificer can see within 30 feet of the creature that was struck.</p>"),
                recipients, {skipDeadAndUnconscious: false, displayDistance: false, userId});
            recipient = selected?.[0];
            if (!recipient || !healRecipients(smithToken, hit, userId).includes(recipient)) return;
        }
        if (workflow.aborted || !workflow.hitTargets.has(hit) || jolt.system.uses.value <= 0 ||
            (turn && (combatTurn() !== turn || state(jolt).lastJoltTurn === turn))) return;
        await updateChanged(jolt, {
            "system.uses.spent": Number(jolt.system.uses.spent ?? 0) + 1,
            [statePath("lastJoltTurn")]: turn
        });
        if (choice === "force") {
            if (workflow.damageRolls?.length && workflow.hitTargets.size === 1) {
                await chrisPremades.utils.workflowUtils.bonusDamage(workflow, dice + "[force]", {damageType: "force"});
            } else {
                let formula = workflow.isCritical ? await chrisPremades.utils.rollUtils.getCriticalFormula(dice + "[force]", workflow.activity.getRollData()) : dice + "[force]";
                let rolled = await new CONFIG.Dice.DamageRoll(formula, {}, {type: "force"}).evaluate();
                await chrisPremades.utils.workflowUtils.applyWorkflowDamage(workflow.token, rolled, "force", [hit], {flavor: "Arcane Jolt", sourceItem: jolt});
            }
            await animate(jolt, "joltDamageVisual", workflow.token, hit);
        } else {
            let rolled = await new CONFIG.Dice.DamageRoll(dice + "[healing]", {}, {type: "healing"}).evaluate();
            await chrisPremades.utils.workflowUtils.applyWorkflowDamage(smithToken, rolled, "healing", [recipient],
                {flavor: "Arcane Jolt: Restorative Energy", sourceItem: jolt});
            await animate(jolt, "joltHealVisual", recipient, recipient);
        }
    });
}

let deflectionKey = Symbol("battleSmith.deflection");

function canDeflect(workflow, defenderToken) {
    let defender = defenderToken.actor;
    if (defenderToken.document.hidden || !defenderToken.document.actorLink || !state(defender).built ||
        !living(defender) || MidiQOL.checkIncapacitated(defender, false) || workflow.token === defenderToken ||
        workflow.targets.has(defenderToken) || chrisPremades.utils.actorUtils.hasUsedReaction(defender)) return false;
    if (game.combat?.started && state(defender).reactionCombat === game.combat.uuid) return false;
    let feet = distance(defenderToken, workflow.token, true);
    return feet >= 0 && feet <= 5 && chrisPremades.utils.tokenUtils.canSee(defenderToken, workflow.token);
}

async function offerDeflect(workflow) {
    if (workflow.aborted || !workflow.token || !workflow.activity.attack || workflow.targets.size !== 1) return;
    let protectedToken = workflow.targets.first();
    if (!protectedToken?.actor || !living(protectedToken.actor)) return;
    let reactionApi = game.modules.get("motos-meticulous-machinations")?.api;
    let prompts = reactionApi?.prompts;
    if (!prompts || workflow[deflectionKey]) return;
    let phase = workflow.currentAction;
    let valid = () => !workflow.aborted && !workflow[deflectionKey] && workflow.currentAction === phase &&
        workflow.targets.has(protectedToken) && living(protectedToken.actor);
    let victimSession = prompts.promptSession(protectedToken.actor, valid);
    let scene = workflow.token.document.parent;
    for (let document of scene.tokens) {
        if (!document.actorLink || document.hidden) continue;
        let token = document.object;
        if (!token?.actor || state(token.actor).role !== "defender" || !canDeflect(workflow, token)) continue;
        let {smith, defender} = await pair(token.actor);
        let feature = itemBy(defender, "persistentSteelDeflect");
        if (!feature || isDead(smith) || (workflow.tracker.disadvantage.isActive && !improved(smith))) continue;
        let ready = () => valid() && !isDead(smith) && canDeflect(workflow, token);
        let controller = prompts.promptSession(defender, ready);
        let defenderName = escape(token.name);
        if (victimSession.userId !== controller.userId) {
            let request = await prompts.buttons(victimSession, "Request Deflect Attack",
                `<p><strong>${defenderName}</strong> can impose <strong>Disadvantage</strong> on this attack against ${escape(protectedToken.name)}.</p><p>The controller decides whether to spend the defender’s Reaction.</p>`,
                [["Request Protection", "request", {image: token.document.texture?.src}], ["Pass", "pass"]],
                {reaction: {feature: "persistentSteelDeflect", stage: "request", img: feature.img}});
            if (request !== "request") return;
        }
        let approved = await withLock(defender.uuid, async () => {
            if (!ready()) return false;
            let authorization = {actorUuid: defender.uuid, action: "persistentSteelDeflect"};
            let choice = await prompts.buttons(controller, "Deflect Attack",
                `<p>Spend ${defenderName}’s Reaction to impose <strong>Disadvantage</strong> on the attack against <strong>${escape(protectedToken.name)}</strong>?${improved(smith) ? " Improved Deflection also deals Force damage to the attacker." : ""}</p>`,
                [["Deflect the Attack", "deflect"], ["Decline", "pass"]],
                {spend: authorization, reaction: {feature: "persistentSteelDeflect", stage: "owner", img: feature.img}});
            if (choice !== "deflect" || !ready() || !await reactionApi.reactionCasts.spendReaction(defender, authorization.action, authorization.proof)) return false;
            if (game.combat?.started) await updateChanged(defender, {[statePath("reactionCombat")]: game.combat.uuid});
            workflow.tracker.disadvantage.add("battleSmithDeflectAttack", "Deflect Attack");
            workflow[deflectionKey] = {defenderToken: token, attacker: workflow.token,
                item: feature, retaliation: improved(smith) ? intMod(smith) : null};
            return true;
        });
        if (approved) return;
    }
}

async function finishDeflect(workflow) {
    let deflection = workflow[deflectionKey];
    if (!deflection || !workflow.attackRoll) return;
    delete workflow[deflectionKey];
    let {defenderToken, attacker, retaliation, item} = deflection;
    if (retaliation !== null) {
        let roll = await new CONFIG.Dice.DamageRoll("1d4 + @intelligence", {intelligence: retaliation}, {type: "force"}).evaluate();
        await chrisPremades.utils.workflowUtils.applyWorkflowDamage(defenderToken, roll, "force", [attacker],
            {flavor: "Improved Deflection", sourceItem: item});
    }
    await animate(item, "deflectVisual", defenderToken, defenderToken);
}

registerItemMacros({
    identifier: "mmmBattleSmithBattleReady", name: "Battle Ready",
    midi: {actor: [
        {pass: "preambleComplete", priority: 500, macro: ({workflow}) => battleReady(workflow)}
    ]}
});

registerItemMacros({
    identifier: "mmmBattleSmithArcaneJolt", name: "Arcane Jolt",
    midi: {actor: [
        {pass: "damageRollComplete", priority: 50, macro: ({workflow}) => arcaneJolt(workflow, false)},
        {pass: "attackRollComplete", priority: 50, macro: ({workflow}) => { if (!workflow.activity.hasDamage) return arcaneJolt(workflow, false); }}
    ]}
});

registerItemMacros({
    identifier: "mmmPersistentSteelDeflect", name: "Deflect Attack",
    midi: {actor: [
        {pass: "scenePreAttackRollConfig", priority: 50, macro: ({workflow}) => offerDeflect(workflow)},
        {pass: "sceneAttackRollComplete", priority: 50, macro: ({workflow}) => finishDeflect(workflow)}
    ]}
});
