import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=c2c558221e75cd487e16";

async function hourlyDaylightCheck(trigger, genericUtils, socketUtils, dialogUtils) {
    let state = trigger.entity.flags["chris-premades"]?.photosynthetic;
    if (!state || trigger.entity.disabled) return;
    let recipient = trigger.entity.parent;
    let nextHour = state.nextHour;
    let end = Math.min(game.time.worldTime, state.expiresAt);
    let hours = Math.max(0, Math.floor((end - state.nextHour) / 3600) + 1);
    if (!hours) {
        if (game.time.worldTime >= state.expiresAt) await genericUtils.remove(trigger.entity);
        return;
    }
    let key = Symbol.for("myScripts.photosyntheticHourly");
    globalThis[key] ??= new Set();
    if (globalThis[key].has(trigger.entity.uuid)) return;
    globalThis[key].add(trigger.entity.uuid);
    try {
        let gm = game.users.get(socketUtils.gmID());
        if (!gm?.active || !gm.isGM) gm = game.users.find((user) => user.active && user.isGM);
        if (!gm) return;
        let name = recipient.name.replace(
            /[&<>]/g,
            (character) => ({"&": "&amp;", "<": "&lt;", ">": "&gt;"})[character]
        );
        let content = `<section style="background:linear-gradient(135deg,#193d2b,#52612c);border:1px solid #e1cb73;border-radius:12px;padding:20px;color:#fff7d6;line-height:1.6;">
        <div style="letter-spacing:3px;font-size:11px;color:#f2dc83;">A LITTLE LIGHT, A LITTLE LIFE</div>
        <h2 style="border:0;color:#fff7d6;"><i class="fas fa-sun"></i> Photosynthetic Skin</h2>
        <p><strong>${name}</strong> has ${hours} unresolved hourly check${hours === 1 ? "" : "s"}.</p>
        <p>${hours === 1 ? "Was this creature in qualifying daylight at that hour?" : "How many of those hour boundaries had qualifying daylight?"}</p>
        <p>Each approved hour restores 1 HP, up to maximum HP. Closing this window leaves the check pending.</p>
    </section>`;
        let approved;
        if (hours === 1) {
            let answer = await dialogUtils.buttonDialog(
                "Photosynthetic Skin - Daylight Check",
                content,
                [
                    ["Yes - restore 1 HP", "yes"],
                    ["No daylight - no healing", "no"]
                ],
                {userId: gm.id}
            );
            if (!answer) return;
            approved = answer === "yes" ? 1 : 0;
        } else {
            let answer = await dialogUtils.selectDialog(
                "Photosynthetic Skin - Missed Hours",
                content,
                {
                    label: "Hours in daylight",
                    name: "hours",
                    options: {
                        options: Array.from({length: hours + 1}, (_, index) => ({
                            value: String(index),
                            label: index + " hours (" + index + " HP)"
                        }))
                    }
                },
                {userId: gm.id}
            );
            if (answer === undefined || answer === null || answer === false) return;
            approved = Number(answer);
            if (!Number.isInteger(approved) || approved < 0 || approved > hours) return;
        }
        if (!recipient.effects.has(trigger.entity.id)) return;
        if (trigger.entity.flags["chris-premades"].photosynthetic.nextHour !== nextHour) return;
        if (approved) await recipient.applyDamage([{value: approved, type: "healing", properties: new Set()}]);
        await genericUtils.update(trigger.entity, {
            "flags.chris-premades.photosynthetic.nextHour": nextHour + hours * 3600
        });
        await ChatMessage.implementation.create({
            speaker: ChatMessage.implementation.getSpeaker({actor: recipient}),
            content: `<p><strong>Photosynthetic Skin:</strong> ${name} — ${approved} daylight hour${approved === 1 ? "" : "s"} approved out of ${hours}; ${approved} HP healing.</p>`
        });
        if (game.time.worldTime >= state.expiresAt) await genericUtils.remove(trigger.entity);
    } finally {
        globalThis[key].delete(trigger.entity.uuid);
    }
}

export async function daylightWarning(workflow, dialogUtils) {
    if (workflow.activity.id === "photoManualHeal1") return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient) {
        ui.notifications.warn("Choose one recipient for Photosynthetic Skin.");
        return true;
    }
    if (
        recipient.effects.some(
            (effect) => effect.flags["chris-premades"]?.info?.identifier === "photosyntheticSkinEffect"
        )
    ) {
        ui.notifications.warn("Photosynthetic Skin is already active on this creature.");
        return true;
    }
    let answer = await dialogUtils.buttonDialog(
        "Photosynthetic Skin - A Taste of Sunshine",
        `<section style="background:linear-gradient(135deg,#193d2b,#3e5d2d);border:1px solid #e1cb73;border-radius:12px;padding:20px;color:#fff7d6;line-height:1.6;">
    <h2 style="border:0;color:#fff7d6;"><i class="fas fa-leaf"></i> Drink in the Sun</h2>
    <p>This potion tastes like freshly cut grass. For <strong>24 hours</strong>, it restores <strong>1 HP at each hour boundary</strong> when the GM confirms daylight qualifies.</p>
    <p style="color:#ffe79b;"><strong>Daylight is required.</strong> Drinking it underground or at night may give no healing until conditions change.</p>
    <p>Drink the potion now?</p>
</section>`,
        [
            ["Drink - let the sunlight in", "drink"],
            ["Save the potion", "cancel"]
        ]
    );
    if (answer !== "drink") return true;
}

export async function confirmManualHour(workflow, dialogUtils) {
    if (workflow.activity.id !== "photoManualHeal1") return;
    let effect = workflow.actor.effects.find(
        (effect) => effect.flags["chris-premades"]?.info?.identifier === "photosyntheticSkinEffect"
    );
    let state = effect?.flags["chris-premades"]?.photosynthetic;
    if (!state || state.nextHour > Math.min(game.time.worldTime, state.expiresAt)) {
        ui.notifications.warn(
            "No unresolved Photosynthetic Skin hour is available. This fallback cannot heal the same hour twice."
        );
        return true;
    }
    let answer = await dialogUtils.buttonDialog(
        "Photosynthetic Skin - Manual Healing",
        '<section style="background:linear-gradient(135deg,#193d2b,#52612c);border:1px solid #e1cb73;border-radius:12px;padding:20px;color:#fff7d6;line-height:1.6;"><h2 style="border:0;color:#fff7d6;"><i class="fas fa-leaf"></i> A Little Light</h2><p>Confirm the GM has approved daylight for the oldest unresolved hourly check. This restores 1 HP and marks that hour resolved.</p></section>',
        [
            ["GM approved - heal 1 HP", "heal"],
            ["Cancel", "cancel"]
        ]
    );
    if (answer !== "heal") return true;
    workflow.photosyntheticHour = state.nextHour;
    workflow.photosyntheticEffectId = effect.id;
}

export async function resolveManualHour(workflow, genericUtils) {
    if (workflow.activity.id !== "photoManualHeal1") return;
    let effect = workflow.actor.effects.get(workflow.photosyntheticEffectId);
    if (!effect || effect.flags["chris-premades"].photosynthetic.nextHour !== workflow.photosyntheticHour) {
        workflow.aborted = true;
        ui.notifications.warn("That hourly check was already resolved. Manual healing canceled.");
        return;
    }
    await genericUtils.update(effect, {
        "flags.chris-premades.photosynthetic.nextHour": workflow.photosyntheticHour + 3600
    });
}

export async function beginPhotosyntheticSkin(workflow, effectUtils, itemUtils) {
    let photosyntheticFeature = {
        name: "Photosynthetic Skin (Active)",
        type: "feat",
        system: {
            description: {value: "", chat: ""},
            activities: {
                photoManualHeal1: {
                    type: "heal",
                    _id: "photoManualHeal1",
                    sort: 0,
                    activation: {type: "", value: null, override: true},
                    consumption: {targets: [], scaling: {allowed: false, max: ""}, spellSlot: false},
                    description: {},
                    duration: {units: "inst", override: true, concentration: false},
                    effects: [],
                    flags: {},
                    range: {units: "self", override: true},
                    target: {
                        template: {contiguous: false, units: "ft", type: ""},
                        affects: {type: "self", count: "1", choice: false},
                        override: true,
                        prompt: false
                    },
                    uses: {spent: 0, max: "", recovery: []},
                    visibility: {
                        level: {},
                        requireAttunement: false,
                        requireIdentification: false,
                        requireMagic: false
                    },
                    useConditionText: "",
                    useConditionReason: "",
                    effectConditionText: "",
                    macroData: {name: "", command: ""},
                    ignoreTraits: {idi: false, idr: false, idv: false, ida: false, idm: false},
                    midiProperties: {
                        ignoreTraits: [],
                        triggeredActivityId: "none",
                        triggeredActivityConditionText: "",
                        triggeredActivityTargets: "targets",
                        triggeredActivityRollAs: "self",
                        confirmTargets: "default",
                        automationOnly: false,
                        identifier: "",
                        autoConsume: false,
                        forceConsumeDialog: "default",
                        forceRollDialog: "default",
                        forceDamageDialog: "default",
                        autoTargetType: "any",
                        autoTargetAction: "default",
                        otherActivityCompatible: true,
                        otherActivityAsParentType: true,
                        displayActivityName: false,
                        rollMode: "default",
                        chooseEffects: false,
                        toggleEffect: false,
                        ignoreFullCover: false,
                        removeChatButtons: "default",
                        magicEffect: false,
                        magicDamage: false,
                        noConcentrationCheck: false,
                        skipConcentrationCheck: false,
                        autoCEEffects: "default",
                        triggeredActivityConsume: true,
                        triggeredActivityConfigure: true
                    },
                    isOverTimeFlag: false,
                    overTimeProperties: {
                        saveRemoves: true,
                        preRemoveConditionText: "",
                        postRemoveConditionText: "",
                        rollAs: "target"
                    },
                    otherActivityId: "none",
                    otherActivityAsParentType: true,
                    name: "Manual Daylight Healing",
                    healing: {
                        types: ["healing"],
                        custom: {enabled: true, formula: "1"},
                        scaling: {mode: "", number: 1}
                    }
                }
            },
            uses: {max: "", spent: 0, recovery: []},
            type: {value: ""}
        },
        flags: {
            "chris-premades": {
                info: {identifier: "photosyntheticSkinActive", version: "1.0"},
                macros: {midi: {item: ["mmmCommonPhotosyntheticSkinConfirmManualHour"]}}
            }
        }
    };
    if (workflow.aborted || workflow.activity.id === "photoManualHeal1") return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient) return;
    let template = workflow.item.effects.find(
        (effect) => effect.flags["chris-premades"]?.info?.identifier === "photosyntheticSkinEffect"
    );
    let data = template.toObject();
    delete data._id;
    data.flags["chris-premades"].photosynthetic = {
        nextHour: (Math.floor(game.time.worldTime / 3600) + 1) * 3600,
        expiresAt: game.time.worldTime + 86400
    };
    let effect = await effectUtils.createEffect(recipient, data, {identifier: "photosyntheticSkinEffect"});
    let feature = foundry.utils.deepClone(photosyntheticFeature);
    feature.img = workflow.item.img;
    feature.flags["chris-premades"].photosynthetic = {effectId: effect.id};
    await itemUtils.createItems(recipient, [feature], {parentEntity: effect, favorite: true});
}

async function onDaylightWarning({workflow}) {
    let {dialogUtils} = chrisPremades.utils;
    return await daylightWarning(workflow, dialogUtils);
}

async function onConfirmManualHour({workflow}) {
    let {dialogUtils} = chrisPremades.utils;
    return await confirmManualHour(workflow, dialogUtils);
}

async function onResolveManualHour({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    return await resolveManualHour(workflow, genericUtils);
}

async function onBeginPhotosyntheticSkin({workflow}) {
    let {effectUtils, itemUtils} = chrisPremades.utils;
    return await beginPhotosyntheticSkin(workflow, effectUtils, itemUtils);
}

async function onHourlyDaylightCheck({trigger}) {
    let {dialogUtils, genericUtils, socketUtils} = chrisPremades.utils;
    return await hourlyDaylightCheck(trigger, genericUtils, socketUtils, dialogUtils);
}

registerItemMacros({
    identifier: "mmmCommonPhotosyntheticSkin",
    name: "Photosynthetic Skin",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onDaylightWarning},
            {pass: "preItemRoll", priority: 50, macro: onConfirmManualHour},
            {pass: "damageRollComplete", priority: 50, macro: onResolveManualHour},
            {pass: "rollFinished", priority: 50, macro: onBeginPhotosyntheticSkin}
        ]
    }
});

registerItemMacros({
    identifier: "mmmCommonPhotosyntheticSkinPhotosyntheticSkinEffect",
    name: "Photosynthetic Skin",
    time: [
        {pass: "timeUpdated", priority: 50, macro: onHourlyDaylightCheck}
    ]
});

async function onConfirmManualHourGranted({workflow}) {
    let {dialogUtils} = chrisPremades.utils;
    if (workflow.activity.id !== "photoManualHeal1") return;
    let effect = workflow.actor.effects.find(effect => effect.flags["chris-premades"]?.info?.identifier === "photosyntheticSkinEffect");
    let state = effect?.flags["chris-premades"]?.photosynthetic;
    if (!state || state.nextHour > Math.min(game.time.worldTime, state.expiresAt)) {
        ui.notifications.warn("No unresolved Photosynthetic Skin hour is available. This fallback cannot heal the same hour twice.");
        return true;
    }
    let answer = await dialogUtils.buttonDialog("Photosynthetic Skin - Manual Healing", '<section style="background:linear-gradient(135deg,#193d2b,#52612c);border:1px solid #e1cb73;border-radius:12px;padding:20px;color:#fff7d6;line-height:1.6;"><h2 style="border:0;color:#fff7d6;"><i class="fas fa-leaf"></i> A Little Light</h2><p>Confirm the GM has approved daylight for the oldest unresolved hourly check. This restores 1 HP and marks that hour resolved.</p></section>', [["GM approved - heal 1 HP", "heal"], ["Cancel", "cancel"]]);
    if (answer !== "heal") return true;
    workflow.photosyntheticHour = state.nextHour;
    workflow.photosyntheticEffectId = effect.id;
}

async function onResolveManualHourGranted({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    if (workflow.activity.id !== "photoManualHeal1") return;
    let effect = workflow.actor.effects.get(workflow.photosyntheticEffectId);
    if (!effect || effect.flags["chris-premades"].photosynthetic.nextHour !== workflow.photosyntheticHour) {
        workflow.aborted = true;
        ui.notifications.warn("That hourly check was already resolved. Manual healing canceled.");
        return;
    }
    await genericUtils.update(effect, {"flags.chris-premades.photosynthetic.nextHour": workflow.photosyntheticHour + 3600});
}

registerItemMacros({
    identifier: "mmmCommonPhotosyntheticSkinConfirmManualHour",
    name: "Confirm Manual Hour",
    midi: {
        item: [
            {
                pass: "preItemRoll",
                priority: 50,
                macro: onConfirmManualHourGranted
            },
            {
                pass: "damageRollComplete",
                priority: 50,
                macro: onResolveManualHourGranted
            }
        ]
    }
});
