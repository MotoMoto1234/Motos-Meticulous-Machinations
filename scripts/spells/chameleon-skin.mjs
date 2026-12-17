import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerD20Wrapper} from "../lib/utilities/roll.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {buttons} from "../lib/utilities/prompts.mjs?mmm=fcf2b8787cae4e4d8ac9";

let moduleId = "motos-meticulous-machinations";
let icon = "icons/creatures/reptiles/chameleon-camouflage-green-brown.webp";
let updates = new WeakMap();

function skinEffect(effect) {
    let flags = effect.flags[moduleId];
    return flags?.chameleonSkin;
}

function protectedActor(actor) {
    return actor?.effects.some(effect => effect.active && skinEffect(effect));
}

function hideFeature() {
    let id = "chameleonHide001";
    return {name:"Chameleon Skin: Hide", type:"feat", img:icon, system:{identifier:"chameleon-skin-hide",
        activities:{[id]:{_id:id, type:"utility", name:"Hide", activation:{type:"bonus",value:1,override:true},
            target:{affects:{type:"self"},override:true,prompt:false}, range:{units:"self",override:true},
            consumption:{spellSlot:false,targets:[]}}}},
        flags:{[moduleId]:{chameleonHide:true},"chris-premades":{macros:{midi:{item:["mmmChameleonHide"]}}}}};
}

async function reconcile(actor) {
    let features = actor.items.filter(i => i.flags[moduleId]?.chameleonHide);
    if (protectedActor(actor)) {
        if (!features.length) await chrisPremades.utils.itemUtils.createItems(actor,[hideFeature()]);
        features = features.slice(1);
    }
    for (let feature of features) await chrisPremades.utils.genericUtils.remove(feature);
}

function schedule(actor) {
    if (!actor || !(game.users.activeGM?.isSelf ?? (actor.isOwner && chrisPremades.utils.socketUtils.firstOwner(actor,true) === game.user.id))) return;
    let previous = updates.get(actor) ?? Promise.resolve();
    let next = previous.then(() => reconcile(actor)).catch(error => console.error("MMM Chameleon Skin",error));
    updates.set(actor,next);
    return next.finally(() => {if (updates.get(actor) === next) updates.delete(actor);});
}

let completed = new WeakSet();
function checkHide(workflow) {
    if (!protectedActor(workflow.actor)) return true;
    let combatant = workflow.token?.document.combatant;
    if (combatant?.parent.started && (combatant.parent.combatant?.id !== combatant.id || MidiQOL.hasUsedBonusAction(workflow.actor))) {
        ui.notifications.warn("Chameleon Skin needs an available bonus action on your turn.");
        return true;
    }
}

async function hide(workflow) {
    if (workflow.aborted || completed.has(workflow) || !protectedActor(workflow.actor)) return;
    completed.add(workflow);
    await workflow.actor.rollSkill({skill:"ste",ability:"dex"},{},{data:{flavor:"Chameleon Skin · Hide (light obscurement is sufficient)"}});
}

async function endTurn(wrapped, combatant, context) {
    let history = combatant.token?.movementHistory;
    if (!context.skipped && history && protectedActor(combatant.actor)) {
        let moved = history.some((point,i) => i > 0 && ["x","y","elevation"].some(key => point[key] !== history[i-1][key]));
        try {await combatant.setFlag(moduleId,"chameleonTurn",{round:context.round,moved});}
        catch (error) {console.warn("MMM could not record Chameleon Skin movement",error);}
    }
    return wrapped(combatant,context);
}

function lastMovement(token) {
    let combatant = token.document.combatant;
    let combat = combatant?.parent;
    if (!combat?.started || combat.turn == null) return;
    let index = combat.turns.findIndex(turn => turn.id === combatant.id);
    let turn = combatant.getFlag(moduleId,"chameleonTurn");
    if (index >= 0 && turn?.round === combat.round - Number(index >= combat.turn)) return turn.moved;
}

async function perception(wrapped,rolls,config={},message={}) {
    let observer = config.subject;
    if (config.skill !== "prc" || !config.hookNames?.includes("skill") || config.evaluate === false ||
        config.simulate || config.midiOptions?.simulate || observer?.statuses?.has("blinded") || !canvas.ready)
        return wrapped(rolls,config,message);
    let checks = rolls.filter(roll => roll.validD20Roll && (roll.data.abilityId ?? config.ability) === "wis" && !roll.hasDisadvantage);
    if (!checks.length) return wrapped(rolls,config,message);
    let targeted = game.user.targets.size > 0;
    let tokens = targeted ? [...game.user.targets] : canvas.tokens.placeables;
    let valid = token => token.document.object === token && token.actor && token.actor !== observer && (game.user.isGM || token.isVisible) &&
        protectedActor(token.actor) && lastMovement(token) !== true && (!targeted || game.user.targets.has(token));
    let candidates = tokens.filter(valid);
    if (candidates.length) {
        let choices = candidates.map(token => [token.name + (lastMovement(token) === undefined ? " (confirm it stayed still)" : ""),token.document.uuid]);
        choices.push(["Other sense or unrelated check","skip"]);
        let chosen = await buttons({userId:game.user.id,actorName:observer.name,valid:() => candidates.some(valid),
            rollMode: message.rollMode ?? checks[0].options.rollMode ?? game.settings.get("core", "rollMode")},
            "Chameleon Skin","Are you relying on sight to spot one of these creatures? Choose it only if it stayed still during its last turn. Hearing, tremorsense, and other nonvisual checks roll normally.",choices);
        if (candidates.some(token => token.document.uuid === chosen && valid(token))) {
            for (let roll of checks) {
                if (!roll.hasAdvantage && (config.disadvantage || roll.options.disadvantage || roll.options.mmmLuckCancelledDisadvantage)) continue;
                let mode = CONFIG.Dice.D20Roll.ADV_MODE;
                if (roll.hasAdvantage) roll.options.mmmLuckCancelledDisadvantage = true;
                roll.options.advantageMode = roll.hasAdvantage ? mode.NORMAL : mode.DISADVANTAGE;
                roll.options.disadvantage = true;
                roll.configureModifiers();
            }
        }
    }
    return wrapped(rolls,config,message);
}

for (let event of ["createActiveEffect","updateActiveEffect","deleteActiveEffect"]) Hooks.on(event,effect => {
    if (effect.parent?.documentName === "Actor" && skinEffect(effect)) return schedule(effect.parent);
});
Hooks.once("ready",() => {
    let mod = game.modules.get(moduleId);
    mod.api = {...mod.api,chameleonSkin:{checkHide,hide}};
    libWrapper.register(moduleId,"CONFIG.Combat.documentClass.prototype._onEndTurn",endTurn,"WRAPPER");
    registerD20Wrapper("chameleon", perception);
    if (game.users.activeGM && !game.users.activeGM.isSelf) return;
    let actors = new Set(game.actors);
    for (let scene of game.scenes) {
        for (let token of scene.tokens) {
            if (!token.actorLink && token.actor) actors.add(token.actor);
        }
    }
    for (let actor of actors) if (actor && (protectedActor(actor) || actor.items.some(i => i.flags[moduleId]?.chameleonHide))) void schedule(actor);
});

registerItemMacros({
    identifier: "mmmChameleonHide", name: "Chameleon Skin: Hide",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: ({workflow}) => checkHide(workflow)},
        {pass: "rollFinished", priority: 50, macro: ({workflow}) => hide(workflow)}]}
});
