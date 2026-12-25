import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";

async function recover({trigger}) {
    if (trigger.options?.["expiry-reason"] !== "times-up:expired") return;
    let effect = trigger.entity;
    let data = effect.flags["motos-meticulous-machinations"].afterRotgut;
    await chrisPremades.utils.effectUtils.createEffect(effect.parent, {...data, origin: effect.origin});
}

registerItemMacros({
    identifier: "mmmRareAmanitaRotgutAfterMinute", name: "Amanita Rotgut",
    effect: [{pass: "deleted", priority: 50, macro: recover}]
});
