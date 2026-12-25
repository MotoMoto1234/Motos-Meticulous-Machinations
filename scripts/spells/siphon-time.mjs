import {applySpellCurse} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

export async function siphonTime({workflow}) {
    if (workflow.aborted || workflow.siphonTimeResolved) return;
    workflow.siphonTimeResolved = true;
    let actor = workflow.actor;
    let old = Number(actor.flags.drakkenheim?.contamination ?? 0);
    let level = Math.min(6, old + 1);
    await chrisPremades.utils.genericUtils.update(actor, {"flags.drakkenheim.contamination": level});
    await ChatMessage.create({speaker: ChatMessage.getSpeaker({actor}), content: "Siphon Time · Contamination level " + level + "."});
    let concentration = chrisPremades.utils.effectUtils.getConcentrationEffect(actor, workflow.item);
    if (!concentration) return ui.notifications.warn("Siphon Time needs its concentration effect to bind the targets.");
    let failed = Array.from(workflow.failedSaves ?? []).filter(token => token.actor &&
        workflow.saveDisplayData?.some(row => row.target?.id === token.id && Number.isFinite(Number.parseFloat(row.rollTotal))));
    if (!failed.length) return;
    let dc = workflow.activity.save.dc.value;
    let casterEffect;
    if (failed.some(token => token.actor.uuid !== actor.uuid)) {
        casterEffect = await chrisPremades.utils.effectUtils.createEffect(actor, {
            name: "Siphon Time · Borrowed Action", img: workflow.item.img, origin: workflow.item.uuid,
            duration: {seconds: 60}, transfer: false,
            description: "Each turn take one extra action: one weapon attack, a one-action cantrip, Dash, Disengage, Hide, or Use an Object."
        }, {parentEntity: concentration, animate: false});
    }
    for (let target of failed) {
        let other = target.actor.uuid !== actor.uuid;
        let data = {
            name: "Siphon Time · Time Stolen", img: workflow.item.img, origin: workflow.item.uuid,
            duration: {seconds: 60}, transfer: false,
            description: "On your turn choose movement, an action, or a bonus action. Spend your action to attempt the Wisdom save again.",
            changes: [
                {key: "flags.midi-qol.actions.reactionsMax", mode: 5, value: "0", priority: 50},
                {key: "flags.midi-qol.OverTime", mode: 0, priority: 20,
                    value: "turn=start,label=Pull Back the Threads of Time,actionSave=dialog,rollType=save,saveAbility=wis,saveMagic=true,saveDC=" + dc}
            ]
        };
        applySpellCurse(workflow.item, data);
        await chrisPremades.utils.effectUtils.createEffect(target.actor, data,
            {parentEntity: other ? casterEffect ?? concentration : concentration, interdependent: other && !!casterEffect, animate: false});
    }
}

registerItemMacros({identifier: "mmmSiphonTime", name: "Siphon Time", midi: {item: [{pass: "rollFinished", priority: 50, macro: siphonTime}]}});
