import {withinFeet, feetLabel} from "../../lib/utilities/distance.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

export async function prepareHealingTouch(workflow, effectUtils, itemUtils) {
    let healingTouchFeature = {
        name: "Healing Touch",
        type: "feat",
        img: "icons/magic/life/heart-hand-gold-green.webp",
        system: {
            description: {value: ""},
            uses: {spent: 0, max: "1", recovery: []},
            activities: {
                healTouchUse0001: {
                    _id: "healTouchUse0001",
                    type: "heal",
                    name: "Healing Touch",
                    activation: {type: "bonus", value: 1, override: true},
                    consumption: {
                        targets: [{type: "itemUses", target: "", value: "1", scaling: {mode: ""}}],
                        spellSlot: false,
                        scaling: {allowed: false}
                    },
                    range: {value: 5, units: "ft", override: true},
                    target: {
                        affects: {type: "creature", count: "1", choice: false},
                        template: {},
                        override: true,
                        prompt: true
                    },
                    effects: [],
                    healing: {
                        number: 2,
                        denomination: 4,
                        bonus: "",
                        types: ["healing"],
                        custom: {enabled: false},
                        scaling: {mode: ""}
                    },
                    uses: {spent: 0, max: "", recovery: []},
                    midiProperties: {confirmTargets: "always"}
                }
            }
        },
        flags: {
            "chris-premades": {
                info: {identifier: "potionHealingTouchAbility", version: "1.0"},
                macros: {midi: {item: ["mmmCommonPotionOfHealingTouchCheckHealingTouch"]}}
            }
        }
    };
    if (workflow.aborted) return;
    let data = workflow.item.effects.get("healTouchReady01").toObject();
    delete data._id;
    data.duration.startTime = game.time.worldTime;
    data.flags["chris-premades"].healingTouch = {expiresAt: game.time.worldTime + 3600};
    let effect = await effectUtils.createEffect(workflow.actor, data, {identifier: "healingTouchReady"});
    let feature = foundry.utils.deepClone(healingTouchFeature);
    feature.flags["chris-premades"].healingTouch = {effectUuid: effect.uuid};
    await itemUtils.createItems(workflow.actor, [feature], {parentEntity: effect, favorite: true});
    ui.notifications.info(
        `Healing Touch is ready: use its Bonus Action to heal one creature within ${feetLabel(5)} for 2d4 HP. Expires in one hour.`
    );
}

export async function checkPreparedHealingTouch(workflow) {
    let existing = workflow.actor.effects.find(
        (effect) => effect.active && effect.flags["chris-premades"]?.info?.identifier === "healingTouchReady"
    );
    if (existing) {
        ui.notifications.warn(
            "Healing Touch is already prepared. Use it or let it expire before applying another dose."
        );
        workflow.aborted = true;
    }
}

async function onCheckPreparedHealingTouch({workflow}) {
    return await checkPreparedHealingTouch(workflow);
}

async function onPrepareHealingTouch({workflow}) {
    let {effectUtils, itemUtils} = chrisPremades.utils;
    return await prepareHealingTouch(workflow, effectUtils, itemUtils);
}

registerItemMacros({
    identifier: "mmmCommonPotionOfHealingTouch",
    name: "Potion of Healing Touch",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: onCheckPreparedHealingTouch},
            {pass: "rollFinished", priority: 50, macro: onPrepareHealingTouch}
        ]
    }
});

async function onCheckHealingTouch({workflow}) {
    let {genericUtils, tokenUtils} = chrisPremades.utils;
    let effect = await fromUuid(workflow.item.flags["chris-premades"]?.healingTouch?.effectUuid);
    if (!effect?.active || game.time.worldTime >= effect.flags["chris-premades"].healingTouch.expiresAt) {
        workflow.aborted = true;
        if (effect) await genericUtils.remove(effect);
        ui.notifications.warn("Healing Touch has expired.");
        return;
    }
    let target = workflow.targets.first();
    if (workflow.targets.size !== 1 || !target?.actor || !workflow.token) {
        workflow.aborted = true;
        ui.notifications.warn("Use a token on the scene and target exactly one creature for Healing Touch. You can target yourself.");
        return;
    }
    let distance = tokenUtils.getDistance(workflow.token, target, {wallsBlock: true});
    if (!withinFeet(distance, 5)) {
        workflow.aborted = true;
        ui.notifications.warn(`Healing Touch requires a creature you can touch within ${feetLabel(5)}.`);
    }
}

async function onExpendHealingTouch({workflow}) {
    let {genericUtils} = chrisPremades.utils;
    if (workflow.aborted || !workflow.damageRolls?.length) return;
    let effect = await fromUuid(workflow.item.flags["chris-premades"]?.healingTouch?.effectUuid);
    if (effect) await genericUtils.remove(effect);
}

registerItemMacros({
    identifier: "mmmCommonPotionOfHealingTouchCheckHealingTouch",
    name: "Check Healing Touch",
    midi: {
        item: [
            {
                pass: "preItemRoll",
                priority: 50,
                macro: onCheckHealingTouch
            },
            {
                pass: "rollFinished",
                priority: 50,
                macro: onExpendHealingTouch
            }
        ]
    }
});
