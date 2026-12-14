import {stageItemUse, takeItemUse} from "../../lib/utilities/recipient.mjs?mmm=24370fded662eafe645f";
import {applyPreparedEffect} from "../../lib/utilities/effect.mjs?mmm=24370fded662eafe645f";
import {spendOne} from "../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";
import {dice} from "../../lib/utilities/activity.mjs?mmm=24370fded662eafe645f";
import {startPotionLight, endPotionLight} from "../../lib/utilities/token.mjs?mmm=24370fded662eafe645f";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=24370fded662eafe645f";

async function prepareUse(context) {
    return stageItemUse(context);
}

async function finishUse({workflow}) {
    let use = takeItemUse(workflow);
    if (!use) return;
    use.seconds = await dice(workflow, "1d8+4") * 3600;
    await applyPreparedEffect(workflow, use);
}

registerItemMacros({
    identifier: "mmmCommonOakenCandle",
    name: "Oaken Candle",
    midi: {item: [
        {pass: "preItemRoll", priority: 50, macro: prepareUse},
        {pass: "rollFinished", priority: 50, macro: finishUse}
    ]}
});

async function burnout(context) {
    await endPotionLight(context);
    let candle = context.trigger.entity;
    if (candle.duration.remaining == null || candle.duration.remaining > 0) return;
    let source = candle.origin && await fromUuid(candle.origin);
    if (source?.system.uses.spent) {
        if (source.system.quantity > 1) await source.update({"system.quantity": source.system.quantity - 1, "system.uses.spent": 0});
        else await spendOne(source);
    }
    await ChatMessage.create({content: "The candle burned out. On solid ground with room, an oak grows over the next ten minutes."});
}

registerItemMacros({identifier: "mmmOakenCandleLight", name: "Oaken Candle",
    effect: [{pass: "created", priority: 50, macro: startPotionLight}, {pass: "deleted", priority: 50, macro: burnout}]});
