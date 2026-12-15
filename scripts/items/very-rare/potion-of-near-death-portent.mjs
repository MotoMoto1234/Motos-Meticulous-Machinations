import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

async function onDefyNearDeathPortent({workflow, trigger, ditem}) {
    let {actorUtils, dialogUtils, genericUtils, rollUtils, socketUtils, tokenUtils, workflowUtils} = chrisPremades.utils;
    if (workflow.aborted || !ditem || !ditem.isHit || ditem.oldHP <= 0 || ditem.newHP > 0 || ditem.hpDamage <= 0) return;
    let portent = trigger.entity;
    let recipient = trigger.token.actor;
    let canSpend = () => recipient.effects.get(portent.id) === portent
        && portent.active && portent.updateDuration().remaining > 0
        && !actorUtils.hasUsedReaction(recipient) && !tokenUtils.checkIncapacitated(trigger.token);
    if (!canSpend()) return;
    let owner = socketUtils.firstOwner(recipient);
    if (!owner?.active) return;
    let escape = value => String(value).replace(/[&<>]/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]);
    let content = `<section style="box-sizing:border-box;padding:20px;border:1px solid #bda969;border-radius:14px;background:linear-gradient(145deg,#20232b,#45434b,#29262a);color:#f4efdf;line-height:1.6;overflow-wrap:anywhere;">
    <div style="font-size:10px;letter-spacing:3px;color:#e4cc8c;">NEAR-DEATH PORTENT</div>
    <h2 style="border:0;color:#f7df9f;">The Golden Thread Trembles</h2>
    <p><strong>${escape(recipient.name)}</strong>, you recognize the moment from your vision. This damage would reduce you to <strong>0 HP</strong>.</p>
    <p>Spend your <strong>Reaction</strong> and expend the portent to roll <strong>1d20</strong>, with no modifiers?</p>
    <p><strong>10–20:</strong> Take no damage; keep your HP and temporary HP.<br><strong>1–9:</strong> Take damage, but remain at <strong>1 HP</strong>.</p>
    <p style="color:#d4cabc;font-size:12px;">Declining preserves the portent until you use it or its one-hour duration ends.</p>
</section>`;
    let approved = await dialogUtils.buttonDialog("Near-Death Portent — Defy the Vision", content,
        [["Seize the golden thread — use Reaction", "use"], ["Let the moment pass", "decline"]], {userId: owner.id});
    if (approved !== "use" || workflow.aborted || !canSpend()) return;
    let roll = await rollUtils.rollDice("1d20");
    if (workflow.aborted || !canSpend()) return;
    await actorUtils.setReactionUsed(recipient);
    if (roll.total >= 10) {
        workflowUtils.negateDamageItemDamage(ditem);
        ditem.healingAdjustedTotalDamage = 0;
    } else {
        let damage = ditem.oldHP - 1 + ditem.oldTempHP;
        let nonDamageTypes = new Set(["healing", "temphp", "midi-none", "vitality", "maximum"]);
        let appliedEntry = ditem.damageDetail.find(entry => !nonDamageTypes.has(entry.type) && entry.value > 0);
        let rawEntry = ditem.rawDamageDetail.find(entry => !nonDamageTypes.has(entry.type) && entry.value > 0);
        workflowUtils.setDamageItemDamage(ditem, damage, true);
        if (appliedEntry) {
            ditem.damageDetail.forEach(entry => entry.value = 0);
            appliedEntry.value = damage;
        }
        if (rawEntry) {
            ditem.rawDamageDetail.forEach(entry => entry.value = 0);
            rawEntry.value = damage;
        }
        ditem.newHP = 1;
        ditem.newTempHP = 0;
        ditem.hpDamage = ditem.oldHP - 1;
        ditem.tempDamage = ditem.oldTempHP;
        ditem.healingAdjustedTotalDamage = damage;
    }
    await genericUtils.remove(portent);
    await roll.toMessage({speaker: ChatMessage.implementation.getSpeaker({token: trigger.token}),
        flavor: `<strong>Near-Death Portent — ${escape(recipient.name)}</strong><br>${roll.total >= 10 ? "The vision shatters. No damage is taken." : "The golden thread holds. Damage leaves you at 1 HP."} Reaction spent; portent expended.`});

}

registerItemMacros({
    identifier: "mmmVeryRarePotionOfNearDeathPortentNearDeathPortentEffect",
    name: "Potion of Near-Death Portent",
    midi: {
        actor: [
            {pass: "targetApplyDamage", priority: 100, macro: onDefyNearDeathPortent}
        ]
    }
});
