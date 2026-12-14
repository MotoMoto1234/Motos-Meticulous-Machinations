import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

export async function offerEmbrace(spell, roll) {
    if (!roll || roll.hasAdvantage === roll.hasDisadvantage) return;
    let die = roll.dice.find(die => die.faces === 20);
    let pair = die?.results.filter(result => !result.rerolled);
    if (pair?.length !== 2 || pair[0].result !== pair[1].result) return;
    let activity = spell.system.activities.get("damageEntroEmbra");
    let actor = spell.actor;
    let available = () => actor.items.has(spell.id) && !MidiQOL.checkIncapacitated(actor, false, false) &&
        (!game.combat?.started || !MidiQOL.hasUsedReaction(actor)) &&
        !(actor.type === "character" && CONFIG.DND5E.spellcasting[spell.system.method]?.prepares && spell.system.prepared === 0) &&
        chrisPremades.utils.activityUtils.canUse(activity) &&
        (!activity.requiresSpellSlot || !activity.consumption.spellSlot ||
            Object.entries(actor.system.spells ?? {}).some(([key, slot]) =>
                (key === "pact" ? slot.level : Number(key.replace(/^spell/, ""))) >= spell.system.level && slot.value > 0));
    if (!activity || !available() || roll.entropicEmbraceOffered) return;
    roll.entropicEmbraceOffered = true;
    let user = ["blindroll", "gmroll", "selfroll"].includes(roll.options?.rollMode) ? game.user.id :
        chrisPremades.utils.socketUtils.firstOwner(actor, true);
    let config = {window: {title: "Entropic Embrace"}, modal: false,
        content: `<section style="background:#242039;color:#eee3ff;border-left:4px solid #ae85dc;padding:12px">Both d20s show ${pair[0].result}. Spend your reaction to embrace the Void?</section>`,
        buttons: [{action: "cast", label: "Cast Entropic Embrace"}, {action: "pass", label: "Let it pass", default: true}]};
    let Dialog = foundry.applications.api.DialogV2;
    let choice = user === game.user.id ? await Dialog.wait(config) : await Dialog.query(user, "wait", config);
    if (choice === "cast" && available()) await chrisPremades.utils.workflowUtils.completeActivityUse(activity,
        {midiOptions: {asUser: user}}, {configure: true});
}

export function recordTouch({workflow, ditem}) {
    if (workflow.aborted || ditem?.damageSelector !== "combinedDamage" || ditem.wasHit === false) return;
    let type = ditem.newHP > ditem.oldHP ? "healing" : ditem.healingAdjustedTotalDamage > 0 ? "necrotic" : null;
    if (!type) return;
    workflow.entropicEmbraceRows ??= new Map();
    workflow.entropicEmbraceRows.set(ditem.targetUuid, type);
}

export async function offerTouch({trigger, workflow}) {
    let effect = trigger.entity;
    let rows = workflow.entropicEmbraceRows;
    if (workflow.aborted || !rows?.size || workflow.entropicEmbraceOffered) return;
    workflow.entropicEmbraceOffered = true;
    let combat = game.combat;
    let turn = combat?.started ? [combat.id, combat.round, combat.turn].join(".") : null;
    let available = () => effect.parent?.effects.get(effect.id)?.active && (!turn ||
        (game.combat === combat && combat.combatant?.actor?.uuid === workflow.actor.uuid &&
        [combat.id, combat.round, combat.turn].join(".") === turn && effect.flags["chris-premades"]?.touchTurn !== turn));
    if (!available()) return;
    let choices = [];
    for (let [uuid, type] of rows) {
        let token = fromUuidSync(uuid)?.object;
        if (["character", "npc"].includes(token?.actor?.type)) choices.push({token, type});
    }
    if (!choices.length) return;
    let level = Math.max(1, trigger.castData?.castLevel ?? 1);
    let selected = await foundry.applications.api.DialogV2.wait({
        window: {title: "Entropic Embrace · Touch of the Void"}, modal: false,
        content: `<section style="background:#242039;color:#eee3ff;border-left:4px solid #ae85dc;padding:12px">Channel ${level}d4 into one creature you just damaged or healed.</section>`,
        buttons: [...choices.map(({token, type}, index) => ({action: String(index),
            label: foundry.utils.escapeHTML(token.name) + (type === "healing" ? " · Heal" : " · Necrotic")})),
            {action: "skip", label: "Let it pass", default: true}]
    });
    let choice = choices.find((_, index) => String(index) === selected);
    if (!choice || !available() || !choice.token.document.parent?.tokens.has(choice.token.id)) return;
    if (turn) await effect.update({"flags.chris-premades.touchTurn": turn});
    let roll = await chrisPremades.utils.rollUtils.damageRoll(level + "d4", workflow.actor, {type: choice.type});
    await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: workflow.actor}), flavor: "Touch of the Void"});
    await MidiQOL.applyTokenDamageMany([{token: choice.token, totalDamage: choice.type === "healing" ? -roll.total : roll.total,
        damageDetail: [{type: choice.type, value: roll.total, properties: new Set(["mgc"])}]}], workflow.item, {workflow});
}

registerItemMacros({identifier: "mmmEntropicEmbrace", name: "Entropic Embrace",
    midi: {actor: [{pass: "applyDamage", priority: 50, macro: recordTouch}, {pass: "rollFinished", priority: 50, macro: offerTouch}]}});

let afterTest = ({trigger}) => offerEmbrace(trigger.entity, trigger.roll);
let afterAttack = ({trigger, workflow}) => offerEmbrace(trigger.entity, workflow.attackRoll);
let post = [{pass: "post", priority: 50, macro: afterTest}];
registerItemMacros({identifier: "mmmEntropicEmbraceReaction", name: "Entropic Embrace Reaction",
    check: post, save: post, skill: post, toolCheck: post, midi: {actor: [{pass: "attackRollComplete", priority: 50, macro: afterAttack}]}});
