import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {preparePotionSpells, applyPotionSpells} from "../shared/potion-spell-effect.mjs?mmm=2fbf96c57a942fd1079a";

let lastTurn = new WeakMap();
async function lethargy({trigger}) {
    let token = trigger.token;
    let key = [game.combat?.id, game.combat?.round, game.combat?.turn].join("/");
    if (!token || lastTurn.get(trigger.entity) === key) return;
    lastTurn.set(trigger.entity, key);
    let result = await chrisPremades.utils.rollUtils.requestRoll(token, "save", "con", {target: 15, flavor: "Noradreno Mucorales · lethargy"});
    let roll = result?.[0] ?? result;
    if (!Number.isFinite(roll?.total) || roll.total >= 15) return;
    let effect = foundry.utils.deepClone(trigger.entity.flags["motos-meticulous-machinations"].lethargy);
    effect.origin = trigger.entity.origin;
    await chrisPremades.utils.effectUtils.createEffect(token.actor, effect);
}

function noActions({workflow}) {
    if (!["action", "bonus"].includes(workflow.activity.activation.type) && !workflow.activity.activation.type?.startsWith("reaction")) return;
    ui.notifications.warn("The mushroom’s lethargy prevents taking actions until your next turn.");
    return true;
}

registerItemMacros({identifier: "mmmRareNoradrenoMucorales", name: "Noradreno Mucorales", midi: {item: [
    {pass: "preItemRoll", priority: 30, macro: context => preparePotionSpells(context, ["Haste"])},
    {pass: "rollFinished", priority: 50, macro: context => applyPotionSpells(context, {seconds: 60})}
]}});
registerItemMacros({identifier: "mmmNoradrenoTurn", name: "Noradreno Mucorales", combat: [{pass: "turnStart", priority: 50, macro: lethargy}]});
registerItemMacros({identifier: "mmmNoradrenoLethargy", name: "Mushroom Lethargy", midi: {actor: [{pass: "preItemRoll", priority: 10, macro: noActions}]}});
