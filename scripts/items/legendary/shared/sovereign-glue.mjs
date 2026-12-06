import {registerItemMacros} from "../../shared/register-item-macros.mjs";

import {completed, effect, moduleId, state} from "../../../legendary-consumables.mjs";

async function endGlue(marker, options) {
    if (state(marker).glue && options["expiry-reason"] === "times-up:expired")
        await ChatMessage.create({
            speaker: ChatMessage.getSpeaker({actor: marker.parent}),
            content: "Sovereign Glue has set on " + foundry.utils.escapeHTML(state(marker).glue) + "."
        });
}

async function setGlue(workflow) {
    if (completed.has(workflow) || workflow.aborted) return;
    completed.add(workflow);
    let surface = [...workflow.targets].map((t) => t.name).join(", ");
    await effect(workflow.actor, workflow.item, "Sovereign Glue · setting", 60, {
        glue: surface || "the treated surface"
    });
}

function measureOnUpdate(item, changes) {
    if (!item.actor) return;
    if (changes.flags?.[moduleId]?.measureOunces) {
        let measured = item.flags[moduleId]?.measured;
        foundry.utils.setProperty(
            changes,
            "system.uses.max",
            measured ? String(item.system.uses.max) : String(2 + Math.floor(CONFIG.Dice.randomUniform() * 6))
        );
        if (measured) foundry.utils.setProperty(changes, "system.uses.spent", item.system.uses.spent);
        foundry.utils.setProperty(changes, "flags." + moduleId + ".measured", true);
    } else if (
        item.flags[moduleId]?.measured &&
        changes.system?.quantity === item.system.quantity - 1 &&
        changes.system?.uses?.spent === 0
    ) {
        changes.system.uses.max = String(2 + Math.floor(CONFIG.Dice.randomUniform() * 6));
    }
}

Hooks.on("preUpdateItem", measureOnUpdate);

export {endGlue, setGlue};

export function measureOunces(item) {
    if (item.flags[moduleId]?.measureOunces && !item.flags[moduleId]?.measured) {
        item.updateSource({
            "system.uses.max": String(2 + Math.floor(CONFIG.Dice.randomUniform() * 6)),
            ["flags." + moduleId + ".measured"]: true
        });
    }
}

async function onSetglue({workflow}) {
    return await setGlue(workflow);
}

registerItemMacros({
    identifier: "mmmLegendarySovereignGlue",
    name: "Sovereign Glue",
    midi: {
        item: [
            {pass: "rollFinished", priority: 50, macro: onSetglue}
        ]
    }
});
