import {withinFeet} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {damagedAmmunitionTarget, finishAmmunitionRiders, queueAmmunitionRider} from "../shared/selected-ammunition.mjs?mmm=809d70322e7e450942f5";
import {riderSave} from "../../lib/utilities/damage.mjs?mmm=809d70322e7e450942f5";

let moduleId = "motos-meticulous-machinations";
let packArrow = "Compendium." + moduleId + ".machinations-items.Item.WQ3DuKsUBvCv83xl";

function icebound(actor) {
    return actor.effects.find(effect => effect.active && effect.flags[moduleId]?.iceTrapping);
}

export async function trapInIce({workflow, macroItem: ammo, args}) {
    let pass = args[0].macroPass;
    if (workflow.aborted || !workflow.activity?.attack || workflow.ammunition?.uuid !== ammo.uuid) return;
    if (pass === "postRollFinished") return finishAmmunitionRiders(workflow);
    if (pass !== "preDamageApplication") return;
    let target = damagedAmmunitionTarget(workflow);
    if (!target || target.actor.type === "vehicle" || chrisPremades.utils.actorUtils.typeOrRace(target.actor) === "object") return;
    let activity = ammo.system.activities.get(ammo.flags["chris-premades"].activityIdentifiers.iceTrappingSave);
    if (!activity?.applicableEffects?.length) return;
    queueAmmunitionRider(workflow, target, async () => {
        let victim = target.actor;
        let {actorUtils, effectUtils} = chrisPremades.utils;
        if (actorUtils.checkTrait(victim, "ci", "restrained")) return;
        let total = await riderSave(workflow, ammo, victim, activity);
        if (!Number.isFinite(total) || total >= activity.save.dc.value || icebound(victim) || actorUtils.checkTrait(victim, "ci", "restrained")) return;
        let data = activity.applicableEffects[0].toObject();
        delete data._id;
        data.origin = workflow.item.uuid;
        let effect = await effectUtils.createEffect(victim, data);
        if (!effect) return;
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({token: target.document}),
            whisper: workflow.chatCard?.whisper, blind: workflow.chatCard?.blind,
            flags: {[moduleId]: {breakIce: effect.uuid}},
            content: '<button type="button" data-mmm-break-ice>Break the Ice · Athletics Action</button>'
        });
    });
}

function canReach(helper, victim) {
    if (!helper?.actor?.isOwner || MidiQOL.checkIncapacitated(helper.actor, false, false)) return false;
    return victim.getActiveTokens().some(target => {
        if (target === helper) return true;
        if (helper.document.parent !== target.document.parent) return false;
        let distance = chrisPremades.utils.tokenUtils.getDistance(helper, target, {wallsBlock: true});
        return withinFeet(distance, 5);
    });
}

async function breakIce(uuid) {
    let effect = await fromUuid(uuid);
    if (!effect?.active || !effect.flags[moduleId]?.iceTrapping) return ui.notifications.info("These ice bands are gone.");
    let [helper] = canvas.tokens.controlled;
    if (canvas.tokens.controlled.length !== 1 || !canReach(helper, effect.parent))
        return ui.notifications.warn("Select the trapped creature or one helper within reach.");
    let arrow = await fromUuid(packArrow);
    let check = arrow.system.activities.get(arrow.flags["chris-premades"].activityIdentifiers.breakIce);
    let result = await chrisPremades.utils.workflowUtils.syntheticActivityDataRoll(check.toObject(), arrow, helper.actor, [helper]);
    if (result && !result.aborted && result.saves?.has(helper) && effect.parent.effects.has(effect.id) && canReach(helper, effect.parent))
        await chrisPremades.utils.genericUtils.remove(effect);
}

Hooks.on("renderChatMessageHTML", (message, html) => {
    let uuid = message.flags?.[moduleId]?.breakIce;
    let button = uuid && html.querySelector("[data-mmm-break-ice]");
    if (!button) return;
    button.addEventListener("click", async () => {
        button.disabled = true;
        try { await breakIce(uuid); }
        finally { button.disabled = !fromUuidSync(uuid)?.active; }
    });
});
