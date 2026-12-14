import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {workflowDamageReaction} from "../../lib/utilities/damage.mjs?mmm=24370fded662eafe645f";
import {distanceInFeet} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";
import {checkCoating, spendExtraVials} from "./oil-of-etherealness.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let igniting = new Set();

function oilState(effect) {
    let state = effect.flags[moduleId]?.trollkinOil;
    if (state && effect.active && (effect.duration.remaining == null || effect.duration.remaining > 0)) return state;
}

function readyCoating(effect) {
    return oilState(effect) === "ready" && !effect.parent.appliedEffects.some(coating => oilState(coating) === "burning");
}

async function ignite(effect) {
    let actorUuid = effect.parent.uuid;
    if (igniting.has(actorUuid)) return;
    igniting.add(actorUuid);
    try {
        await chrisPremades.utils.genericUtils.update(effect, {
            name: "Trollkin Unguent · Green Flames (15 ft. dim light)", [`flags.${moduleId}.trollkinOil`]: "burning",
            duration: {seconds: 600, rounds: null, turns: null, startTime: game.time.worldTime, startRound: null, startTurn: null},
            changes: [...effect.toObject().changes, {key: "system.bonuses.mwak.damage", mode: 2, value: "1d6[necrotic]", priority: 20}]
        });
    } finally {
        igniting.delete(actorUuid);
    }
}

let igniteAfterHit = workflowDamageReaction("trollkinUnguent", readyCoating, ["fire"], ignite);

function syncLight(token, remove = false) {
    if (token.isPreview || !canvas.effects) return;
    let id = `mmmTrollkin.${token.document.uuid}`;
    let light = canvas.effects.lightSources.get(id);
    if (remove || token.document.hidden || token.document.hasStatusEffect(CONFIG.specialStatusEffects.BURROW) ||
        !token.actor?.appliedEffects.some(effect => oilState(effect) === "burning")) {
        if (!light) return;
        light.destroy();
    } else {
        let {x, y} = token.center;
        let elevation = token.document.elevation;
        let dim = token.getLightRadius(15 / (distanceInFeet(1, token.document.parent) || 1));
        if (light && light.data.x === x && light.data.y === y && light.data.elevation === elevation && light.data.dim === dim) return;
        light ??= new CONFIG.Canvas.lightSourceClass({sourceId:id, object:token});
        light.initialize({x, y, elevation, dim, bright:0, color:0x69dc88, externalRadius:token.externalRadius});
        light.add();
    }
    canvas.perception.update({refreshLighting:true, refreshVision:true});
}

for (let event of ["createActiveEffect", "updateActiveEffect", "deleteActiveEffect"]) Hooks.on(event, effect => {
    if (effect.flags[moduleId]?.trollkinOil)
        for (let token of effect.parent?.getActiveTokens?.() ?? []) syncLight(token);
});
Hooks.on("drawToken", token => syncLight(token));
Hooks.on("refreshToken", (token, flags) => {
    if (flags.refreshPosition || flags.refreshElevation || flags.refreshVisibility) syncLight(token);
});
Hooks.on("destroyToken", token => syncLight(token, true));

registerItemMacros({identifier: "mmmRareTrollkinUnguent", name: "Trollkin Unguent",
    midi: {item: [{pass: "preItemRoll", priority: 30, macro: checkCoating}, {pass: "rollFinished", priority: 50, macro: spendExtraVials}]}});
registerItemMacros({identifier: "mmmRareTrollkinOilEffect", name: "Trollkin Unguent",
    midi: {actor: [{pass: "targetApplyDamage", priority: 45, macro: ({trigger, workflow, ditem}) => igniteAfterHit(workflow, ditem, trigger.entity)}]}});
