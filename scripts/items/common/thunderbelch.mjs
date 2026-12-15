import {withinFeet, feetLabel} from "../../lib/utilities/distance.mjs?mmm=809d70322e7e450942f5";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=809d70322e7e450942f5";

export async function checkThunderbelchRecipient(workflow) {
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient) {
        ui.notifications.warn("Choose one creature to receive Thunderbelch.");
        return true;
    }
    if (recipient.items.some((item) => item.flags["chris-premades"]?.thunderbelch?.stage === "pending")) {
        ui.notifications.warn("That creature already has a Thunderbelch building.");
        return true;
    }
}

export async function drinkThunderbelch(workflow, itemUtils) {
    let thunderbelchFeature = {
        name: "Thunderbelch (Building Pressure)",
        type: "feat",
        effects: [],
        system: {
            description: {value: "", chat: ""},
            activities: {
                thunderRelease01: {
                    type: "save",
                    _id: "thunderRelease01",
                    sort: 0,
                    activation: {type: "action", value: 1, condition: "", override: true},
                    consumption: {
                        targets: [{type: "itemUses", target: "", value: "1", scaling: {mode: ""}}],
                        spellSlot: false,
                        scaling: {allowed: false}
                    },
                    description: {},
                    duration: {units: "inst", override: true, concentration: false},
                    effects: [],
                    flags: {},
                    range: {units: "self", override: true},
                    target: {
                        affects: {type: "creature", choice: false},
                        template: {type: ""},
                        override: true,
                        prompt: false
                    },
                    uses: {spent: null, recovery: []},
                    visibility: {
                        level: {},
                        requireAttunement: false,
                        requireIdentification: false,
                        requireMagic: false
                    },
                    damage: {
                        parts: [
                            {
                                number: 3,
                                denomination: 8,
                                bonus: "",
                                types: ["thunder"],
                                custom: {enabled: false, formula: ""},
                                scaling: {mode: "", number: null, formula: ""}
                            }
                        ],
                        onSave: "half",
                        critical: {allow: false, bonus: ""}
                    },
                    save: {ability: ["con"], dc: {calculation: "", formula: "14"}},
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
                        confirmTargets: "never",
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
                    friendlySave: "default",
                    name: "Release Thunderbelch"
                }
            },
            uses: {max: "1", spent: 0, recovery: []},
            type: {value: ""}
        },
        flags: {
            "chris-premades": {
                info: {identifier: "thunderbelchRelease", version: "1.0"},
                macros: {midi: {item: ["mmmCommonThunderbelchCheckBelchTiming"]}, combat: ["mmmCommonThunderbelchCheckBelchTiming"], time: ["mmmCommonThunderbelchCheckBelchTiming"]}
            }
        }
    };
    if (workflow.aborted) return;
    let recipient = workflow.targets.first()?.actor;
    if (workflow.targets.size !== 1 || !recipient) return;
    let delay = await new Roll("1d4").evaluate();
    await delay.toMessage({
        speaker: ChatMessage.implementation.getSpeaker({actor: recipient}),
        flavor: "Thunderbelch - Rounds until eruption"
    });
    let feature = foundry.utils.deepClone(thunderbelchFeature);
    feature.img = workflow.item.img;
    let combat = game.combat?.started ? game.combat : null;
    feature.flags["chris-premades"].thunderbelch = {
        stage: "pending",
        dueTime: game.time.worldTime + delay.total * 6,
        combatId: combat?.id ?? null,
        dueRound: combat ? combat.round + delay.total : null
    };
    await itemUtils.createItems(recipient, [feature], {favorite: true});
    ui.notifications.info("Thunderbelch is building: release it as an Action in " + delay.total + " rounds.");
}

async function onCheckThunderbelchRecipient({workflow}) {
    return await checkThunderbelchRecipient(workflow);
}

async function onDrinkThunderbelch({workflow}) {
    let {itemUtils} = chrisPremades.utils;
    return await drinkThunderbelch(workflow, itemUtils);
}

registerItemMacros({
    identifier: "mmmCommonThunderbelch",
    name: "Thunderbelch",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onCheckThunderbelchRecipient},
            {pass: "rollFinished", priority: 50, macro: onDrinkThunderbelch}
        ]
    }
});

async function onCheckBelchTiming({trigger, workflow, token}) {
    let {tokenUtils, workflowUtils} = chrisPremades.utils;
    let state = trigger.entity.flags["chris-premades"]?.thunderbelch;
    if (state?.stage !== "pending" || !workflow.token) {
        ui.notifications.warn("No pending Thunderbelch is available, or the drinker has no token.");
        return true;
    }
    let combat = game.combats.get(state.combatId);
    let currentCombat = workflow.token.combatant?.combat;
    if (combat?.started ? combat.round < state.dueRound : game.time.worldTime < state.dueTime) {
        ui.notifications.warn("Thunderbelch is not ready yet.");
        return true;
    }
    if (currentCombat?.started && currentCombat.combatant?.actor?.uuid !== workflow.actor.uuid) {
        ui.notifications.warn("Release Thunderbelch on the drinker's turn.");
        return true;
    }
    let targets = canvas.tokens.placeables.filter(token => {
        if (!token.actor || token.actor.uuid === workflow.actor.uuid || !["character", "npc"].includes(token.actor.type)) return false;
        let distance = tokenUtils.getDistance(workflow.token, token, {wallsBlock: true});
        return withinFeet(distance, 10);
    });
    await workflowUtils.updateTargets(workflow, targets);
}

async function onResolveThunderbelch({trigger, workflow}) {
    let {effectUtils, genericUtils} = chrisPremades.utils;
    
    if (workflow.aborted || workflow.thunderbelchResolved) return;
    let state = trigger.entity.flags["chris-premades"]?.thunderbelch;
    if (state?.stage !== "pending") return;
    workflow.thunderbelchResolved = true;
    let combat = workflow.token?.combatant?.combat;
    let activeCombat = combat?.started ? combat : null;
    let created = [];
    for (let target of workflow.failedSaves) {
        if (!target.actor || target.actor.system.traits.ci.value.has("deafened")) continue;
        let effect = await effectUtils.createEffect(target.actor, {
            name: "Thunderbelch: Deafened", img: workflow.item.img, description: "", transfer: false,
            statuses: ["deafened"], changes: [], duration: {},
            flags: {"chris-premades": {info: {identifier: "thunderbelchDeafened", version: "1.0"},
                thunderbelch: {combatId: activeCombat?.id ?? null, expiresAt: game.time.worldTime + 12},
                macros: {time: ["mmmCommonThunderbelchDeafenedOutsideCombatExpiry"]}}}
        }, {identifier: "thunderbelchDeafened"});
        if (effect) created.push(effect.uuid);
    }
    await genericUtils.update(trigger.entity, {"flags.chris-premades.thunderbelch": {
        ...state, stage: "released", effectUuids: created, cleanupRound: activeCombat ? activeCombat.round + 1 : null,
        cleanupCombatId: activeCombat?.id ?? null, cleanupTime: game.time.worldTime + 12
    }});
}

async function onThunderbelchDueTurn({trigger}) {
    let {actorUtils, dialogUtils, genericUtils, socketUtils, workflowUtils} = chrisPremades.utils;
    let state = trigger.entity.flags["chris-premades"]?.thunderbelch;
    if (state?.stage !== "pending") return;
    let combat = game.combats.get(state.combatId);
    let token = actorUtils.getFirstToken(trigger.entity.actor);
    if (!token) return;
    let currentCombat = token.combatant?.combat;
    if (combat?.started) {
        if (combat.round < state.dueRound || combat.combatant?.actor?.uuid !== trigger.entity.actor.uuid) return;
    } else {
        if (game.time.worldTime < state.dueTime) return;
        if (currentCombat?.started && currentCombat.combatant?.actor?.uuid !== trigger.entity.actor.uuid) return;
    }
    let promptKey = currentCombat?.started ? currentCombat.id + ":" + currentCombat.round + ":" + currentCombat.turn : "outsideCombat";
    if (state.lastPrompt === promptKey) return;
    await genericUtils.update(trigger.entity, {"flags.chris-premades.thunderbelch.lastPrompt": promptKey});
    let owner = socketUtils.firstOwner(trigger.entity.actor);
    if (!owner?.active) return;
    let choice = await dialogUtils.buttonDialog("Thunderbelch - Critical Pressure", `<section style="background:radial-gradient(ellipse at top,#654123,#201526);border:1px solid #e8bb63;border-radius:14px;padding:22px;color:#fff0cd;line-height:1.6;text-align:center;">
    <div style="letter-spacing:3px;font-size:11px;color:#ffd87b;">FIZZ. RUMBLE. OH NO.</div>
    <h2 style="color:#fff0cd;border:0;"><i class="fas fa-bolt"></i> Something Has to Give</h2>
    <p>The pressure in your stomach has reached legendary proportions.</p>
    <p><strong>You must use your Action to release the belch this turn.</strong></p>
    <p>Everyone else within ${feetLabel(10)} faces a <strong>DC 14 Constitution save</strong>: 3d8 Thunder damage and Deafened on a failure; half damage on a success.</p>
</section>`, [["Release the Belch - Action", "release"], ["I'll resolve it from my sheet", "sheet"]], {userId: owner.id});
    if (choice !== "release") return;
    await workflowUtils.syntheticActivityRoll(trigger.entity.system.activities.get("thunderRelease01"), [], {
        userId: owner.id, consumeUsage: true, consumeResources: true,
        options: {configureDialog: false}
    });
}

async function onThunderbelchDueTime({trigger}) {
    let {actorUtils, dialogUtils, genericUtils, socketUtils, workflowUtils} = chrisPremades.utils;
    let state = trigger.entity.flags["chris-premades"]?.thunderbelch;
    if (state?.stage !== "pending") return;
    let combat = game.combats.get(state.combatId);
    let token = actorUtils.getFirstToken(trigger.entity.actor);
    if (!token) return;
    let currentCombat = token.combatant?.combat;
    if (combat?.started) {
        if (combat.round < state.dueRound || combat.combatant?.actor?.uuid !== trigger.entity.actor.uuid) return;
    } else {
        if (game.time.worldTime < state.dueTime) return;
        if (currentCombat?.started && currentCombat.combatant?.actor?.uuid !== trigger.entity.actor.uuid) return;
    }
    let promptKey = currentCombat?.started ? currentCombat.id + ":" + currentCombat.round + ":" + currentCombat.turn : "outsideCombat";
    if (state.lastPrompt === promptKey) return;
    await genericUtils.update(trigger.entity, {"flags.chris-premades.thunderbelch.lastPrompt": promptKey});
    let owner = socketUtils.firstOwner(trigger.entity.actor);
    if (!owner?.active) return;
    let choice = await dialogUtils.buttonDialog("Thunderbelch - Critical Pressure", `<section style="background:radial-gradient(ellipse at top,#654123,#201526);border:1px solid #e8bb63;border-radius:14px;padding:22px;color:#fff0cd;line-height:1.6;text-align:center;">
    <div style="letter-spacing:3px;font-size:11px;color:#ffd87b;">FIZZ. RUMBLE. OH NO.</div>
    <h2 style="color:#fff0cd;border:0;"><i class="fas fa-bolt"></i> Something Has to Give</h2>
    <p>The pressure in your stomach has reached legendary proportions.</p>
    <p><strong>You must use your Action to release the belch this turn.</strong></p>
    <p>Everyone else within ${feetLabel(10)} faces a <strong>DC 14 Constitution save</strong>: 3d8 Thunder damage and Deafened on a failure; half damage on a success.</p>
</section>`, [["Release the Belch - Action", "release"], ["I'll resolve it from my sheet", "sheet"]], {userId: owner.id});
    if (choice !== "release") return;
    await workflowUtils.syntheticActivityRoll(trigger.entity.system.activities.get("thunderRelease01"), [], {
        userId: owner.id, consumeUsage: true, consumeResources: true,
        options: {configureDialog: false}
    });
}

async function onEndDeafnessNextTurn({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    let thunderbelchTurnEnd = true;
    let state = trigger.entity.flags["chris-premades"]?.thunderbelch;
    if (state?.stage !== "released") return;
    let combat = game.combats.get(state.cleanupCombatId);
    if (combat?.started) {
        if (!thunderbelchTurnEnd || trigger.previousRound < state.cleanupRound) return;
    } else if (game.time.worldTime < state.cleanupTime) return;
    for (let uuid of state.effectUuids ?? []) {
        let effect = await fromUuid(uuid);
        if (effect) await genericUtils.remove(effect);
    }
    if (trigger.entity.actor.items.has(trigger.entity.id)) await genericUtils.remove(trigger.entity);
}

async function onCleanupOutsideCombat({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    let thunderbelchTurnEnd = false;
    let state = trigger.entity.flags["chris-premades"]?.thunderbelch;
    if (state?.stage !== "released") return;
    let combat = game.combats.get(state.cleanupCombatId);
    if (combat?.started) {
        if (!thunderbelchTurnEnd || trigger.previousRound < state.cleanupRound) return;
    } else if (game.time.worldTime < state.cleanupTime) return;
    for (let uuid of state.effectUuids ?? []) {
        let effect = await fromUuid(uuid);
        if (effect) await genericUtils.remove(effect);
    }
    if (trigger.entity.actor.items.has(trigger.entity.id)) await genericUtils.remove(trigger.entity);
}

registerItemMacros({
    identifier: "mmmCommonThunderbelchCheckBelchTiming",
    name: "Check Belch Timing",
    midi: {
        item: [
            {
                pass: "preItemRoll",
                priority: 50,
                macro: onCheckBelchTiming
            },
            {
                pass: "rollFinished",
                priority: 50,
                macro: onResolveThunderbelch
            }
        ]
    },
    combat: [
        {
            pass: "turnStart",
            priority: 50,
            macro: onThunderbelchDueTurn
        },
        {
            pass: "turnEnd",
            priority: 50,
            macro: onEndDeafnessNextTurn
        }
    ],
    time: [
        {
            pass: "timeUpdated",
            priority: 50,
            macro: onThunderbelchDueTime
        },
        {
            pass: "timeUpdated",
            priority: 50,
            macro: onCleanupOutsideCombat
        }
    ]
});

async function onDeafenedOutsideCombatExpiry({trigger}) {
    let {genericUtils} = chrisPremades.utils;
    let state = trigger.entity.flags["chris-premades"]?.thunderbelch;
    if (!state || game.combats.get(state.combatId)?.started) return;
    if (game.time.worldTime >= state.expiresAt) await genericUtils.remove(trigger.entity);
}

registerItemMacros({
    identifier: "mmmCommonThunderbelchDeafenedOutsideCombatExpiry",
    name: "Deafened Outside Combat Expiry",
    time: [
        {
            pass: "timeUpdated",
            priority: 50,
            macro: onDeafenedOutsideCombatExpiry
        }
    ]
});
