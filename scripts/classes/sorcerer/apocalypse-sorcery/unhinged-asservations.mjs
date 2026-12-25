import {registerItemMacros} from "../../../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../../../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {browse, configure, createScroll} from "./scribing.mjs?mmm=4f20b322f76d35425579";
import {expireScrolls} from "./scroll-casting.mjs?mmm=4f20b322f76d35425579";

let busy = new WeakSet();

registerMedkitRule("unhingedAsservations", [], (item, changes) => {
    let old = item.flags["chris-premades"].config ?? {};
    let next = changes.flags["chris-premades"].config ?? {};
    for (let key of Object.keys(next)) if (Object.hasOwn(old, key)) next[key] = old[key];
});

export async function scribe(feature) {
    let actor = feature?.actor;
    if (!actor?.isOwner || busy.has(actor)) return;
    busy.add(actor);
    try {
        let spell = await browse(actor);
        if (!spell) return;
        let choice = await configure(actor, spell);
        if (choice?.slot === undefined) return;
        let name = await createScroll(feature, spell.uuid, choice);
        if (name) ui.notifications.info("Created " + name + ".");
    } catch (error) {
        console.error("Unhinged Asservations", error);
        ui.notifications.error("Scribing failed. Check your resources and CPR’s Spell Compendium.");
    } finally {
        busy.delete(actor);
    }
}

registerItemMacros({
    identifier: "unhingedAsservations", name: "Unhinged Asservations", version: "1.0",
    rest: [{pass: "long", priority: 10, macro: expireScrolls}]
});

Hooks.on("midi-qol.preTargeting", async ({activity}) => {
    if (activity.id !== "ScribeScroll2024" || activity.item.flags["chris-premades"]?.info?.identifier !== "unhingedAsservations") return;
    await scribe(activity.actor.items.get(activity.item.id));
    return false;
});
