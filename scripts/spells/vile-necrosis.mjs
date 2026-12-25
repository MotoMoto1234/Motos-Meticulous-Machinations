import {applySpellCurse} from "../lib/utilities/effect.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {animate} from "./necromancy-animation.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";

let resolved = new WeakSet();
export async function finishVile(workflow) {
    if (workflow.aborted || workflow.activity.id !== "attackVileNecroI" || resolved.has(workflow)) return;
    resolved.add(workflow);
    let hit = new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]);
    if (!hit.size) return;
    let viewers = workflow.chatCard?.whisper;
    let template = workflow.item.effects.find(effect => effect.name === "Vile Necrosis: Weakened");
    let dc = workflow.item.system.activities.get("saveSave1IIIIIII")?.save.dc.value;
    if (!template || !(dc > 0)) return ui.notifications.warn("Vile Necrosis could not determine the caster's save DC.");
    let weakened = CONFIG.statusEffects.some(effect => effect.id === "weakened");
    let {actorUtils,effectUtils} = chrisPremades.utils;
    for (let target of hit) {
        if (!target.actor || (weakened && actorUtils.checkTrait(target.actor,"ci","weakened"))) continue;
        void animate(workflow.item,workflow.token,target,"beam",viewers);
        let data = template.toObject();
        delete data._id;
        data.origin = workflow.item.uuid;
        if (weakened) data.statuses = ["weakened"];
        applySpellCurse(workflow.item, data);
        data.changes.push({key:"flags.midi-qol.OverTime",mode:5,priority:20,
            value:`turn=end,saveDC=${dc},saveAbility=con,saveCount=1-,saveMagic=true,allowIncapacitated=true,killAnim=true,label=Vile Necrosis`});
        await effectUtils.createEffect(target.actor,data);
    }
}

registerItemMacros({
    identifier: "mmmVileNecrosis", name: "Vile Necrosis",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: ({workflow}) => finishVile(workflow)}]}
});

let weakenedRolls = new WeakSet();
Hooks.on("midi-qol.preAllRollsComplete", workflow => {
    if (workflow.aborted || weakenedRolls.has(workflow) || (workflow.item?.type !== "spell" &&
        workflow.activity?.attack?.type?.classification !== "weapon")) return;
    if (!Array.from(workflow.actor?.appliedEffects ?? []).some(effect => effect.flags[moduleId]?.vileNecrosis)) return;
    weakenedRolls.add(workflow);
    for (let field of ["damageDetail", "otherDamageDetail", "bonusDamageDetail",
        "rawDamageDetail", "rawOtherDamageDetail", "rawBonusDamageDetail"]) {
        let details = workflow[field];
        if (!details?.some(part => part.value > 0 && part.type in CONFIG.DND5E.damageTypes)) continue;
        workflow[field] = details.map(part => part.value > 0 && part.type in CONFIG.DND5E.damageTypes
            ? {...part, value: part.value / 2} : part);
    }
});
