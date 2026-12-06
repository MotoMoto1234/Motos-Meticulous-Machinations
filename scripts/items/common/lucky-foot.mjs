import {prepareConsumableTrigger, resolveConsumableTrigger} from "../shared/consumable-activity.mjs";
import {registerItemMacros} from "../shared/register-item-macros.mjs";

export function registerLuckyFoot(
    registerD20Wrapper,
    state,
    pendingFoot,
    offeredFoot,
    buttons,
    promptSession,
    spendOne
) {
    registerD20Wrapper("luckyFoot", async function (wrapped, rolls, config = {}, message = {}) {
        let result = await wrapped(rolls, config, message);
        let names = (config.hookNames ?? []).map((n) => n.toLowerCase());
        if (
            config.simulate ||
            config.evaluate === false ||
            !names.some((n) => ["abilitycheck", "savingthrow", "deathsave", "concentration"].includes(n))
        )
            return result;
        let actor = config.subject?.actor ?? config.subject;
        if (!actor?.items) return result;
        for (let roll of rolls) {
            let old = roll.d20?.results.find((r) => r.active && !r.rerolled && !r.discarded);
            let foot = actor.items.find(
                (i) =>
                    state(i).common?.special === "luckyFoot" &&
                    i.system.quantity > 0 &&
                    i.system.uses.spent < Number(i.system.uses.max)
            );
            if (
                !foot ||
                !roll.validD20Roll ||
                old?.result !== 1 ||
                pendingFoot.has(foot.uuid) ||
                offeredFoot.has(roll)
            )
                continue;
            offeredFoot.add(roll);
            pendingFoot.add(foot.uuid);
            try {
                let answer = await buttons(
                    promptSession(actor),
                    "Lucky Foot",
                    "Use the foot to replace this natural 1?",
                    [
                        ["Use Lucky Foot", "use"],
                        ["Keep roll", "keep"]
                    ]
                );
                if (answer !== "use" || !actor.items.has(foot.id) || !old.active) continue;
                let die = await new CONFIG.Dice.D20Die({
                    number: 1,
                    modifiers: roll.d20.modifiers.filter((m) => /^(min|max)/.test(m))
                }).evaluate();
                await spendOne(foot);
                old.rerolled = true;
                old.active = false;
                roll.d20.results.push(...die.results);
                roll.resetFormula();
                roll._total = await roll._evaluateASTAsync(CONFIG.Dice.parser.toAST(roll.terms));
            } finally {
                pendingFoot.delete(foot.uuid);
            }
        }
        return result;
    });
}

registerItemMacros({
    identifier: "mmmCommonLuckyFoot",
    name: "Lucky Foot",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepareConsumableTrigger},
            {pass: "rollFinished", priority: 50, macro: resolveConsumableTrigger}
        ]
    }
});
