import {owned, warn} from "../../lib/utilities/activity.mjs?mmm=809d70322e7e450942f5";
import {linkedSummons, openSummon, withinReach} from "../../lib/utilities/token.mjs?mmm=809d70322e7e450942f5";
import {moduleId as mod} from "../../lib/utilities/item.mjs?mmm=809d70322e7e450942f5";

let keyTargets = new WeakMap();

export async function useWonder({workflow}) {
    let item = owned(workflow);
    if (workflow.aborted || !item) return true;
    if (workflow.activity.name === "Open Summon") return openSummon(workflow, item);
    let deployed = linkedSummons(item)[0];
    if (workflow.activity.type === "summon") {
        if (deployed || item.flags[mod]?.placedSummon || item.system.uses.spent) return warn("The wonder has already been deployed.");
        if (!workflow.activity.getUsageToken() || !workflow.activity.canSummon) return warn("Use a placed key holder who can summon the wonder.");
        return;
    }
    if (!withinReach(workflow, deployed)) return warn("Use the key within reach of the deployed wonder.");
    keyTargets.set(workflow, deployed);
}

export async function turnKey({workflow}) {
    let target = keyTargets.get(workflow);
    keyTargets.delete(workflow);
    let item = owned(workflow);
    if (workflow.aborted || !target || !item || !linkedSummons(item).includes(target) ||
        !withinReach(workflow, target) || target.actor.system.attributes.hp.value <= 0) return;
    let days = item.flags[mod].companion.windDays;
    await setWonderPower(target, workflow.activity.name === "Wind with Key" ? game.time.worldTime + days * 86400 : 0);
}

export async function setWonderPower(token, until) {
    let inactive = token.actor.effects.find((e) => e.flags[mod]?.wonderUnwound || e.flags[mod]?.domesticUnwound);
    if (until && inactive) await chrisPremades.utils.genericUtils.remove(inactive);
    if (!until && !inactive)
        await chrisPremades.utils.effectUtils.createEffect(
            token.actor,
            {
                name: token.name + " (Unwound)",
                img: token.actor.img,
                origin: token.uuid,
                transfer: false,
                statuses: ["unconscious"],
                flags: {[mod]: {wonderUnwound: true}, dae: {stackable: "noneName"}}
            },
            {animate: false}
        );
    await chrisPremades.utils.genericUtils.update(token, {["flags." + mod + ".summonExpires"]: until});
}
