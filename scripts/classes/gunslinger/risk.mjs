export let moduleId = "motos-meticulous-machinations";
export let cpr = "chris-premades";
export let feature = (actor, id) => chrisPremades.utils.itemUtils.getItemByIdentifier(actor, id);
export function counterMage(actor) {
    let candidates = actor?.identifiedItems?.get("counter-mage");
    if (!candidates) return;
    for (let item of candidates) if (item.flags[cpr]?.info?.identifier === "counterMage" && actor.items.get(item.id) === item) return item;
}
export let risk = actor => feature(actor, "riskGunslinger");
export let faces = actor => Number(actor.system.scale?.gunslinger?.risk?.faces) || 0;
export let turn = () => game.combat?.started ? [game.combat.uuid, game.combat.round, game.combat.turn].join(":") : null;
export let ownTurn = actor => !game.combat?.started || game.combat.combatant?.actor?.uuid === actor.uuid;
export let rangedWeapon = item => item?.type === "weapon" && ["simpleR", "martialR", "firearm"].includes(item.system.type.value);
export let rangedAttack = workflow => workflow?.item?.type === "weapon" && !!workflow.activity?.attack &&
    chrisPremades.utils.workflowUtils.getActionType(workflow) === "rwak";
export let held = actor => actor.items.some(item => rangedWeapon(item) && item.system.equipped);
export let config = (item, key) => chrisPremades.utils.itemUtils.getConfig(item, key);
export let reserve = item => Math.max(0, Number(config(item, "reserveDice")) || 0);

let pending = new Map();

export async function changeRisk(actor, cost, valid = () => true) {
    let previous = pending.get(actor.uuid) ?? Promise.resolve();
    let next = previous.catch(() => {}).then(async () => {
        let pool = risk(actor);
        if (!pool || !valid() || (cost > 0 ? !(pool.system.uses.value >= cost) : !pool.system.uses.spent)) return false;
        await chrisPremades.utils.genericUtils.update(pool, {"system.uses.spent": pool.system.uses.spent + cost});
        return true;
    });
    pending.set(actor.uuid, next);
    try {
        return await next;
    } finally {
        if (pending.get(actor.uuid) === next) pending.delete(actor.uuid);
    }
}

export function privateRoll(workflow) {
    let card = workflow.chatCard;
    return card?.blind || card?.whisper?.length || workflow.whisperAttackCard ||
        [workflow.attackRoll?.options?.rollMode, workflow.rollOptions?.rollMode, workflow.activity?.midiProperties?.rollMode]
            .some(mode => ["blindroll", "gmroll", "selfroll"].includes(mode));
}

export async function animate(item, source, target, workflow, impactKey = "impactAnimation") {
    if (!source || !target || source.document.hidden || target.document.hidden || privateRoll(workflow) || !globalThis.Sequence) return;
    try {
        if (!config(item, "playAnimation") || item.flags.autoanimations?.isEnabled) return;
        let sequence = new Sequence();
        let valid = file => file && (!file.startsWith("jb2a.") || globalThis.Sequencer?.Database?.entryExists(file));
        let path = config(item, "projectileAnimation")?.trim();
        let impact = config(item, impactKey)?.trim();
        if (valid(path)) sequence.effect().file(path).atLocation(source).stretchTo(target);
        if (valid(impact)) sequence.effect().file(impact).atLocation(target).delay(200);
        if (valid(path) || valid(impact)) await sequence.play();
    } catch (error) {
        console.warn("MMM could not animate " + item.name, error);
    }
}
