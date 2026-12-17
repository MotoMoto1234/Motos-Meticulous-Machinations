import {maximizesHitDice, remove, update} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {animationSource} from "../../lib/utilities/local-media.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerMedkitRule} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareIntake, takeDrinker} from "../../lib/utilities/recipient.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=fcf2b8787cae4e4d8ac9";

async function prepare(context) {
    if (await prepareIntake(context)) return true;
    let {workflow} = context;
    if (workflow.activity.range.units !== "touch") return;
    if (MidiQOL.checkActivityRange(workflow.activity, workflow.token, workflow.targets).result === "fail") {
        takeDrinker(workflow);
        return true;
    }
}

async function heartbeat(item, token) {
    try {
        let {itemUtils} = chrisPremades.utils;
        if (!globalThis.Sequence || !itemUtils.getConfig(item, "playAnimation")) return;
        let file = animationSource(itemUtils.getConfig(item, "heartbeat"));
        if (!file) return;
        await new Sequence()
            .effect().file(file).atLocation(token).scaleToObject(1.6)
            .effect().file(file).atLocation(token).scaleToObject(1.15).delay(300)
            .play();
    } catch (error) {
        console.warn("MMM Potion of Vitality", error);
    }
}

let statusKeys = new Set(["macro.CE", "macro.CUB", "macro.StatusEffect", "StatusEffect"]);

async function restore({workflow}) {
    let actor = takeDrinker(workflow);
    if (!actor) return;
    if (actor.system.attributes.exhaustion > 0) await update(actor, {"system.attributes.exhaustion": 0});
    for (let effect of actor.effects.filter(e => e.active && !e.flags.dae?.autoCreated)) {
        let conditions = chrisPremades.utils.effectUtils.getConditions(effect);
        if (!conditions.has("poisoned") || !actor.effects.has(effect.id)) continue;
        if (conditions.size === 1 && !effect.transfer) {
            await remove(effect);
            continue;
        }
        let patch = {
            statuses: [...effect.statuses].filter(id => id !== "poisoned"),
            changes: effect.changes.filter(c => !statusKeys.has(c.key) || c.value.toLowerCase() !== "poisoned")
        };
        let flags = effect.flags["chris-premades"]?.conditions;
        if (flags) patch["flags.chris-premades.conditions"] = flags.filter(id => id.toLowerCase() !== "poisoned");
        await update(effect, patch);
    }
    void heartbeat(workflow.item, actor === workflow.actor ? workflow.token : workflow.targets.first());
}

Hooks.on("dnd5e.preRollHitDie", config => {
    if (config.modifyHitPoints === false || config.modifyHitDice === false || !maximizesHitDice(config.subject)) return;
    let parts = config.rolls[0].parts;
    parts[0] = parts[0].replace(/\b1d(\d+)\b/i, "$1");
});

let healingActivities = new Map([["witherAndBloom", "witherAndBloomHeal"], ["healer", "healerHeal"], ["healingMachine", "heal"]]);

Hooks.on("dnd5e.preRollDamage", config => {
    let {subject, workflow} = config;
    if (subject?.type !== "heal" || !workflow || workflow.aborted) return;
    let flags = subject.item.flags["chris-premades"];
    let id = flags?.info?.identifier;
    if (!healingActivities.has(id) || flags.activityIdentifiers?.[healingActivities.get(id)] !== subject.id) return;
    let spender = id === "healingMachine" ? workflow.actor : workflow.targets.size === 1 && workflow.targets.first().actor;
    if (!spender || !maximizesHitDice(spender)) return;
    let parts = config.rolls[0]?.parts;
    if (parts?.length) parts[0] = parts[0].replace(/\b(\d+)d(\d+)\b/gi, (die, count, faces) => String(count * faces));
});

async function maximizeReplacement({workflow}) {
    if (workflow.aborted || workflow.activity.type !== "heal") return;
    let flags = workflow.item.flags["chris-premades"];
    let id = flags?.info?.identifier;
    if (!["arcaneVigor", "healingSurge"].includes(id) || !flags.macros?.midi?.item?.includes(id)) return;
    let [healing, ...bonuses] = workflow.damageRolls;
    if (!healing?.dice.length || !maximizesHitDice(workflow.actor)) return;
    await workflow.setDamageRolls([await healing.reroll({maximize: true}), ...bonuses]);
}

registerMedkitRule("potionOfVitality", [], (item, changes) => {
    changes.system.source.rules = "2024";
    changes.flags["chris-premades"].info.rules = "modern";
});

registerItemMacros({
    identifier: "mmmVeryRarePotionOfVitality",
    name: "Potion of Vitality",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: prepare},
            {pass: "rollFinished", priority: 50, macro: restore}
        ],
        actor: [{pass: "damageRollComplete", priority: 400, macro: maximizeReplacement}]
    }
});
