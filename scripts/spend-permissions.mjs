import {currentClientId, registerRequest, requestUser} from "./user-requests.mjs";

let grants = new Map();
let actions = new Map([
    ["defenderHoneyEffect", ["protect", "Spend one Reaction"]],
    ["luck", ["spend", "Spend one Luck Point"]],
    ["indomitable", ["reroll", "Spend one use of Indomitable"]]
]);

export function ownsActor(user, actor) {
    return !!(user && actor && (user.isGM || actor.testUserPermission(user, "OWNER")));
}

export async function confirmGMAction(sender, actor, action) {
    if (!actor || game.user.id !== game.users.activeGM?.id) return false;
    if (sender.isGM) return true;
    let escape = foundry.utils.escapeHTML;
    return await foundry.applications.api.DialogV2.confirm({
        window: {title: "MMM · GM authorization"}, modal: false, rejectClose: false,
        content: `<p>${escape(sender.name)} requests this action for <strong>${escape(actor.name)}</strong>.</p><p>${escape(action)}</p>`
    });
}

export function spendButton(spec, spend, sender) {
    let rule = actions.get(spend?.action);
    if (!rule) return;
    let actor = fromUuidSync(spend.actorUuid);
    if (actor?.documentName !== "Actor" || !ownsActor(game.user, actor) || ownsActor(sender, actor)) return;
    let label = rule[1] + " · " + actor.name;
    let fields = spec.inputs?.flatMap(([type, rows]) => type === "button" ? rows : []);
    let accept = fields?.filter(row => row.name === rule[0]);
    if (accept?.length !== 1) return;
    accept[0].label = label;
    return rule[0];
}

export function allowSpend(sender, spend) {
    let token = foundry.utils.randomID();
    grants.set(token, {senderId: sender.id, actorUuid: spend.actorUuid, action: spend.action, itemId: spend.itemId});
    setTimeout(() => grants.delete(token), 60000);
    return {userId: game.user.id, clientId: currentClientId(), token};
}

registerRequest("verifySpend", (gm, data) => {
    if (!gm.isGM) return false;
    let grant = grants.get(data.token);
    if (!grant || grant.senderId !== data.senderId || grant.actorUuid !== data.actorUuid ||
        grant.action !== data.action || grant.itemId !== data.itemId) return false;
    grants.delete(data.token);
    return true;
});

export async function canSpend(sender, actor, action, itemId, proof) {
    if (ownsActor(sender, actor)) return true;
    let owner = game.users.get(proof?.userId);
    if (!owner?.active || !ownsActor(owner, actor) || !game.user.isGM) return false;
    return await requestUser(owner.id, "verifySpend", {token: proof.token, senderId: sender.id, actorUuid: actor.uuid, action, itemId}, proof.clientId) === true;
}
