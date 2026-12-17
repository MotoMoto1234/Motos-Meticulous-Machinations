import {identifier, moduleId} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";

export function checkSummonPermission({workflow}) {
    if (workflow.activity.type === "summon" && !workflow.activity.canSummon) {
        ui.notifications.warn("A user with D&D 5e summoning and token creation permission must read this scroll.");
        return true;
    }
}

Hooks.on("dnd5e.preSummonToken", (activity, profile, config) => {
    if (!["scrollOfTitanSummoning", "scrollOfTarrasqueSummoning"].includes(identifier(activity.item))) return;
    Object.assign(config.tokenUpdates, {actorLink: false, disposition: CONST.TOKEN_DISPOSITIONS.HOSTILE});
    foundry.utils.setProperty(config.tokenUpdates, "flags." + moduleId + ".hostileTitan", true);
});

Hooks.on("updateActor", async actor => {
    if (!actor.isToken || !actor.token.flags[moduleId]?.hostileTitan || actor.system.attributes?.hp?.value !== 0) return;
    if (game.users.activeGM?.isSelf) await actor.token.delete();
});
