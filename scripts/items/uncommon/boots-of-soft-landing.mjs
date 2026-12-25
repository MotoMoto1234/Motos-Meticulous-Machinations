import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {ask} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {distanceInFeet, sceneFeet, lengthUnit, feetLabel} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";

let scope = "motos-meticulous-machinations";
let pending = new WeakSet();

function fallDialog(available, previous, scene) {
    let unit = lengthUnit(scene?.grid?.units);
    let inputs = [
        [unit === "ft" ? "number" : "text", [{name: "distance", label: "Distance left to fall (" + unit + ")", options: {currentValue: sceneFeet(scene, previous?.remaining ?? 0)}}]],
        ["selectOption", [{name: "type", label: "Landing surface", options: {
            currentValue: previous?.type ?? "ground",
            options: ["ground", "water", "creature"].map(value => ({value, label: "CHRISPREMADES.Macros.Fall." + value[0].toUpperCase() + value.slice(1)}))
        }}]],
        ["checkbox", [{name: "update", label: "Update token elevation", options: {isChecked: previous?.update ?? true}}]]
    ];
    if (previous) inputs.push(["checkbox", [{name: "resume", label: `Continue the same fall (${feetLabel(previous.fallen, scene)} descended)`, options: {isChecked: true}}]]);
    return {
        title: "Boots of Soft Landing",
        content: `<span class="mmm-soft-landing"><i class="fa-solid fa-feather" aria-hidden="true"></i>
            <span><strong>${feetLabel(available, scene)}</strong> available this round</span></span>
            Enter the remaining drop. Use Fall again next round if still airborne.
            For a creature landing, target one creature on the final descent.`,
        inputs, buttons: "okCancel"
    };
}

async function landingEffect(item, token) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!itemUtils.getConfig(item, "playAnimation") || !globalThis.Sequence) return;
        let file = itemUtils.getConfig(item, "landingAnimation")?.trim();
        let opacity = Number(itemUtils.getConfig(item, "landingOpacity"));
        if (!file || opacity === 0) return;
        await new Sequence({softFail: true}).effect().file(file).atLocation(token).belowTokens()
            .scaleToObject(1.8).opacity(Number.isFinite(opacity) ? Math.clamp(opacity, 0, 100) / 100 : 0.8).play();
    } catch (error) {
        console.warn("Boots of Soft Landing animation unavailable", error);
    }
}

async function collision(actor, target, distance, valid) {
    let {actorUtils, genericUtils} = chrisPremades.utils;
    let sourceSize = actorUtils.getSize(actor);
    let targetSize = actorUtils.getSize(target.actor);
    if (!sourceSize || !targetSize) {
        genericUtils.notify("CHRISPREMADES.Macros.Fall.Tiny");
        return {};
    }
    let [save] = await target.actor.rollSavingThrow({ability: "dex"}, {}, {
        flavor: genericUtils.translate("CHRISPREMADES.Macros.Fall.Save"), skipDialog: true
    }) ?? [];
    if (!valid() || !Number.isFinite(save?.total)) return;
    if (save.total >= 15) return {};
    let dice = Math.min(20, Math.floor(distance / 10));
    let roll = await new CONFIG.Dice.DamageRoll(`floor(${dice}d6 / 2)`, actor.getRollData(), {type: "bludgeoning"}).evaluate();
    return {roll, prone: targetSize - sourceSize < 2};
}

async function descend(token, effect, actor, config) {
    let {genericUtils, effectUtils, workflowUtils} = chrisPremades.utils;
    let doc = token.document;
    let item = effect.parent;
    let elevation = doc.elevation;
    let combat = () => doc.inCombat && game.combat?.started ? game.combat : null;
    let encounter = combat();
    let round = encounter?.round;
    let state = () => doc.getFlag(scope, "softLanding");
    let start = structuredClone(state());
    let spent = encounter && start?.combat === encounter.id && start.round === round ? start.spent : 0;
    let scene = Number.isFinite(distanceInFeet(1, doc.parent)) ? doc.parent : null;
    let available = 60 - spent;
    if (available <= 0) return ui.notifications.info(`You have descended ${feetLabel(60, scene)} this round. Use Fall again next round.`);
    let previous = start?.remaining && start.item === item.id && start.elevation === elevation ? start : null;
    let valid = () => !config.workflow?.aborted && token.actor === actor && doc.parent === canvas.scene
        && doc.parent.tokens.get(doc.id) === doc && doc.elevation === elevation && foundry.utils.objectsEqual(state(), start)
        && combat() === encounter && encounter?.round === round && actor.items.get(item.id) === item
        && item.effects.get(effect.id) === effect && effect.active && effect.transfer;
    let choice = await ask({userId: game.user.id, valid, actorName: actor.name}, fallDialog(available, previous, scene), {notice: true, timeoutMultiplier: 2});
    if (!choice?.buttons || !valid()) return;
    let distance = distanceInFeet(Number(String(choice.distance).replace(",", ".")), scene);
    if (!Number.isFinite(distance) || distance <= 0 || distance > Number.MAX_SAFE_INTEGER ||
        (lengthUnit(scene?.grid?.units) === "ft" && !Number.isInteger(distance)) || !["ground", "water", "creature"].includes(choice.type)) {
        return ui.notifications.warn("Enter a positive distance and select a landing surface. Use whole numbers for feet.");
    }
    let step = Math.min(distance, available);
    let remaining = distance - step;
    let fallen = step + (previous && choice.resume ? previous.fallen : 0);
    let next = elevation;
    if (choice.update) {
        let feetPerUnit = distanceInFeet(1, doc.parent);
        if (!(feetPerUnit > 0)) return ui.notifications.warn("Unknown scene units. Uncheck Update token elevation to resolve the fall manually.");
        next -= step / feetPerUnit;
    }
    let target, impact;
    if (!remaining && choice.type === "creature" && fallen >= 10) {
        target = game.user.targets.first();
        if (game.user.targets.size !== 1 || !target?.actor || target.actor === actor) {
            return genericUtils.notify("CHRISPREMADES.Macros.Fall.Target", "info");
        }
        let recipient = target.actor;
        let stillTargeted = () => valid() && game.user.targets.size === 1 && game.user.targets.has(target)
            && target.actor === recipient && doc.parent.tokens.get(target.id) === target.document;
        impact = await collision(actor, target, fallen, stillTargeted);
        if (!impact || !stillTargeted()) return;
    }
    let update = {};
    if (choice.update) update.elevation = next;
    if (encounter || remaining) {
        update[`flags.${scope}.softLanding`] = {
            combat: encounter?.id ?? null, round: round ?? null, spent: spent + step,
            item: item.id, elevation: next, fallen, remaining, type: choice.type, update: choice.update
        };
    } else if (start) update[`flags.${scope}.-=softLanding`] = null;
    if (Object.keys(update).length) {
        await genericUtils.update(doc, update);
        if (choice.update && doc.elevation !== next) return ui.notifications.warn("Token elevation did not update. Check the landing before continuing.");
    }
    if (!remaining) void landingEffect(item, token);
    let speaker = ChatMessage.getSpeaker({token});
    let rollMode = config.workflow?.rollOptions?.rollMode ?? "roll";
    if (impact?.roll) {
        if (impact.prone) await effectUtils.applyConditions(target.actor, ["prone"]);
        await impact.roll.toMessage({speaker, flavor: "Fall onto a creature · Bludgeoning"}, {rollMode});
        await workflowUtils.applyDamage([target], impact.roll.total, "bludgeoning");
    }
    let result = remaining ? `${feetLabel(remaining, scene)} left. Use Fall again next round.` : "Landed safely on both feet.";
    let data = {speaker, content: `<p><strong>Boots of Soft Landing</strong> · Descended ${feetLabel(step, scene)} without damage. ${result}</p>`};
    ChatMessage.applyRollMode(data, rollMode);
    await ChatMessage.create(data);
}

async function softLanding({trigger, activity, actor, token, config}) {
    let effect = trigger.entity;
    if (chrisPremades.utils.genericUtils.getIdentifier(activity.item) !== "fall" || !effect.active
        || !effect.transfer || effect.parent.actor !== actor || activity.actor !== actor) return;
    if (pending.has(token.document)) return true;
    pending.add(token.document);
    try {
        await descend(token, effect, actor, config);
    } catch (error) {
        console.error("Boots of Soft Landing", error);
        ui.notifications.error("Could not finish the soft landing. Check the token and chat before retrying.");
    } finally {
        pending.delete(token.document);
    }
    return true;
}

registerItemMacros({
    identifier: "mmmBootsOfSoftLanding",
    name: "Boots of Soft Landing",
    midi: {actor: [{pass: "preTargeting", priority: 10, macro: softLanding}]}
});
