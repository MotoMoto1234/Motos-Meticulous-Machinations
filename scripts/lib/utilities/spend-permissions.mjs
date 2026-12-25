import {currentClientId, registerRequest, requestUser} from "./user-requests.mjs?mmm=4f20b322f76d35425579";

let grants = new Map();
let approvalDuration = 60000;
let actions = new Map([
    ["magicReflection", ["use", "Spend one Reaction on Magic Reflection"]],
    ["deftDeflectionManeuver", ["use", "Spend one Reaction and one Risk Die on Deft Deflection"]],
    ["riskGunslinger", ["use", "Spend one Reaction and one Risk Die on Skin of Your Teeth"]],
    ["bendLuck", ["approve", "Spend one Reaction and one Sorcery Point on Bend Luck"]],
    ["countercharm", ["sing", "Spend one Reaction on Countercharm"]],
    ["counterMage", ["inured", "Spend one Reaction to add 1d6 with Inured to Magic"]],
    ["persistentDrakeInfusedStrikes", ["yes", "Spend one Reaction on Infused Strikes"]],
    ["persistentSteelDeflect", ["deflect", "Spend one Reaction on Deflect Attack"]],
    ["primalBodyBlock", ["use", "Spend one Reaction on Body Block"]],
    ["primalHarry", ["use", "Spend one Reaction on Harry"]],
    ["dragonTouchedFocusStirring", ["protect", "Spend one Reaction to grant advantage on this saving throw"]],
    ["guardianCoil", ["use", "Spend one Reaction on Guardian Coil"]],
    ["shieldMaster", ["use", "Spend one Reaction on Interpose Shield"]],
    ["defenderHoneyEffect", ["protect", "Spend one Reaction on Defender Honey"]],
    ["luck", ["spend", "Spend one Luck Point"]],
    ["spellResistant", ["resist", "Spend one use of Magic Resistant to add 1d6"]],
    ["blueDragonMask", ["succeed", "Spend the Blue Dragon Mask’s Legendary Resistance"]],
    ["fourBellsOfTheLeviathan", ["succeed", "Spend one Legendary Resistance from Legendary Resolve"]],
    ["indomitable", ["reroll", "Spend one use of Indomitable"]]
]);

export function ownsActor(user, actor) {
    return !!(user && actor?.testUserPermission(user, "OWNER"));
}

export async function confirmGMAction(sender, actor, action) {
    if (!actor || game.user.id !== game.users.activeGM?.id) return false;
    if (sender.isGM) return true;
    let escape = foundry.utils.escapeHTML;
    let approved = await foundry.applications.api.DialogV2.confirm({
        window: {title: "MMM · GM authorization"}, modal: false, rejectClose: false,
        content: `<p>${escape(sender.name)} requests this action for <strong>${escape(actor.name)}</strong>.</p><p>${escape(action)}</p>`
    });
    return approved === true && game.user.id === game.users.activeGM?.id;
}

export function spendButton(spec, spend, sender) {
    let rule = actions.get(spend?.action);
    if (!rule) return;
    let actor = fromUuidSync(spend.actorUuid);
    if (actor?.documentName !== "Actor" || !ownsActor(game.user, actor) || ownsActor(sender, actor)) return;
    let fields = spec.inputs?.flatMap(([type, rows]) => type === "button" ? rows : []);
    let accept = fields?.filter(row => row.name === rule[0]);
    if (accept?.length !== 1) return;
    let label = rule[1];
    if (spend.action === "luck") {
        let feat = actor.items.get(spend.itemId);
        if (!feat) return;
        label += " on " + feat.name;
    }
    accept[0].label = label + " · " + actor.name;
    return rule[0];
}

export function allowSpend(sender, spend, cast) {
    let token = foundry.utils.randomID();
    let {actorUuid, action, itemId} = spend;
    grants.set(token, {senderId: sender.id, actorUuid, action, itemId, cast, expires: Date.now() + approvalDuration});
    setTimeout(() => grants.delete(token), approvalDuration);
    return {userId: game.user.id, clientId: currentClientId(), token};
}

export function takeApprovedCast(sender, token) {
    let grant = grants.get(token);
    if (!grant?.cast || grant.senderId !== sender.id || Date.now() >= grant.expires) return;
    grants.delete(token);
    return grant.cast;
}

registerRequest("verifySpend", (gm, data) => {
    if (!gm.isGM) return false;
    let grant = grants.get(data.token);
    if (!grant || grant.cast || Date.now() >= grant.expires || grant.senderId !== data.senderId ||
        grant.actorUuid !== data.actorUuid || grant.action !== data.action || grant.itemId !== data.itemId) return false;
    grants.delete(data.token);
    return true;
});

export async function canSpend(sender, actor, action, itemId, proof) {
    if (ownsActor(sender, actor)) return true;
    let owner = game.users.get(proof?.userId);
    if (!owner?.active || !ownsActor(owner, actor) || !game.user.isGM) return false;
    return await requestUser(owner.id, "verifySpend", {token: proof.token, senderId: sender.id, actorUuid: actor.uuid, action, itemId}, proof.clientId) === true;
}
