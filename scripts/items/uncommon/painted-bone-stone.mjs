import {paintedStones, prepareStoneTrigger, resolveStoneTrigger} from "../../uncommon-consumables.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export function boneTriggers({active, confirmed, recordProtection, realDamage}) {
    let attacks = new WeakMap();

    function boneDamage(workflow, effect, row) {
        if (workflow.aborted || !workflow.activity?.attack || !active(effect, workflow.actor)) return;
        if (!row?.wasHit || row.damageSelector !== "combinedDamage") return;
        let target = [...confirmed(workflow)].find(token => token.document.uuid === row.targetUuid);
        if (!target?.actor) return;
        recordProtection(row, target.actor);
        let effects = attacks.get(workflow) ?? new Map();
        let rows = effects.get(effect.uuid) ?? new Map();
        rows.set(row.targetUuid, row);
        effects.set(effect.uuid, rows);
        attacks.set(workflow, effects);
    }

    let healed = new WeakSet();
    async function boneHealing(workflow, effect) {
        let rows = attacks.get(workflow)?.get(effect.uuid);
        if (!rows || healed.has(workflow) || workflow.aborted || !active(effect, workflow.actor)) return;
        let creatures = new Set();
        for (let token of confirmed(workflow)) {
            let actor = token.actor;
            if (actor && actor.type !== "vehicle" && chrisPremades.utils.actorUtils.typeOrRace(actor) !== "object"
                && realDamage(rows.get(token.document.uuid))) creatures.add(actor.uuid);
        }
        if (!creatures.size) return;
        healed.add(workflow);
        await workflow.actor.applyDamage(-workflow.actor.system.attributes.prof * creatures.size);
    }

    return {boneDamage, boneHealing};
}

async function onBonedamage({workflow, trigger, ditem}) {
    return await paintedStones.boneDamage(workflow, trigger.entity, ditem);
}

async function onBonehealing({workflow, trigger}) {
    return await paintedStones.boneHealing(workflow, trigger.entity);
}

registerItemMacros({
    identifier: "mmmUncommonPaintedBoneStone",
    name: "Painted Bone Stone",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareStoneTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveStoneTrigger}
        ]
    }
});

registerItemMacros({
    identifier: "mmmUncommonPaintedBoneStonePaintedBoneStoneEffect",
    name: "Painted Bone Stone",
    midi: {
        actor: [
            {pass: "applyDamage", priority: 50, macro: onBonedamage},
            {pass: "rollFinished", priority: 50, macro: onBonehealing}
        ]
    }
});
