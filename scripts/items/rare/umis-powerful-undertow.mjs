import {feetLabel} from "../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {registerSpellLevelIncrease} from "../shared/spell-level-increase.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {requireRecipient} from "../../lib/utilities/recipient.mjs?mmm=4f20b322f76d35425579";
import {buttons} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let mod = "motos-meticulous-machinations";
let choices = new WeakMap(), pendingDamage = new WeakSet(), delivered = new WeakSet(), summons = new WeakMap();

registerSpellLevelIncrease((actor, config) => config.workflow?.mmmUndertowUpcast &&
    actor.appliedEffects.some(effect => effect.active && effect.flags[mod]?.undertow));

function waterChoice(workflow) {
    if (!workflow || workflow.item?.type !== "spell" || workflow.aborted) return;
    if (!choices.has(workflow)) {
        let gm = game.users.activeGM;
        let valid = () => !workflow.aborted && workflow.actor.appliedEffects.some(e => e.active && e.flags[mod]?.undertow);
        let question = gm && valid() ? buttons({userId:gm.id,valid}, "Umi's Powerful Undertow",
            "How does <strong>" + foundry.utils.escapeHTML(workflow.item.name) + "</strong> use water?",
            [["Deals damage using water","damage"],["Produces or manipulates water","water"],["Neither","none"]]) : undefined;
        choices.set(workflow, Promise.resolve(question).then(value => valid() ? value : undefined));
    }
    return choices.get(workflow);
}

async function classify({activity,config}) {
    if (!activity.isSpell || !config.workflow || activity.item.system.level < 1) return;
    let result = await waterChoice(config.workflow);
    config.workflow.mmmUndertowUpcast = result === "water" || result === "damage";
}

Hooks.once("ready", () => {
    CONFIG.MachinationsUndertow = {
        async force(workflow) { return !delivered.has(workflow) && await waterChoice(workflow) === "damage"; },
        damage({workflow,args}) {
            pendingDamage.add(workflow);
            return args[0].roll;
        }
    };
});

async function bonus({workflow}) {
    if (!pendingDamage.delete(workflow) || delivered.has(workflow) || workflow.aborted) return;
    delivered.add(workflow);
    await chrisPremades.utils.workflowUtils.bonusDamage(workflow,"2d12",{damageType:"bludgeoning"});
}

async function prepare(context) {
    let {workflow} = context;
    if (workflow.activity.id !== "throwUndertow001") return requireRecipient(context);
    let {genericUtils,compendiumUtils} = chrisPremades.utils;
    let configured = genericUtils.getCPRSetting("monsterCompendium");
    let defaultPack = game.settings.settings.get("chris-premades.monsterCompendium")?.default;
    let unset = !configured || (configured === defaultPack &&
        !game.settings.storage.get("world").getSetting("chris-premades.monsterCompendium"));
    let packs = unset ? ["dnd5e.actors24","dnd5e.monsters"] : [configured];
    if (workflow.token && game.users.activeGM) {
        for (let id of packs) {
            let pack = game.packs.get(id);
            if (!pack?.visible || pack.documentName !== "Actor") continue;
            let actor = await compendiumUtils.getItemFromCompendium(id,"Water Elemental",{matchType:"npc",ignoreNotFound:true});
            if (actor?.type !== "npc") continue;
            let token = workflow.token;
            let point = await chrisPremades.utils.crosshairUtils.aimCrosshair({token,centerpoint:token.center,
                trackDistance:false,crosshairsConfig:{label:"Choose where the flask breaks (" + feetLabel(30, canvas.scene) + ")",size:1}});
            if (!point || point.cancelled) return true;
            let units = String(canvas.scene.grid.units || "ft").toLowerCase();
            let distance = dnd5e.utils.convertLength(canvas.grid.measurePath([token.center,point]).distance,
                ({feet:"ft",foot:"ft",meters:"m",metres:"m"})[units] ?? units,"ft");
            if (distance > 30 || canvas.tokens.placeables.some(t=>t.bounds.contains(point.x,point.y))) {
                ui.notifications.warn(`Choose an unoccupied space within ${feetLabel(30)}. The dose is still available.`);
                return true;
            }
            summons.set(workflow,{actor,point});
            return;
        }
    }
    ui.notifications.warn("Throwing Umi's Powerful Undertow needs a scene token, an active GM, and Water Elemental in " + packs.join(" or ") + ". The dose is still available.");
    return true;
}

async function throwPotion({workflow}) {
    let plan = summons.get(workflow);
    summons.delete(workflow);
    if (!plan || workflow.aborted) return;
    canvas.ping?.({x:plan.point.x,y:plan.point.y});
    ui.notifications.info("Choose the nearest unoccupied spaces to the point where the flask breaks.");
    let tokens = await chrisPremades.Summons.spawn([{document:plan.actor,amount:3}],{},workflow.item,workflow.token,
        {animation:"none",initiativeType:"group"});
    if (tokens?.length !== 3) ui.notifications.warn("Placed " + (tokens?.length ?? 0) + " of 3 Water Elementals. Resolve remaining placements with the GM.");
}

registerItemMacros({identifier:"mmmRareUndertow",name:"Umi's Powerful Undertow",midi:{item:[
    {pass:"preItemRoll",priority:50,macro:prepare},{pass:"rollFinished",priority:50,macro:throwPotion}
]}});
registerItemMacros({identifier:"mmmRareUndertowCasting",name:"Undertow Spellcasting",midi:{actor:[
    {pass:"preTargeting",priority:50,macro:classify},{pass:"damageRollComplete",priority:50,macro:bonus}
]}});
