import {checkIntake} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

let mod = "motos-meticulous-machinations";
let cpr = "chris-premades";
let sizes = ["tiny", "sm", "med", "lg", "huge", "grg"];

function spellChange(effect) {
    let flags = effect.flags[cpr];
    if (flags?.info?.identifier !== "enlargeReduceChanged" || !flags.enlargeReduce) return false;
    if (effect.name === "Enlarge/Reduce") return true;
    let origin = effect.origin && fromUuidSync(effect.origin);
    let spell = origin?.documentName === "ActiveEffect" ? fromUuidSync(origin.origin) : origin;
    return spell?.type === "spell" && spell.flags[cpr]?.info?.identifier === "enlargeReduce";
}

function changedSize(actor, original, selection) {
    let index = sizes.indexOf(original);
    if (index < 0) return original;
    if (selection === "reduce") return sizes[Math.max(0,index - 1)];
    if (index >= 2 && index < sizes.length - 1) {
        let {actorUtils,tokenUtils} = chrisPremades.utils;
        let token = actorUtils.getFirstToken(actor);
        if (token) {
            let direction = tokenUtils.findDirection(tokenUtils.checkForRoom(token,1));
            if (!direction || direction === "none") return original;
        }
    }
    return sizes[Math.min(index + 1,sizes.length - 1)];
}

async function prepareGrowth(wrapped, data, options, user) {
    let actor = this.parent;
    if (options.isUndo || actor?.documentName !== "Actor") return wrapped(data,options,user);
    let potion = this.flags[mod]?.growthPotion;
    if (!potion && !spellChange(this)) return wrapped(data,options,user);
    let previous = actor.effects.find(effect => effect.flags[mod]?.growthPotion || (potion && spellChange(effect)));
    if (!potion && !previous) return wrapped(data,options,user);
    if (previous) this.updateSource({name:previous.name,"flags.dae.stackable":"noneNameOnly"});

    let result = await wrapped(data,options,user);
    if (result === false) return result;
    let original = actor.system.traits.size;
    let next = changedSize(actor,original,potion ? "enlarge" : this.flags[cpr].enlargeReduce.selection);
    if (potion) {
        this.updateSource({changes:[...this.changes.filter(change => change.key !== "system.traits.size"),
            {key:"system.traits.size",mode:5,value:next,priority:20}]});
    } else {
        this.updateSource({["flags."+cpr+".enlargeReduce.origSize"]:original,["flags."+cpr+".enlargeReduce.newSize"]:next});
    }
    return result;
}

Hooks.once("init", () => {
    libWrapper.register(mod,"CONFIG.ActiveEffect.documentClass.prototype._preCreate",prepareGrowth,"WRAPPER");
});

Hooks.on("preUpdateItem", (item,changes,options) => {
    let retired = changes.flags?.[mod]?.growthReplacesCast;
    if (!retired || !item.actor || options.diff !== false || options.recursive !== false || !changes.system?.activities) return;
    changes.system.quantity = item.system.quantity;
    changes.system.uses.spent = item.system.uses.spent;
    let cached = item.system.activities.get(retired)?.cachedSpell;
    if (!cached) return;
    options.dnd5e ??= {};
    options.dnd5e.removedCachedItems = [...new Set([...(options.dnd5e.removedCachedItems ?? []),cached.id])];
});

registerItemMacros({
    identifier: "mmmUncommonPotionOfGrowth",
    name: "Potion of Growth",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: checkIntake}
    ]}
});
