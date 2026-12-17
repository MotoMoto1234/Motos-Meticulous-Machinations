import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function testExhaustion({trigger}) {
    if (trigger.options?.["expiry-reason"] !== "times-up:expired") return;
    let actor = trigger.entity.parent;
    let [roll] = await actor.rollSavingThrow({ability: "con", target: 19}, {configure: false}, {data: {flavor: trigger.entity.name}}) ?? [];
    if (roll && roll.total < 19) await chrisPremades.utils.genericUtils.update(actor, {
        "system.attributes.exhaustion": Math.min(6, actor.system.attributes.exhaustion + 1)
    });
}

registerItemMacros({
    identifier: "mmmRareOrnithogalumHoneyAfterHour", name: "Ornithogalum Dragon Honey",
    effect: [{pass: "deleted", priority: 50, macro: testExhaustion}]
});
