import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function onClassifyBlastRecipients({workflow}) {
    let {actorUtils, effectUtils, workflowUtils} = chrisPremades.utils;
    if (workflow.aborted || workflow.resuscitationBombRecipients) return;
    let clearedConditions = new Set(["incapacitated", "stunned", "unconscious", "stable"]);
    let bleedingRules = CONFIG.statusEffects.some(status => status.id === "bleeding-out");
    let recipients = [];
    let savingTargets = [];
    for (let target of workflow.targets) {
        if (!target.actor) continue;
        let actor = target.actor;
        let activeEffects = actorUtils.getEffects(actor).filter(effect => effect.active);
        let conditions = new Set(actor.statuses);
        for (let effect of activeEffects) {
            for (let condition of effectUtils.getConditions(effect)) conditions.add(condition);
        }
        let named = name => activeEffects.some(effect => effect.name.toLowerCase() === name);
        let atZero = actor.system.attributes.hp.value === 0;
        let death = actor.system.attributes.death;
        if (conditions.has("dead") || named("dead") || (atZero && death?.failure >= 3)) continue;
        let bleeding = conditions.has("bleeding-out") || named("bleeding out");
        let stable = conditions.has("stable") || named("stable") || death?.success >= 3;
        let nativeDown = atZero && !bleedingRules && !bleeding && !stable && Boolean(death)
            && (conditions.has("unconscious") || named("unconscious") || death.success > 0 || death.failure > 0);
        let dying = atZero && !stable && (bleeding || nativeDown);
        let impaired = stable || Array.from(clearedConditions).some(condition => conditions.has(condition));
        recipients.push({target, dying, impaired, preserveDowned: atZero && !bleedingRules && !bleeding});
        if (!dying && !impaired) savingTargets.push(target);
    }
    workflow.resuscitationBombRecipients = recipients;
    await workflowUtils.updateTargets(workflow, savingTargets);
}

async function onResuscitateEligibleCreatures({workflow}) {
    let {actorUtils, effectUtils, genericUtils} = chrisPremades.utils;
    if (workflow.aborted || workflow.resuscitationBombResolved) return;
    workflow.resuscitationBombResolved = true;
    let removable = new Set(["incapacitated", "stunned", "unconscious", "stable"]);
    let conditionKeys = new Set(["macro.CE", "macro.CUB", "macro.StatusEffect", "StatusEffect"]);
    let results = [];
    let escape = value => String(value).replace(/[&<>]/g, character => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]);
    for (let {target, dying, impaired, preserveDowned} of workflow.resuscitationBombRecipients ?? []) {
        let recipient = target.actor;
        if (impaired) {
            for (let effect of actorUtils.getEffects(recipient).filter(effect => effect.active && !effect.flags.dae?.autoCreated)) {
                let conditions = effectUtils.getConditions(effect);
                let name = effect.name.toLowerCase();
                let toRemove = new Set(removable);
                if (preserveDowned && (conditions.has("unconscious") || name === "unconscious")) toRemove.delete("unconscious");
                if (name !== "stable" && !Array.from(conditions).some(condition => toRemove.has(condition))) continue;
                if (!effect.parent.effects.has(effect.id)) continue;
                let preserve = name === "bleeding out" || conditions.has("bleeding-out") || conditions.has("dead") ||
                    (conditions.has("unconscious") && !toRemove.has("unconscious")) ||
                    conditions.has(CONFIG.specialStatusEffects.CONCENTRATING);
                if (preserve) {
                    await genericUtils.update(effect, {
                        statuses: Array.from(effect.statuses).filter(status => !toRemove.has(status)),
                        changes: effect.changes.filter(change => !(conditionKeys.has(change.key) && toRemove.has(change.value.toLowerCase()))),
                        "flags.chris-premades.conditions": (effect.flags["chris-premades"]?.conditions ?? []).filter(condition => !toRemove.has(condition.toLowerCase()))
                    });
                } else await genericUtils.remove(effect);
            }
            results.push(escape(target.name) + ": resolved Incapacitated, Stunned, Unconscious, and Stable cleanup. A 0 HP status that tracks dying was preserved.");
        }
        if (dying && !recipient.effects.some(effect => effect.active && effect.flags["chris-premades"]?.info?.identifier === "resuscitationDeathAdvantage")) {
            let data = workflow.item.effects.get("resusDeathAdv001").toObject();
            delete data._id;
            await effectUtils.createEffect(recipient, data, {identifier: "resuscitationDeathAdvantage"});
            results.push(escape(target.name) + ": advantage on the next Death Saving Throw.");
        }
    }
    if (results.length) await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({token: workflow.token}),
        content: "<p><strong>Resuscitation Bomb</strong></p><ul>" + results.map(result => "<li>" + result + "</li>").join("") + "</ul>"});
}

async function onConsumeDeathSaveAdvantage({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    if (!trigger.config?.hookNames?.includes("deathSave")) return;
    if (!trigger.roll) return;
    await genericUtils.remove(trigger.entity);
}

registerItemMacros({
    identifier: "mmmRareResuscitationBomb",
    name: "Resuscitation Bomb",
    midi: {
        item: [
            {pass: "preambleComplete", priority: 1, macro: onClassifyBlastRecipients},
            {pass: "rollFinished", priority: 50, macro: onResuscitateEligibleCreatures}
        ]
    }
});

registerItemMacros({
    identifier: "mmmRareResuscitationBombResuscitationNextDeathSaveEffect",
    name: "Resuscitation Bomb",
    save: [
        {pass: "post", priority: 100, macro: onConsumeDeathSaveAdvantage}
    ]
});
