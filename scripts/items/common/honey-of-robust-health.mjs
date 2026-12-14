import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

export async function validateHoneyRest(workflow) {
    if (workflow.activity?.id !== "utilityHonOfRoHe") return;
    if (!workflow.actor?.isOwner || !["character", "npc"].includes(workflow.actor.type)) {
        ui.notifications.warn("Use this item as the resting creature's owner or GM.");
        return true;
    }
    if (!game.user.isGM && !game.settings.get("dnd5e", "allowRests")) {
        ui.notifications.warn("The GM must allow Short Rests before this item can open one.");
        return true;
    }
}

export async function shortRestWithHoney(workflow) {
    if (workflow.aborted || workflow.activity?.id !== "utilityHonOfRoHe") return;
    if (!workflow.actor?.isOwner)
        return ui.notifications.warn("The recipient's owner or GM must use the honey to open their Short Rest.");
    let hookId = Hooks.on("dnd5e.preRollHitDie", (config) => {
        if (config.subject !== workflow.actor || config.modifyHitPoints === false) return;
        let hitDieRoll = config.rolls?.[0];
        if (!hitDieRoll?.parts?.length) return;
        hitDieRoll.parts[0] = hitDieRoll.parts[0].replace(/\b1d\d+(?![\dr])/i, (die) => die + "r<=2");
    });
    try {
        await workflow.actor.shortRest({dialog: true, chat: true, advanceTime: false});
    } finally {
        Hooks.off("dnd5e.preRollHitDie", hookId);
    }
}

async function onValidateHoneyRest({workflow}) {
    return await validateHoneyRest(workflow);
}

async function onShortRestWithHoney({workflow}) {
    return await shortRestWithHoney(workflow);
}

registerItemMacros({
    identifier: "mmmCommonHoneyOfRobustHealth",
    name: "Honey of Robust Health",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 0, macro: onValidateHoneyRest},
            {pass: "rollFinished", priority: 50, macro: onShortRestWithHoney}
        ]
    }
});
