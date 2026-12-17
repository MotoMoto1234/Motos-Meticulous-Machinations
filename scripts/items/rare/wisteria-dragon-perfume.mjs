import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {placeThrownArea, resolveExposure} from "../shared/thrown-area.mjs?mmm=fcf2b8787cae4e4d8ac9";

registerItemMacros({identifier: "mmmRareWisteriaPerfume", name: "Wisteria Dragon Perfume",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: ({workflow}) => placeThrownArea(workflow, "mmmWisteriaRegion")}]}
});
registerItemMacros({identifier: "mmmWisteriaRegion", name: "Wisteria Dragon Perfume",
    region: ["turnStart", "enter", "passedThrough"].map(pass => ({pass, priority: 50, macro: ({trigger}) => resolveExposure(trigger, {ownTurnOnly: true, pass})}))});

Hooks.on("midi-qol.preTargetSave", (target, workflow, details) => {
    if (!workflow.item.flags["motos-meticulous-machinations"]?.wisteriaExposure) return;
    let type = target.actor?.system.details?.type;
    let description = [target.actor?.name, type?.subtype, type?.custom].join(" ");
    if (type?.value === "dragon" && /floral/i.test(description) && !/wisteria/i.test(description)) details.disadvantage = true;
});
