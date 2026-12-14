import {registerSpellLevelIncrease} from "../shared/spell-level-increase.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";

let mod = "motos-meticulous-machinations";

let addiction = actor => actor.effects.find(effect => effect.flags[mod]?.aetherAddiction);

async function drink({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let {genericUtils, effectUtils, rollUtils} = chrisPremades.utils;
    let data = workflow.item.flags[mod];
    let target = workflow.targets.first();
    let previous = addiction(actor), doses = actor.flags[mod]?.aetherDoses ?? 0;
    if (previous && game.time.worldTime - previous.flags[mod].lastDose >= 2592000) {
        await genericUtils.remove(previous); previous = undefined; doses = 0;
    }
    await genericUtils.update(actor, {["flags." + mod + ".aetherDoses"]: doses + 1});
    if (!previous && doses + 1 <= Math.max(1, actor.system.abilities.con.mod)) return;
    if (!previous) {
        let effect = foundry.utils.deepClone(data.addiction);
        effect.origin = workflow.item.uuid;
        effect.flags[mod].lastDose = game.time.worldTime;
        await effectUtils.createEffect(actor, effect);
        return;
    }
    await genericUtils.update(previous, {disabled: true, "duration.startTime": game.time.worldTime, ["flags." + mod + ".lastDose"]: game.time.worldTime});
    let result = await rollUtils.requestRoll(target, "save", "cha", {target: 10});
    let roll = result?.[0] ?? result;
    if (Number.isFinite(roll?.total) && roll.total < 10) await effectUtils.createEffect(actor, {...foundry.utils.deepClone(data.lethargy), origin: workflow.item.uuid});
}
registerSpellLevelIncrease(actor => actor.appliedEffects.some(effect => effect.active && effect.flags[mod]?.aetherCasting));
Hooks.on("dnd5e.restCompleted", async (actor, result) => {
    let effect = addiction(actor);
    if (!result.longRest || !effect?.disabled) return;
    if (game.time.worldTime - effect.flags[mod].lastDose >= 2592000) await chrisPremades.utils.genericUtils.remove(effect);
    else await chrisPremades.utils.genericUtils.update(effect, {disabled: false});
});
Hooks.on("deleteActiveEffect", async (effect, options, user) => {
    if (user === game.user.id && effect.flags[mod]?.aetherAddiction && effect.parent?.documentName === "Actor") {
        await chrisPremades.utils.genericUtils.update(effect.parent, {["flags." + mod + ".-=aetherDoses"]: null});
    }
});
Hooks.on("midi-qol.RollComplete", async workflow => {
    if (workflow.aborted || workflow.item.type !== "spell" || workflow.item.system.identifier !== "greater-restoration") return;
    for (let token of workflow.targets) {
        let effect = addiction(token.actor);
        if (effect) await chrisPremades.utils.genericUtils.remove(effect);
    }
});

registerItemMacros({identifier: "mmmRareAetherBlood", name: "Aether Blood", midi: {item: [
    {pass: "preItemRoll", priority: 30, macro: requireRecipient}, {pass: "rollFinished", priority: 50, macro: drink}
]}});
