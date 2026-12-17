import {withinFeet, lengthUnit, feetLabel} from "../../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

export async function validatePixieDustRecipient(workflow, tokenUtils) {
    if (!["utilityPixieDust", "pixieDustOther01"].includes(workflow.activity?.id)) return;
    let target = workflow.targets.first();
    if (workflow.targets.size !== 1 || !target?.actor) {
        ui.notifications.warn("Target exactly one creature to receive Pixie Dust.");
        return true;
    }
    if (workflow.activity.id === "pixieDustOther01") {
        if (!workflow.token || target.actor.uuid === workflow.actor.uuid) {
            ui.notifications.warn("Sprinkle On Other requires another creature and a source token on the scene.");
            return true;
        }
        let distance = tokenUtils.getDistance(workflow.token, target, {wallsBlock: true, checkCover: true});
        if (!withinFeet(distance, 5) || !tokenUtils.canSee(workflow.token, target)) {
            ui.notifications.warn(`The recipient must be visible and within ${feetLabel(5)}.`);
            return true;
        }
    }
}

export async function applyPixieDust(workflow, effectUtils, genericUtils) {
    if (workflow.aborted || !["utilityPixieDust", "pixieDustOther01"].includes(workflow.activity?.id)) return;
    let target = workflow.targets.first();
    if (workflow.targets.size !== 1 || !target?.actor) return;
    
    
    let existing = effectUtils.getEffectByIdentifier(target.actor, "pixieDustFlight");
    if (existing) {
        await genericUtils.update(existing, {
            disabled: false,
            "duration.seconds": 60,
            "duration.startTime": game.time.worldTime,
            "duration.rounds": null,
            "duration.turns": null,
            "duration.startRound": null,
            "duration.startTurn": null,
            "duration.combat": null,
            "flags.times-up.-=durationSeconds": null,
            "flags.chris-premades.pixieDust.-=expires": null,
            "flags.chris-premades.pixieDust.tokenUuid": target.document.uuid,
            "flags.chris-premades.macros": {effect: ["mmmUncommonPixieDustPixieDustSafeLanding"]}
        });
        return;
    }
    await effectUtils.createEffect(
        target.actor,
        {
            name: "Pixie Dust",
            img: workflow.item.img,
            origin: workflow.item.uuid,
            description: "",
            duration: {seconds: 60, startTime: game.time.worldTime},
            changes: [
                {key: "system.attributes.movement.fly", value: "30", mode: 4, priority: 20},
                {key: "system.attributes.movement.hover", value: "true", mode: 5, priority: 20}
            ],
            flags: {
                "chris-premades": {
                    pixieDust: {tokenUuid: target.document.uuid},
                    macros: {effect: ["mmmUncommonPixieDustPixieDustSafeLanding"]}
                }
            }
        },
        {identifier: "pixieDustFlight"}
    );
}

async function onValidatePixieDustRecipient({workflow}) {
    let {tokenUtils} = chrisPremades.utils;
    return await validatePixieDustRecipient(workflow, tokenUtils);
}

async function onApplyPixieDust({workflow}) {
    let {effectUtils, genericUtils} = chrisPremades.utils;
    return await applyPixieDust(workflow, effectUtils, genericUtils);
}

registerItemMacros({
    identifier: "mmmUncommonPixieDust",
    name: "Pixie Dust",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: onValidatePixieDustRecipient},
            {pass: "rollFinished", priority: 50, macro: onApplyPixieDust}
        ]
    }
});

async function onPixieDustSafeLanding({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    let {DialogApp} = chrisPremades;
    let tokenDocument = await fromUuid(trigger.entity.flags["chris-premades"].pixieDust.tokenUuid);
    if (!tokenDocument) return;
    let response = await DialogApp.dialog("Pixie Dust: Safe Landing", "If the creature is airborne, enter the elevation of the ground beneath it and confirm. It lands on its feet without falling damage. Cancel if no landing is needed. On a multi-level map, use that floor's elevation.", [
        ["text", [{label: "Landing elevation (" + lengthUnit(tokenDocument.parent.grid?.units) + ")", name: "elevation", options: {currentValue: 0}}]]
    ], "okCancel");
    let elevation = String(response?.elevation ?? "").trim().replace(",", ".");
    if (!response?.buttons || !elevation || !Number.isFinite(Number(elevation))) return;
    await genericUtils.update(tokenDocument, {elevation: Number(elevation)});
    await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({token: tokenDocument.object}),
        content: "<p>Pixie Dust ends: the creature lands safely on its feet, taking no falling damage.</p>"
    });
}

registerItemMacros({
    identifier: "mmmUncommonPixieDustPixieDustSafeLanding",
    name: "Pixie Dust safe landing",
    effect: [
        {
            pass: "deleted",
            priority: 50,
            macro: onPixieDustSafeLanding
        }
    ]
});
