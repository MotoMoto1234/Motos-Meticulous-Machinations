import {finishBloat, finishBloatCast, guardBloat, recordBloatDamage} from "./bloat.mjs?mmm=24370fded662eafe645f";
import {blockDevilsDueCast} from "./devils-due.mjs?mmm=24370fded662eafe645f";
import {resolveGrave, escapeGrave, graveTurn} from "./grave-grasp.mjs?mmm=24370fded662eafe645f";
import {finishMassLeech, guardMassLeech, recordMassLeechDamage} from "./mass-leech.mjs?mmm=24370fded662eafe645f";
import {finishSeptic, guardSeptic} from "./septic-shock.mjs?mmm=24370fded662eafe645f";
import {finishVile} from "./vile-necrosis.mjs?mmm=24370fded662eafe645f";

let moduleId = "motos-meticulous-machinations";
let identifier = item => item?.flags?.["chris-premades"]?.info?.identifier;
let routes = {
    bloat: {name: "mmmBloat", guard: guardBloat, tag: recordBloatDamage, finish: finishBloatCast},
    devilsDue: {name: "mmmDevilsDue", guard: ({config}) => blockDevilsDueCast(config)},
    massLeech: {name: "mmmMassLeech", guard: guardMassLeech, tag: recordMassLeechDamage, finish: finishMassLeech},
    septicShock: {name: "mmmSepticShock", guard: guardSeptic}
};

function legacyRoute(item) {
    let route = routes[identifier(item)];
    if (route && !item.flags["chris-premades"].macros?.midi?.item?.includes(route.name)) return route;
}

Hooks.once("ready", () => {
    let module = game.modules.get(moduleId);
    let legacyFinish = {septicShock: finishSeptic, graveGrasp: resolveGrave, vileNecrosis: finishVile};
    module.api = {...module.api, necromancy: {
        finishSpell: workflow => legacyFinish[identifier(workflow.item)]?.(workflow), escapeGrave, graveTurn
    }};
    Hooks.on("midi-qol.preTargeting", async context => {
        let route = legacyRoute(context.activity.item);
        if (route?.guard && await route.guard(context)) return false;
    });
    Hooks.on("midi-qol.preTargetDamageApplication", (_token, context) => legacyRoute(context.workflow.item)?.tag?.(context));
    Hooks.on("midi-qol.RollComplete", workflow => legacyRoute(workflow.item)?.finish?.(workflow));
    Hooks.on("deleteActiveEffect", effect => {
        if (game.users.activeGM?.isSelf && effect.flags[moduleId]?.bloat && !effect.flags["chris-premades"]?.macros?.effect?.includes("mmmBloatSuspended"))
            void finishBloat(effect).catch(error => console.error("MMM Bloat landing", error));
    });
});
