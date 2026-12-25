import {registerItemMacros} from "../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {claim} from "../../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {changeRisk, feature, privateRoll, rangedWeapon} from "./risk.mjs?mmm=4f20b322f76d35425579";
import "./trick-shot.mjs?mmm=4f20b322f76d35425579";
import "./deflection.mjs?mmm=4f20b322f76d35425579";
import "./pinball.mjs?mmm=4f20b322f76d35425579";
import "./gut-shot.mjs?mmm=4f20b322f76d35425579";
import "./counter-mage.mjs?mmm=4f20b322f76d35425579";

async function recover(actor, reason, hidden) {
    if (!await changeRisk(actor, -1)) return;
    await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({actor}),
        content: "<strong>Dire Gambit</strong> · Regained one Risk Die for " + reason + "."
    }, {rollMode: hidden ? "gmroll" : "publicroll"});
}

Hooks.on("createChatMessage", async (message, options, userId) => {
    if (userId !== game.user.id || !message.getFlag("core", "initiativeRoll") || !message.rolls?.length) return;
    let actor = ChatMessage.implementation.getSpeakerActor(message.speaker);
    if (actor && feature(actor, "direGambit")) await recover(actor, "rolling initiative", message.blind || message.whisper?.length);
});

async function critical({workflow}) {
    if (workflow.aborted || !workflow.attackRoll || !workflow.isCritical || !workflow.hitTargets?.size ||
        !claim(workflow, "direGambit")) return;
    await recover(workflow.actor, "a critical hit", privateRoll(workflow));
}

let damageParts = new WeakMap();

Hooks.on("dnd5e.preRollDamage", config => {
    let workflow = config.workflow;
    if (!workflow || !rangedWeapon(workflow.item) || config.subject?.uuid !== workflow.activity.uuid ||
        !feature(workflow.actor, "overkill")) return;
    let part = config.rolls.find(roll => roll.base) ?? config.rolls[0];
    if (part) damageParts.set(workflow, part);
});

async function overkill({workflow}) {
    if (workflow.aborted || !rangedWeapon(workflow.item) || !workflow.attackRoll ||
        !(workflow.hitTargets?.size || workflow.hitTargetsEC?.size)) return;
    let part = damageParts.get(workflow);
    let roll = workflow.damageRolls?.[0];
    if (!part || !roll || !claim(roll, "overkill")) return;
    let ability = workflow.activity.ability;
    let mod = part.data.mod ?? workflow.actor.system.abilities[ability]?.mod;
    let included = part.parts.some(term => /@mod\b/.test(term) || (ability && String(term).includes("@abilities." + ability + ".mod")));
    let damageType = roll.options.type ?? workflow.defaultDamageType;
    if (!damageType || (!included && (!Number.isFinite(mod) || mod === 0))) return;
    await chrisPremades.utils.workflowUtils.bonusDamage(workflow, included ? "1d8" : String(mod), {damageType, ignoreCrit: !included});
}

registerItemMacros({identifier: "direGambit", name: "Dire Gambit", version: "1.0",
    midi: {actor: [{pass: "attackRollComplete", priority: 95, macro: critical}]}});
registerItemMacros({identifier: "overkill", name: "Overkill", version: "1.0",
    midi: {actor: [{pass: "damageRollComplete", priority: 45, macro: overkill}]}});
