import {sceneFeet} from "../../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
let resolved = new WeakSet();
let outcomes = {
    fire: {color: "#ffad68", icon: "fa-fire", rule: "3d8 fire damage to the target and creatures within 5 feet."},
    ice: {color: "#a5e8ff", icon: "fa-snowflake", rule: "The target and creatures within 5 feet make a DC 17 Dexterity save. On a failure, they take 1d10 cold damage and are restrained until the end of your next turn."},
    necrotic: {color: "#d7a6ee", icon: "fa-skull", rule: "The target takes 2d6 necrotic damage. A failed DC 16 Strength save stuns it until the end of your next turn."},
    shrapnel: {color: "#e7d093", icon: "fa-burst", rule: "Six ranged attacks at +7 against the target. Each hit deals 1d6 piercing damage."}
};

async function showResult(ammo, activity, target, roll, outcome) {
    let {color, icon, rule} = outcomes[outcome];
    let escape = foundry.utils.escapeHTML;
    let content = `<section style="border:1px solid ${color};border-left-width:4px;background:linear-gradient(120deg,#14171c,#292731);padding:16px;color:#f2ece4">
        <div style="color:${color}"><i class="fa-solid ${icon}"></i> d6 &middot; ${roll.total}</div>
        <h2 style="color:${color};margin:6px 0">${escape(activity.name)}</h2>
        <p><strong>${escape(target.name)}</strong></p><p>${rule}</p>
        <small>The spent round is now ordinary ammunition.</small></section>`;
    await new foundry.applications.api.DialogV2({
        window: {title: ammo.name}, modal: false, content,
        buttons: [{action: "dismiss", label: "Dismiss", default: true}]
    }).render({force: true});
}

async function animate(ammo, target, outcome) {
    let {itemUtils} = chrisPremades.utils;
    if (!itemUtils.getConfig(ammo, "playAnimation")) return;
    let key = itemUtils.getConfig(ammo, outcome + "Animation");
    if (!key || !globalThis.Sequencer?.Database?.entryExists(key)) return;
    let opacity = Number(itemUtils.getConfig(ammo, "opacity") ?? 1);
    await new Sequence().effect().file(key).atLocation(target)
        .scaleToObject(outcome === "fire" || outcome === "ice" ? 3 : 1.5)
        .opacity(Number.isFinite(opacity) ? Math.clamp(opacity, 0, 1) : 1).play();
}

function areaTargets(target) {
    let nearby = MidiQOL.findNearby(null, target, sceneFeet(canvas.scene, 5), {includeIncapacitated: true});
    let creatures = nearby.filter(token => token.actor && token.actor.type !== "vehicle" &&
        chrisPremades.utils.actorUtils.typeOrRace(token.actor) !== "object");
    return [...new Set([target.document.uuid, ...creatures.map(token => token.document.uuid)])];
}

function use(activity, targetUuids) {
    return MidiQOL.completeActivityUse(activity, {
        consume: false,
        midiOptions: {targetUuids, ignoreUserTargets: true, workflowOptions: {
            targetConfirmation: "none", autoRollAttack: true, autoFastAttack: true,
            autoRollDamage: activity.type === "attack" ? "onHit" : "always", autoFastDamage: true
        }}
    }, {configure: false});
}

export async function cataclysmImpact({workflow, macroItem: ammo}) {
    if (workflow.aborted || !workflow.activity?.attack || !ammo?.uuid ||
        workflow.ammunition?.uuid !== ammo.uuid || resolved.has(workflow)) return;
    let hits = new Set([...workflow.hitTargets, ...(workflow.hitTargetsEC ?? [])]);
    if (!hits.size) return;
    resolved.add(workflow);
    let ids = ammo.flags["chris-premades"].activityIdentifiers;
    for (let target of hits) {
        if (!target.actor || workflow.aborted) continue;
        let roll = await new Roll("1d6").evaluate();
        let outcome = roll.total <= 2 ? "fire" : roll.total <= 4 ? "ice" : roll.total === 5 ? "necrotic" : "shrapnel";
        let activity = ammo.system.activities.get(ids[outcome]);
        await roll.toMessage({speaker: ChatMessage.getSpeaker({actor: workflow.actor, token: workflow.token}),
            flavor: foundry.utils.escapeHTML(ammo.name + " — " + activity.name)});
        void showResult(ammo, activity, target, roll, outcome).catch(error => console.warn("Cataclysm result dialog", error));
        void animate(ammo, target, outcome).catch(error => console.warn("Cataclysm animation", error));
        let targets = outcome === "fire" || outcome === "ice" ? areaTargets(target) : [target.document.uuid];
        if (outcome === "shrapnel") {
            for (let shot = 0; shot < 6; shot++) {
                let result = await use(activity, targets);
                if (!result || result.aborted) break;
            }
        } else {
            await use(activity, targets);
            if (outcome === "necrotic") await use(ammo.system.activities.get(ids.stun), targets);
        }
    }
}
