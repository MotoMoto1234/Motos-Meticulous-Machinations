import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";
import {spendReaction} from "../game-mechanics/reaction-casts.mjs?mmm=c2c558221e75cd487e16";
import {rangeInFeet, withinFeet} from "../lib/utilities/distance.mjs?mmm=c2c558221e75cd487e16";
import {claim} from "../lib/utilities/effect.mjs?mmm=c2c558221e75cd487e16";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=c2c558221e75cd487e16";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=c2c558221e75cd487e16";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=c2c558221e75cd487e16";
import {managed} from "../spells/counterspell-data.mjs?mmm=c2c558221e75cd487e16";

let identifier = "magicReflection", cpr = "chris-premades";

registerMedkitRule(identifier, [], (item, changes) => {
    let old = item.flags[cpr].config ?? {}, next = changes.flags[cpr];
    for (let {value} of next.customConfig) next.config[value] = old[value] ?? next.config[value];
});

function outcome(workflow, token) {
    let {activity, item, workflowOptions, targets} = workflow;
    if (workflow.aborted || workflowOptions.mmmReflected || workflowOptions.noProvokeReaction ||
        item.flags["midi-qol"]?.noProvokeReaction || targets.size !== 1 || !targets.has(token) ||
        activity.target?.template?.type || workflow.templateUuids?.length || workflowOptions.mmmDualTarget ||
        workflow.preSelectedTargets?.size > 1 && workflow.preSelectedTargets.has(token)) return;
    let magic = item.type === "spell" || activity.midiProperties?.magicEffect || activity.attack?.type?.classification === "spell";
    let uuid = token.document.uuid;
    if (magic && workflow.attackRoll && workflow.hitDisplayData?.[uuid]?.isHit === false &&
        !workflow.hitTargets.has(token) && !workflow.hitTargetsEC.has(token)) return "miss";
    let save = workflow.saveActivity;
    if (!save?.save || !workflow.tokenSaves?.[uuid] || !workflow.saves.has(token) || workflow.failedSaves.has(token)) return;
    if (magic) return "save";
    if (save.midiProperties?.magicEffect && !save.target?.template?.type) return "rider";
}

function available(item, token, source) {
    let actor = token.actor, scene = token.document.parent;
    if (!actor || !source?.actor || source.actor.uuid === actor.uuid || source.document.parent !== scene ||
        scene.tokens.get(source.id)?.object !== source || scene.tokens.get(token.id)?.object !== token ||
        actor.items.get(item.id) !== item || MidiQOL.checkIncapacitated(actor, false, false) ||
        chrisPremades.utils.actorUtils.hasUsedReaction(actor)) return false;
    let range = item.system.activities.get("utilityMreaction")?.range;
    if (!range) return false;
    let distance = chrisPremades.utils.tokenUtils.getDistance(token, source, {wallsBlock: false, checkCover: false});
    return withinFeet(distance, rangeInFeet(range, 120), scene);
}

async function animate(item, token, source) {
    if (!globalThis.Sequence || item.flags.autoanimations?.isEnabled) return;
    try {
        let config = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        let opacity = Math.clamp(Number(config("opacity")) / 100, 0, 1);
        if (!config("playAnimation") || !opacity) return;
        let shield = animationSource(config("mirrorFile")), beam = animationSource(config("beamFile"));
        if (!shield && !beam) return;
        let sequence = new Sequence();
        if (shield) sequence.effect().file(shield).atLocation(token).scaleToObject(1.8).opacity(opacity).tint(0xa2faff);
        if (beam) sequence.effect().file(beam).atLocation(token).stretchTo(source).opacity(opacity).delay(shield ? 250 : 0);
        await sequence.play();
    } catch (error) {
        console.warn("Magic Reflection animation unavailable", error);
    }
}

async function reflectedActivity(workflow, incoming, concealed) {
    let data = incoming.item.toObject();
    data._id = foundry.utils.randomID();
    data.name = "Magic Reflection · " + data.name;
    data.flags["midi-qol"] = {...data.flags["midi-qol"], syntheticItem: true};
    data.flags.autoanimations = {isEnabled: false, isCustomized: false, fromAmmo: false, version: 5};
    let premades = data.flags[cpr];
    if (premades?.macros?.midi) delete premades.macros.midi.item;
    if (premades?.embeddedMacros) premades.embeddedMacros = premades.embeddedMacros.filter(entry => entry.type !== "midi-item");
    if (premades?.embeddedActivityMacros) delete premades.embeddedActivityMacros;
    let activity = data.system.activities[incoming.id];
    activity.activation = {type: "special", override: true};
    activity.range = {units: "any", override: true};
    activity.target = {affects: {type: "creature", count: "1"}, template: {type: ""}, prompt: false, override: true};
    activity.attackRollPerTarget = "never";
    activity.friendlySave = "default";
    let description = data.system.description;
    if (description?.value?.toLowerCase().includes(game.i18n.localize("midi-qol.autoFailFriendly").toLowerCase())) description.value = "";
    for (let entry of Object.values(data.system.activities)) {
        entry.consumption = {targets: [], spellSlot: false};
        entry.midiProperties = {...entry.midiProperties, triggeredActivityConsume: false, confirmTargets: "never",
            autoTargetType: "none", ...(concealed ? {rollMode: "blindroll"} : {})};
    }
    let save = data.system.activities[workflow.saveActivity?.id]?.save;
    if (save && Number.isFinite(workflow.saveDC)) save.dc = {calculation: "", formula: String(workflow.saveDC)};
    let copy = await chrisPremades.utils.itemUtils.syntheticItem(data, workflow.actor);
    return copy.system.activities.get(activity._id);
}

async function reflect({workflow, trigger: {entity: item, token}}) {
    let result = outcome(workflow, token), source = workflow.token;
    if (!result || !available(item, token, source) || !claim(workflow, identifier)) return;
    let {actor, activity, chatCard} = workflow;
    let valid = () => workflow.token === source && source.actor === actor && workflow.activity === activity &&
        outcome(workflow, token) === result && available(item, token, source);
    if (!valid()) return;
    let concealed = token.document.hidden || source.document.hidden || chatCard?.blind || chatCard?.whisper?.length ||
        workflow.whisperAttackCard || ["blindroll", "gmroll", "selfroll"].includes(activity.midiProperties?.rollMode);
    let session = promptSession(token.actor, valid);
    if (concealed) session.rollMode = "blindroll";
    let escape = foundry.utils.escapeHTML;
    let incomingActivity = result === "rider" ? workflow.saveActivity : activity;
    let name = result === "rider" ? incomingActivity.name : workflow.item.name;
    let incoming = concealed ? "The incoming magic" : "<strong>" + escape(name) + "</strong>";
    let target = concealed ? "its source" : "<strong>" + escape(source.name) + "</strong>";
    let detail = result === "miss" ? "The attack missed." : "The save succeeded. Its normal consequences still apply.";
    let spend = {actorUuid: token.actor.uuid, action: identifier};
    let answer = await buttons(session, item.name,
        `<p>${incoming} targeted only ${escape(token.name)}. ${detail}</p><p>Spend your Reaction to reflect it back at ${target}?</p>`,
        [["Reflect", "use"], ["Decline", "decline"]], {spend, reaction: {feature: identifier, stage: "owner", img: item.img}});
    if (answer !== "use" || !valid()) return;
    let copy = await reflectedActivity(workflow, incomingActivity, concealed);
    if (!copy || !valid() || !await spendReaction(token.actor, identifier, spend.proof)) return;
    if (!concealed) void animate(item, token, source);
    let reflected = await chrisPremades.utils.workflowUtils.syntheticActivityRoll(copy, [source], {
        config: {consume: false, concentration: {begin: false}, scaling: copy.item.flags.dnd5e?.scaling ?? false},
        dialog: {configure: false},
        options: {
            proceedChecks: {checkComponents: false, checkUse: false},
            workflowOptions: {mmmReflected: true, [managed]: true, ignoreUserTargets: true, targetConfirmation: "never",
                notReaction: true, notBonusAction: true, noOnUseMacro: true, allowIncapacitated: true, killAnim: true}
        }
    }).catch(error => console.error("Magic Reflection failed", error));
    if (!reflected || reflected.aborted) ui.notifications.warn("Magic Reflection spent a Reaction. Resolve the reflected effect manually.");
    else {
        let flags = incomingActivity.item.flags;
        if (flags[cpr]?.macros?.midi?.item?.length || flags[cpr]?.embeddedActivityMacros?.[incomingActivity.id]?.length ||
            flags[cpr]?.embeddedMacros?.some(entry => entry.type === "midi-item") || flags["midi-qol"]?.onUseMacroName ||
            incomingActivity.macroData?.command) ui.notifications.info("Magic Reflection skipped casting macros. Check any scripted effects manually.");
    }
}

registerItemMacros({
    identifier: "mmmMagicReflection", name: "Magic Reflection", version: "1.0",
    midi: {actor: [{pass: "targetRollFinished", priority: 90, macro: reflect}]}
});
