import {chargeDistance} from "./charger.mjs?mmm=4f20b322f76d35425579";
import {sceneFeet} from "../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {isHealingShot} from "../items/uncommon/shared/healing-arrow.mjs?mmm=4f20b322f76d35425579";
import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=4f20b322f76d35425579";
import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {ownsActor} from "../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let identifier = "skirmisher";
let cpr = "chris-premades";
let physical = new Set(["bludgeoning", "piercing", "slashing"]);
let attacks = new WeakMap();
let claims = new Set();
let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
let settings = [
    {category: "mechanics", type: "checkbox", value: "automatic", default: false,
        label: "Use Strike and Fade automatically on the first qualifying hit"}
];

registerMedkitRule(identifier, [], (item, changes) => {
    let previous = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr].config ??= {};
    for (let {value, default: fallback} of settings) next[value] = previous[value] ?? next[value] ?? fallback;
});

function ownTurn(combatant) {
    let combat = combatant?.parent;
    if (!combat?.started || combat.combatant?.id !== combatant.id) return;
    return [combat.uuid, combat.round, combat.turn].join(":");
}

function moved(document) {
    let distance = chargeDistance(document.movementHistory ?? [], {
        distanceOnly: true, measure: path => document.measureMovementPath(path).distance
    });
    return distance + 0.0001 >= sceneFeet(document.parent, 15);
}

function capture({trigger: {entity: item}, workflow}) {
    attacks.delete(workflow);
    if (workflow.aborted || workflow.activity?.type !== "attack") return;
    let document = workflow.token?.document;
    let combatant = document?.combatant;
    let turn = ownTurn(combatant);
    if (!turn || combatant.flags[moduleId]?.strikeAndFade === turn || !moved(document)) return;
    attacks.set(workflow, {item, combatant, turn});
}

function hit(workflow, plan) {
    if (!plan || workflow.aborted || workflow.isFumble || !workflow.attackRoll || isHealingShot(workflow) ||
        workflow.token?.document.combatant !== plan.combatant || ownTurn(plan.combatant) !== plan.turn ||
        plan.combatant.flags[moduleId]?.strikeAndFade === plan.turn ||
        workflow.actor.items.get(plan.item.id) !== plan.item || !(workflow.actor.system.attributes.prof > 0)) return;
    let targets = new Set([...(workflow.hitTargets ?? []), ...(workflow.hitTargetsEC ?? [])]);
    let [target] = targets;
    if (targets.size === 1 && target?.actor && target !== workflow.token &&
        target.document.parent === workflow.token.document.parent && target.actor.system.details?.type?.value !== "object") return target;
}

function damageType(rolls) {
    return rolls?.find(roll => roll.total > 0 && physical.has(roll.options.type))?.options.type;
}

function eligible(workflow, rolls) {
    let plan = attacks.get(workflow);
    return !!(hit(workflow, plan) && !plan.selection && !config(plan.item, "automatic") && damageType(rolls));
}

function choose({workflow, args}) {
    let plan = attacks.get(workflow);
    let target = hit(workflow, plan);
    if (target && !plan.selection) plan.selection = target.document.uuid;
    return args[0].roll;
}

async function claim(sender, {uuid, turn, itemId}) {
    let combatant = fromUuidSync(uuid);
    if (!turn || combatant?.documentName !== "Combatant" || ownTurn(combatant) !== turn ||
        combatant.flags[moduleId]?.strikeAndFade === turn || claims.has(uuid) ||
        !ownsActor(sender, combatant.actor) || !combatant.actor.items.get(itemId)?.flags[moduleId]?.skirmisher) return false;
    claims.add(uuid);
    try {
        await combatant.setFlag(moduleId, "strikeAndFade", turn);
        return true;
    } finally {
        claims.delete(uuid);
    }
}

registerRequest("useStrikeAndFade", (sender, data) => game.user.id === game.users.activeGM?.id && claim(sender, data));

async function finish({trigger: {entity: item}, workflow}) {
    let plan = attacks.get(workflow);
    let target = hit(workflow, plan);
    let type = damageType(workflow.damageRolls);
    if (!target || !type || item !== plan.item ||
        (plan.selection ? plan.selection !== target.document.uuid : !config(item, "automatic"))) return;
    attacks.delete(workflow);
    let data = {uuid: plan.combatant.uuid, turn: plan.turn, itemId: item.id};
    let gm = game.users.activeGM;
    let accepted = gm && gm.id !== game.user.id ? await requestUser(gm.id, "useStrikeAndFade", data) :
        await claim(game.user, data);
    if (!accepted) return;
    await chrisPremades.utils.workflowUtils.bonusDamage(workflow, String(workflow.actor.system.attributes.prof),
        {damageType: type, ignoreCrit: true});
}

registerItemMacros({identifier, name: "Skirmisher", version: "1.0", config: settings, midi: {actor: [
    {pass: "preAttackRollConfig", priority: 50, macro: capture},
    {pass: "damageRollComplete", priority: 35, macro: finish}
]}});

Hooks.once("ready", () => {
    CONFIG.MachinationsSkirmisher = {eligible, choose};
});
