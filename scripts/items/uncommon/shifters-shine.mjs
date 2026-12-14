import {itemUse, actionType} from "../../lib/utilities/activity.mjs?mmm=2fbf96c57a942fd1079a";
import {remove} from "../../lib/utilities/effect.mjs?mmm=2fbf96c57a942fd1079a";
import {makeFeature, grantedAction} from "../../lib/utilities/item.mjs?mmm=2fbf96c57a942fd1079a";
import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";

async function extendedBenefitsShifter(w, p) {
    let {item} = p;
    let actor = p.target ?? w.actor;
    await makeFeature(actor, item, 3600, "Take 10 on Charisma Check", "shifter", actionType("special"), "mmmGrantShifter");
}

async function useShifterGrant(w, parent) {
    let actor = w.actor;

    let value = 10 + actor.system.abilities.cha.mod;
    await ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor}),
        content: "Charisma check: 10 + Charisma modifier = " + value + ". Apply any other check bonuses."
    });
    await remove(parent);
}

registerItemMacros({
    identifier: "mmmUncommonShiftersShine",
    name: "Shifter's Shine",
    midi: {
        item: itemUse({rollFinished: extendedBenefitsShifter})
    }
});

registerItemMacros({
    identifier: "mmmGrantShifter",
    name: "Take 10 on Charisma Check",
    midi: {item: [{pass: "preItemRoll", priority: 50, macro: grantedAction(useShifterGrant)}]}
});
