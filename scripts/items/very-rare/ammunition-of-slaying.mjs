import {damagedAmmunitionTarget, finishAmmunitionRiders, queueAmmunitionRider} from "../shared/selected-ammunition.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";

let cpr = "chris-premades";
let names = new Map([
    ["arrowOfSlaying", "Arrow of Slaying"],
    ["boltOfSlaying", "Bolt of Slaying"],
    ["firearmBulletOfSlaying", "Firearm Bullet of Slaying"],
    ["needleOfSlaying", "Needle of Slaying"],
    ["slingBulletOfSlaying", "Sling Bullet of Slaying"]
]);
let table = [
    [10, "aberration"], [15, "beast"], [20, "celestial"], [25, "construct"],
    [35, "dragon"], [45, "elemental"], [50, "humanoid"], [60, "fey"],
    [70, "fiend"], [75, "giant"], [80, "monstrosity"], [85, "ooze"],
    [90, "plant"], [100, "undead"]
];

function rollType() {
    let roll = 1 + Math.floor(CONFIG.Dice.randomUniform() * 100);
    return table.find(([limit]) => roll <= limit)[1];
}

function slayingName(item, base, type) {
    let name = item._source?.name ?? item.name;
    let previous = item.flags[cpr]?.config?.slayingType;
    if (name !== base && name !== base + " (" + label(previous) + ")") return;
    return base + " (" + label(type) + ")";
}

function label(type) {
    return type ? type[0].toUpperCase() + type.slice(1) : "";
}

Hooks.on("preCreateItem", function assignSlayingType(item) {
    let flags = item.flags?.[cpr];
    if (!flags?.activityIdentifiers?.slayingSave || item.pack) return;
    let base = names.get(flags.info?.identifier);
    if (!base) return;
    let type = flags.config?.slayingType;
    if (!type || type === "random") type = rollType();
    let changes = {"flags.chris-premades.config.slayingType": type};
    let name = slayingName(item, base, type);
    if (name) changes.name = name;
    item.updateSource(changes);
});

Hooks.on("preUpdateItem", function configureSlayingType(item, changes, options) {
    let incoming = changes.flags?.["==chris-premades"] ?? changes.flags?.[cpr];
    if (!incoming || item.pack) return;
    let previous = item.flags?.[cpr];
    let base = names.get(incoming.info?.identifier ?? previous?.info?.identifier);
    if (!base) return;
    if (!(incoming.activityIdentifiers ?? previous?.activityIdentifiers)?.slayingSave) return;
    let applying = options.diff === false && options.recursive === false && incoming.info?.identifier;
    let type = incoming.config?.slayingType;
    if (!type && !applying) return;
    if (applying && (!type || type === "random")) type = previous?.config?.slayingType;
    if (!type || type === "random") type = rollType();
    (incoming.config ??= {}).slayingType = type;
    if (!changes.name || changes.name === (item._source?.name ?? item.name)) {
        let name = slayingName(item, base, type);
        if (name) changes.name = name;
    }
});

async function impact(ammo, target) {
    let {itemUtils} = chrisPremades.utils;
    if (!globalThis.Sequence || !itemUtils.getConfig(ammo, "playAnimation")) return;
    let file = animationSource(itemUtils.getConfig(ammo, "impactAnimation"));
    if (!file) return;
    let opacity = Number(itemUtils.getConfig(ammo, "opacity"));
    await new Sequence().effect().file(file).atLocation(target).scaleToObject(1.6)
        .opacity(Number.isFinite(opacity) ? Math.min(1, Math.max(0, opacity)) : 0.9).play();
}

export async function slayingShot({workflow, macroItem: ammo, args}) {
    if (workflow.aborted || !workflow.activity?.attack || !ammo?.uuid || workflow.ammunition?.uuid !== ammo.uuid) return;
    let pass = args[0].macroPass;
    if (pass === "postRollFinished") return finishAmmunitionRiders(workflow);
    if (pass !== "preDamageApplication") return;
    let target = damagedAmmunitionTarget(workflow);
    if (!target || target.actor.type === "vehicle") return;
    let type = chrisPremades.utils.itemUtils.getConfig(ammo, "slayingType");
    if (!type || type === "random" || chrisPremades.utils.actorUtils.typeOrRace(target.actor) !== type) return;
    let activity = ammo.system.activities.get(ammo.flags[cpr].activityIdentifiers.slayingSave);
    if (!activity) return;
    queueAmmunitionRider(workflow, target, async () => {
        let result = await MidiQOL.completeActivityUse(activity, {
            consume: false,
            midiOptions: {targetUuids: [target.document.uuid], ignoreUserTargets: true, workflowOptions: {
                targetConfirmation: "none", autoRollDamage: "always", autoFastDamage: true
            }}
        }, {configure: false});
        if (result && !result.aborted) void impact(ammo, target).catch(error => console.warn("Slaying impact", error));
    });
}
