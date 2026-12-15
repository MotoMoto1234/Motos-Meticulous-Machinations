import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {claim, remove, state, update} from "../lib/utilities/effect.mjs?mmm=e2c636f045d744196ea5";
import {buttons, promptSession} from "../lib/utilities/prompts.mjs?mmm=e2c636f045d744196ea5";

function hiddenEffect(actor, item) {
    return actor.effects.find(e => state(e).waterMonsterEffect === "hidden" && (!item || e.origin === item.uuid));
}

async function hide(actor, item, form, previous, stayingHidden = false) {
    let [roll] = await actor.rollSkill({skill: "ste"}) ?? [];
    if (stayingHidden && (!previous.active || !actor.effects.has(previous.id))) return;
    let dc = roll?.total;
    if (!Number.isFinite(dc) && !stayingHidden) return;
    if (!Number.isFinite(dc) || dc < 15) {
        if (previous) await remove(previous);
        return;
    }
    let label = form === "puddle" ? "Puddle" : "Ice Patch";
    let data = {
        name: `Hidden (${label}, DC ${dc} to Find)`, img: item.img, origin: item.uuid, transfer: false,
        statuses: ["invisible"],
        flags: {
            dae: {stackable: "multi", specialDuration: ["1Attack"]},
            "motos-meticulous-machinations": {waterMonsterEffect: "hidden", form, stealthDC: dc}
        }
    };
    if (previous) await update(previous, {...data, disabled: false});
    else await chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
}

async function useForm(workflow, form) {
    if (workflow.aborted || !claim(workflow, "mmmHideInPlainSight")) return;
    let {actor, item} = workflow;
    let previous = hiddenEffect(actor, item);
    if (form === "reveal") {
        if (previous) await remove(previous);
    } else await hide(actor, item, form, previous);
}

async function revealOnVocalSpell({workflow}) {
    if (workflow.aborted || workflow.item.type !== "spell" || !workflow.item.system.properties.has("vocal")) return;
    let hidden = hiddenEffect(workflow.actor);
    if (hidden) await remove(hidden);
}

export async function afterSlickFloor(workflow) {
    let actor = workflow.actor;
    let hidden = hiddenEffect(actor);
    if (!hidden?.active) return;
    if (state(hidden).form !== "puddle") {
        await remove(hidden);
        return;
    }
    let valid = () => hidden.active && actor.effects.has(hidden.id) && !workflow.aborted;
    let response = await buttons(promptSession(actor, valid), "Slick Floor",
        "<p>Make a Stealth check to stay hidden in puddle form?</p>", [["Roll Stealth", "roll"], ["Reveal", "reveal"]]);
    if (!valid()) return;
    if (response === "roll") {
        let item = await fromUuid(hidden.origin);
        if (item && valid()) await hide(actor, item, "puddle", hidden, true);
    } else await remove(hidden);
}

registerItemMacros({
    identifier: "mmmHideInPlainSight", name: "Hide in Plain Sight",
    midi: {
        item: ["puddle", "ice", "reveal"].map(form => ({
            pass: "rollFinished", activities: [form], priority: 50, macro: ({workflow}) => useForm(workflow, form)
        })),
        actor: [{pass: "rollFinished", priority: 50, macro: revealOnVocalSpell}]
    }
});
