import {dispelAmmunition} from "../uncommon/shared/dispelling-arrows.mjs";
import {goadAmmunition} from "../uncommon/shared/goading-arrows.mjs";
import {anchorAmmunition} from "../uncommon/arrow-of-anchoring.mjs";
import {leechAmmunition} from "../uncommon/shared/dried-leech-arrows.mjs";
import {treantAmmunition} from "../uncommon/treant-arrow.mjs";
import {prismaticAmmunition} from "../uncommon/shared/prismatic-arrows.mjs";
import {rustAmmunition} from "../uncommon/rust-arrow.mjs";
import {voidAmmunition} from "../uncommon/shared/void-arrow.mjs";
import {claim, confirmed, state, utils} from "../../uncommon-consumables.mjs";

import {damagedTarget, finishDamage, observeDamage} from "./applied-ammunition-damage.mjs";

let rules;

export async function ammunition(workflow, ammo, pass) {
    if (workflow.aborted || !workflow.activity?.attack || !ammo?.uuid || workflow.ammunition?.uuid !== ammo.uuid)
        return;
    rules ??= {
        dispel: dispelAmmunition,
        goad: goadAmmunition,
        anchor: anchorAmmunition,
        leech: leechAmmunition,
        treant: treantAmmunition,
        prismatic: prismaticAmmunition,
        rust: rustAmmunition,
        void: voidAmmunition
    };
    let rule = rules[state(ammo).uncommonAmmo];
    let hits = confirmed(workflow);
    if (!rule || !hits.size || (rule.ranged && workflow.activity.attack.type?.value !== "ranged")) return;
    if (pass === "preDamageApplication") {
        let target = rule.damage && damagedTarget(workflow);
        if (target && eligible(rule, target.actor))
            observeDamage(workflow, target, workflow.damageItem, () => rule.postRollFinished(workflow, ammo, target, target.actor));
        return;
    }
    if (!Object.hasOwn(rule, pass) || typeof rule[pass] !== "function" || !claim(workflow, "ammo:" + pass)) return;
    if (pass !== "postRollFinished") return rule[pass](workflow, hits);
    if (rule.damage) return finishDamage(workflow);
    for (let target of hits) {
        let actor = target.actor;
        if (!actor || !eligible(rule, actor)) continue;
        await rule.postRollFinished(workflow, ammo, target, actor);
    }
}

function eligible(rule, actor) {
    return !rule.creature || (actor.type !== "vehicle" && utils().actorUtils.typeOrRace(actor) !== "object");
}
