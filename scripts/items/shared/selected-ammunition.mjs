import {dispelAmmunition} from "../uncommon/shared/dispelling-arrows.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {goadAmmunition} from "../uncommon/shared/goading-arrows.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {anchorAmmunition} from "../uncommon/arrow-of-anchoring.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {leechAmmunition} from "../uncommon/shared/dried-leech-arrows.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {treantAmmunition} from "../uncommon/treant-arrow.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prismaticAmmunition} from "../uncommon/shared/prismatic-arrows.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {rustAmmunition} from "../uncommon/rust-arrow.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {voidAmmunition} from "../uncommon/shared/void-arrow.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {hasAttackDamagePart, confirmed} from "../../lib/utilities/damage.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {claim, state} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";

let rules;
let riders = new WeakMap();

export function damagedAmmunitionTarget(workflow, hits = confirmed(workflow)) {
    let row = workflow.damageItem;
    if (row?.damageSelector !== "combinedDamage" || !row.wasHit || !(row.totalDamage > 0) ||
        !(row.healingAdjustedTotalDamage > 0) || !hasAttackDamagePart(row)) return;
    for (let token of hits) {
        if (token.actor && token.document.uuid === row.targetUuid) return token;
    }
}

export function queueAmmunitionRider(workflow, target, resolve) {
    let targets = riders.get(workflow);
    if (!targets) {
        targets = new Map();
        riders.set(workflow, targets);
    }
    if (!targets.has(target.actor.uuid)) targets.set(target.actor.uuid, resolve);
}

export async function finishAmmunitionRiders(workflow) {
    let targets = riders.get(workflow);
    if (!targets) return;
    riders.delete(workflow);
    for (let resolve of targets.values()) {
        if (workflow.aborted) return;
        await resolve();
    }
}

export async function ammunition({workflow, macroItem: ammo, args}) {
    let pass = args[0].macroPass;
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
        let target = rule.damage && damagedAmmunitionTarget(workflow, hits);
        if (target && eligible(rule, target.actor))
            queueAmmunitionRider(workflow, target, () => rule.postRollFinished(workflow, ammo, target, target.actor));
        return;
    }
    if (!Object.hasOwn(rule, pass) || typeof rule[pass] !== "function" || !claim(workflow, "ammo:" + pass)) return;
    if (pass !== "postRollFinished") return rule[pass](workflow, hits);
    if (rule.damage) return finishAmmunitionRiders(workflow);
    for (let target of hits) {
        let actor = target.actor;
        if (!actor || !eligible(rule, actor)) continue;
        await rule.postRollFinished(workflow, ammo, target, actor);
    }
}

function eligible(rule, actor) {
    return !rule.creature || (actor.type !== "vehicle" && chrisPremades.utils.actorUtils.typeOrRace(actor) !== "object");
}
