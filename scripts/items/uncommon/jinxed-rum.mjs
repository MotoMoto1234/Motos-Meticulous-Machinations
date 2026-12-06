import {effect, kind, roll} from "../../uncommon-consumables.mjs";
import {registerD20Wrapper} from "../../shared-roll-wrappers.mjs";

async function itemBenefitsJinx(w, p) {
    let {r, item} = p,
        actor = p.target ?? w.actor,
        mode = r.special;

    let flags = {uncommonKind: mode};

    let changes = [];
    await effect(actor, item, item.name, {wrath: 60, jinx: 3600, fireShield: 86400, invulnerable: 6}[mode], {
        changes,
        flags,
        expires: []
    });
}

Hooks.once("ready", () => {
    registerD20Wrapper("jinxedRum", async function (wrapped, rolls, config = {}, message = {}) {
        let result = await wrapped(rolls, config, message);
        let actor = config.subject?.actor ?? config.subject;
        let type = message.data?.flags?.dnd5e?.roll?.type ?? message.data?.["flags.dnd5e.roll"]?.type;
        if (
            !["attack", "ability", "save", "skill", "tool", "initiative", "death", "concentration"].includes(
                type
            ) ||
            config.simulate ||
            config.evaluate === false ||
            !actor?.effects ||
            !kind(actor, "jinx")
        )
            return result;
        for (let d20 of rolls) {
            let die = d20.d20,
                active = die?.results.find((r) => r.active && !r.discarded && !r.rerolled);
            if (!d20.validD20Roll || !active) continue;
            let face = await roll("1d6", "Jinxed Rum", actor);
            if (face === 1) {
                let extra = await new CONFIG.Dice.D20Die({number: 1}).evaluate(),
                    candidate = extra.results[0];
                if (candidate.result < active.result) {
                    active.active = false;
                    active.discarded = true;
                } else {
                    candidate.active = false;
                    candidate.discarded = true;
                }
                die.results.push(candidate);
            } else
                d20.terms.push(
                    new foundry.dice.terms.OperatorTerm({operator: "+"}),
                    new foundry.dice.terms.NumericTerm({number: face})
                );
            d20.resetFormula();
            d20._total = await d20._evaluateASTAsync(CONFIG.Dice.parser.toAST(d20.terms));
        }
        return result;
    });
});

export {itemBenefitsJinx};

export let jinxActivities = {rollFinished: itemBenefitsJinx};
