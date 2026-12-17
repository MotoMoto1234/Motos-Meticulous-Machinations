import {withinFeet, feetLabel} from "../../../lib/utilities/distance.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {pickCompanionSpace, confirmSpace, placeCompanion, itemBy, linkedTokens, localToken, setDefeated, updateLinkedTokens, updateChanged, linkCompanion, bondedPair, reviewEffects, withLock} from "../../shared/permanent-companions.mjs?mmm=fcf2b8787cae4e4d8ac9";

export let elements = ["acid", "cold", "fire", "lightning", "poison"];
let key = "drakewardenPersistent";
export let flag = actor => actor?.flags.world?.[key] ?? {};
export let escape = value => foundry.utils.escapeHTML(String(value));
let panel = (title, body) => `<div style="padding:18px;border:1px solid #bd9659;border-radius:14px;background:radial-gradient(ellipse at top right,#374b48,#151c27 70%);color:#f2eee4;overflow-wrap:anywhere"><div style="font-size:10px;letter-spacing:2px;color:#dab675">DRAKEWARDEN · AN ENDURING BOND</div><h2 style="color:#f4d293;margin:12px 0">${title}</h2>${body}</div>`;
let dialogPanel = (title, body) => `<style>
.application:has(.drakewarden-dialog) {width:520px !important;min-width:0 !important;max-width:calc(100vw - 32px) !important;max-height:calc(100vh - 32px) !important;}
.application:has(.drakewarden-dialog) .window-content {min-width:0;overflow:auto;}
.cpr-dialog:has(.drakewarden-dialog) {min-width:0;width:100%;overflow-x:hidden;box-sizing:border-box;}
.cpr-dialog:has(.drakewarden-dialog) :is(.form-group,.flex-col,.row-display,label,.button-text,.label-text) {min-width:0;max-width:100%;box-sizing:border-box;white-space:normal;overflow-wrap:anywhere;}
.cpr-dialog:has(.drakewarden-dialog) .form-group > .flex-col {width:100%;margin:0;}
.cpr-dialog:has(.drakewarden-dialog) .form-group > .row-display {width:100%;margin:0;grid-template-columns:24px minmax(0,1fr);gap:8px;}
.cpr-dialog:has(.drakewarden-dialog) .form-group :is(button.form-button,label) {display:flex;align-items:center;gap:10px;text-align:left;}
.cpr-dialog:has(.drakewarden-dialog) .form-group button.form-button {height:auto;min-height:42px;width:100%;margin:3px 0;padding:8px 10px;white-space:normal;}
.cpr-dialog:has(.drakewarden-dialog) .form-group :is(p.button-text,p.label-text) {flex:1;margin:0;padding:0;text-align:left;line-height:1.4;}
.cpr-dialog:has(.drakewarden-dialog) .form-group :is(img.button-image,img.label-image) {flex:0 0 40px;float:none;width:40px !important;height:40px !important;margin:0;object-fit:contain;}
.drakewarden-dialog {min-width:0;max-width:100%;}
.drakewarden-dialog > div {box-sizing:border-box;max-width:100%;}
</style><div class="drakewarden-dialog">${panel(title, body)}</div>`;
let owner = actor => chrisPremades.utils.socketUtils.firstOwner(actor, true);
export let level = ranger => Number(ranger.classes?.ranger?.system.levels ?? 0);
export let living = actor => actor && actor.system.attributes.hp.value > 0 && !actor.statuses.has("dead");
let roundKey = () => game.combat ? `${game.combat.uuid}:${game.combat.round}` : "outsideCombat";
export let pair = actor => bondedPair(actor, flag, "ranger", "drake");

export async function choose(actor, title, body, choices) {
    return chrisPremades.utils.dialogUtils.buttonDialog(title, dialogPanel(title, body), choices, {userId: owner(actor)});
}

async function managedEffect(actor, id, changes, enabled, name) {
    let current = actor.effects.find(effect => effect.flags.world?.drakewardenEffect === id);
    if (!enabled) {
        if (current) await chrisPremades.utils.genericUtils.remove(current);
        return;
    }
    if (current) return updateChanged(current, {changes});
    await chrisPremades.utils.effectUtils.createEffect(actor, {name, img: "icons/creatures/reptiles/dragon-horned-blue.webp", changes,
        flags: {world: {drakewardenEffect: id}, dae: {showIcon: false}}});
}

async function synchronize(ranger, drake, {heal = false, essence} = {}) {
    let ranks = level(ranger), pb = Number(ranger.system.attributes.prof);
    let element = essence ?? flag(drake).essence ?? "fire";
    let size = ranks >= 15 ? "lg" : ranks >= 7 ? "med" : "sm";
    let dimension = ranks >= 15 ? 2 : 1;
    let mounted = ranks >= 7 && ranks < 15 && isMounted(ranger, drake);
    let changes = {
        "system.attributes.ac.calc": "natural", "system.attributes.ac.flat": 14 + pb,
        "system.attributes.hp.max": 5 + ranks * 5, "system.attributes.hp.formula": `${ranks}d10`,
        "system.attributes.movement.walk": "40", "system.attributes.movement.fly": ranks >= 7 && !mounted ? "40" : "0",
        "system.traits.size": size, "system.traits.di.value": [element],
        "prototypeToken.actorLink": true, "prototypeToken.width": dimension, "prototypeToken.height": dimension,
        "prototypeToken.flags.Rideable.issetRideableFlag": ranks >= 7,
        "prototypeToken.flags.Rideable.MaxRiderFlag": 1,
        [`flags.world.${key}.essence`]: element
    };
    if (heal) Object.assign(changes, {"system.attributes.hp.value": 5 + ranks * 5, "system.attributes.hp.temp": 0,
        "system.attributes.death.success": 0, "system.attributes.death.failure": 0, "system.attributes.hd.spent": 0, [`flags.world.${key}.summoned`]: true});
    await updateChanged(drake, changes);
    await managedEffect(drake, "proficiency", [{key: "system.attributes.prof", mode: 5, value: String(pb), priority: 50}], true, "Drakewarden — Shared Proficiency");
    let bite = itemBy(drake, "persistentDrakeBite");
    if (bite) {
        let parts = [{number: 1, denomination: 6, bonus: "@prof", types: ["piercing"], custom: {enabled: false}, scaling: {mode: "", number: 1}}];
        if (ranks >= 7) parts.push({number: ranks >= 15 ? 2 : 1, denomination: 6, bonus: "", types: [element], custom: {enabled: false}, scaling: {mode: "", number: 1}});
        await updateChanged(bite, {"system.activities.drakeBiteAtk0001.damage.parts": parts});
    }
    await updateLinkedTokens(drake, token => {
        if (token.width !== dimension || token.height !== dimension ||
            token.flags.Rideable?.issetRideableFlag !== (ranks >= 7) || token.flags.Rideable?.MaxRiderFlag !== 1)
            return {width: dimension, height: dimension, "flags.Rideable.issetRideableFlag": ranks >= 7, "flags.Rideable.MaxRiderFlag": 1};
    });
    await syncResistance(ranger, drake);
}

export async function syncResistance(ranger, drake) {
    let enabled = level(ranger) >= 7 && flag(drake).summoned && living(drake) && !ranger.statuses.has("dead");
    await managedEffect(ranger, "essenceResistance", [{key: "system.traits.dr.value", mode: 2, value: flag(drake).essence, priority: 20}],
        enabled, "Drakewarden — Bond Resistance");
}

export async function link(ranger) {
    if (ranger.isToken) return ui.notifications.warn("Bind from a sidebar Ranger or a linked token.");
    if (level(ranger) < 3) return ui.notifications.warn("Drake Companion requires at least 3 Ranger levels.");
    let candidates = game.actors.filter(actor => actor.type === "npc" && (flag(actor).role === "drake" || actor.system.details.type?.value === "dragon"));
    let drake = await chrisPremades.utils.dialogUtils.selectDocumentDialog("Bind Your Drake", dialogPanel("One Soul, One Companion", "<p>Choose the permanent world actor. This binds the actors; it does not summon, heal, or spend a use. Import the supplied drake actor first.</p>"), candidates, {userId: owner(ranger)});
    if (!drake) return;
    return withLock(drake.uuid, async () => {
        let oldDrake = flag(ranger).drakeUuid && await fromUuid(flag(ranger).drakeUuid);
        if (oldDrake && oldDrake.uuid !== drake.uuid) return ui.notifications.warn("This ranger already has a permanent drake. Choose that same actor to preserve the bond.");
        if (flag(drake).rangerUuid && flag(drake).rangerUuid !== ranger.uuid) return ui.notifications.warn("That drake is already bound to a different ranger.");
        if (!itemBy(drake, "persistentDrakeBite")) return ui.notifications.warn("Import the automated Drake Companion actor before binding it.");
        await linkCompanion(ranger, drake, {
            [`flags.world.${key}.role`]: "drake", [`flags.world.${key}.rangerUuid`]: ranger.uuid
        });
        await chrisPremades.utils.genericUtils.setFlag(ranger, "world", key, {...flag(ranger), role: "ranger", drakeUuid: drake.uuid});
        await synchronize(ranger, drake);
        ui.notifications.info(`${drake.name} is permanently bound to ${ranger.name}.`);
    });
}

export async function payment(ranger, item, minimum, label) {
    let choices = [];
    if (item.system.uses.value > 0) choices.push(["Use Long-Rest Charge", "free"]);
    for (let [key, slot] of Object.entries(ranger.system.spells)) {
        let slotLevel = key === "pact" ? Number(slot.level) : Number(key.replace("spell", ""));
        if (slotLevel >= minimum && slot.value > 0) choices.push([`${key === "pact" ? "Pact" : "Level " + slotLevel} Slot (${slot.value} left)`, key]);
    }
    if (!choices.length) {ui.notifications.warn(`No available charge or level ${minimum}+ spell slot.`); return;}
    choices.push(["Cancel", "cancel"]);
    let selected = await choose(ranger, label, "<p>Choose how to fuel the bond. No resource is spent until the remaining choices are confirmed.</p>", choices);
    return selected && selected !== "cancel" ? selected : null;
}

export async function spend(ranger, item, resource) {
    if (resource === "free") {
        if (!(item.system.uses.value > 0)) throw new Error("The long-rest charge is no longer available.");
        await chrisPremades.utils.genericUtils.update(item, {"system.uses.spent": Number(item.system.uses.spent ?? 0) + 1});
    } else {
        let value = ranger.system.spells[resource]?.value;
        if (!(value > 0)) throw new Error("The selected spell slot is no longer available.");
        await chrisPremades.utils.genericUtils.update(ranger, {[`system.spells.${resource}.value`]: value - 1});
    }
}

async function cleanupChoices(drake) {
    let effects = chrisPremades.utils.actorUtils.getEffects(drake, {includeItemEffects: true}).filter(effect => !effect.flags.world?.drakewardenEffect);
    return reviewEffects(drake, effects, {
        title: "Drake Rebirth — GM Effect Review",
        content: dialogPanel("Shed the Wounds of Battle",
            "<p>Select detrimental effects to clear. Known harmful statuses and their local non-concentration parent effects are preselected. Inspect unclassified effects yourself. Beneficial effects are not automatically removed.</p><p>Cancel stops the summon without spending its resource.</p>"),
        extra: ["defeated", "diseased", "cursed"],
        exhaustion: `Exhaustion (${drake.system.attributes.exhaustion} levels)`
    });
}

export async function summon(ranger, item, rangerToken) {
    let {drake} = await pair(ranger);
    if (!drake) return ui.notifications.warn("Use Bind Permanent Drake first.");
    if (!rangerToken || level(ranger) < 3) return;
    let resource = await payment(ranger, item, 1, "Call Your Drake");
    if (!resource) return;
    let essence = await choose(ranger, "Awaken the Draconic Essence", `<p>${escape(drake.name)} returns in a form shaped by your bond. Choose its immunity and elemental damage.</p>`, elements.map(type => [type.capitalize(), type]));
    if (!elements.includes(essence)) return;
    let dimension = level(ranger) >= 15 ? 2 : 1;
    let choice = await pickCompanionSpace(rangerToken, drake, dimension, 30, "Place your drake");
    if (!choice) return;
    let removals = await cleanupChoices(drake);
    if (!removals) return;
    await withLock(drake.uuid, async () => {
        let scene = rangerToken.document.parent;
        if (scene !== canvas.scene || (await pair(ranger)).drake !== drake) return ui.notifications.warn("The scene or drake bond changed. Try again.");
        let placement = confirmSpace(choice);
        if (!placement) return;
        if (game.Rideable) for (let token of linkedTokens(drake))
            if (token.flags.Rideable?.RidersFlag?.length) await game.Rideable.UnMountallRiders(token);
        await spend(ranger, item, resource);
        for (let row of removals) {
            if (row.id === "exhaustion") await chrisPremades.utils.genericUtils.update(drake, {"system.attributes.exhaustion": 0});
            else {
                let effect = await fromUuid(row.effect.uuid);
                if (effect) await chrisPremades.utils.genericUtils.remove(effect);
            }
        }
        await synchronize(ranger, drake, {heal: true, essence});
        let token = await placeCompanion(placement, {width: dimension, height: dimension});
        if (game.combat?.scene?.id === scene.id && game.combat.combatants.some(combatant => combatant.actor?.uuid === ranger.uuid)) {
            if (!game.combat.combatants.some(combatant => combatant.tokenId === token.id))
                await chrisPremades.utils.genericUtils.createEmbeddedDocuments(game.combat, "Combatant", [{tokenId: token.id, sceneId: scene.id, actorId: drake.id}]);
            await alignInitiative(game.combat, ranger, drake);
        }
        await setDefeated(drake, false);
        await ChatMessage.implementation.create({speaker: ChatMessage.implementation.getSpeaker({actor: ranger, token: rangerToken}),
            content: panel("The Bond Rekindles", `<p>${escape(drake.name)} returns at full HP with <strong>${escape(essence)}</strong> essence. This is the same permanent actor; its inventory and bond persist.</p>`)});
    });
}

async function alignInitiative(combat, ranger, drake) {
    if (!combat) return;
    let leader = combat.combatants.find(combatant => combatant.actor?.uuid === ranger.uuid);
    if (!leader || leader.initiative === null) return;
    let companions = combat.combatants.filter(combatant => combatant.actor?.uuid === drake.uuid);
    let updates = companions.filter(combatant => combatant.initiative !== leader.initiative - 0.01)
        .map(combatant => ({_id: combatant.id, initiative: leader.initiative - 0.01}));
    if (updates.length) await chrisPremades.utils.genericUtils.updateEmbeddedDocuments(combat, "Combatant", updates);
}

export async function refresh(actor) {
    let {ranger, drake} = await pair(actor);
    if (!ranger || !drake) return;
    return refreshPair(ranger, drake);
}

function refreshPair(ranger, drake) {
    return withLock(drake.uuid, async () => {
        await synchronize(ranger, drake);
        await alignInitiative(game.combat, ranger, drake);
    });
}

export async function mount(ranger, rangerToken) {
    let {drake} = await pair(ranger);
    if (!drake || !rangerToken) return ui.notifications.warn("Bind your drake and place both tokens on this scene first.");
    if (!game.modules.get("Rideable")?.active || !game.Rideable) return ui.notifications.warn("Rideable must be enabled to mount your drake.");
    let mountToken = localToken(drake, rangerToken.document.parent);
    if (!mountToken) return ui.notifications.warn("Your drake is not on this scene.");
    let mounted = (mountToken.document.flags.Rideable?.RidersFlag ?? []).includes(rangerToken.id);
    if (!mounted && (!living(drake) || level(ranger) < 7 || chrisPremades.utils.actorUtils.getSize(ranger) > 2))
        return ui.notifications.warn("Mounting requires a living drake, ranger level 7+, and a Medium or smaller ranger.");
    let canReach = () => {
        let distance = chrisPremades.utils.tokenUtils.getDistance(rangerToken, mountToken);
        return withinFeet(distance, 5);
    };
    if (!mounted && !canReach()) return ui.notifications.warn(`Move within ${feetLabel(5)} of your drake first.`);
    let action = await choose(ranger, mounted ? "Dismount Your Drake" : "Take to the Saddle",
        `<p>${mounted ? "Dismount" : "Mount"} ${escape(drake.name)} using Rideable.</p><p>Account for the normal mounting movement cost manually.${level(ranger) < 15 ? " The drake cannot use its flight while you ride it." : " Your perfected bond allows mounted flight."}</p>`,
        [[mounted ? "Dismount" : "Mount", "yes"], ["Cancel", "no"]]);
    if (action !== "yes" || (!mounted && !canReach())) return;
    if (mounted) return game.Rideable.UnMount([rangerToken.document]);
    return game.Rideable.Mount([rangerToken.document], mountToken.document, {});
}

export async function command(ranger) {
    let {drake} = await pair(ranger);
    if (!living(drake)) return ui.notifications.warn("Your drake must be conscious to receive a command.");
    let accepted = await choose(ranger, "Command Your Companion", "<p>Use your Bonus Action to command your drake to take an action other than Dodge on its turn. Choose and resolve that action on the drake’s sheet.</p>", [["Issue Command", "yes"], ["Cancel", "no"]]);
    if (accepted !== "yes") return;
    await chrisPremades.utils.genericUtils.setFlag(drake, "world", key, {...flag(drake), commandedRound: roundKey()});
    await ChatMessage.implementation.create({content: panel("A Word, A Will", `<p>${escape(ranger.name)} commands ${escape(drake.name)} this round.</p>`), speaker: ChatMessage.implementation.getSpeaker({actor: ranger})});
}

export async function drakeTurn(drake, drakeToken) {
    let {ranger} = await pair(drake);
    if (!ranger || !living(drake)) return;
    await refreshPair(ranger, drake);
    let rangerToken = localToken(ranger, drakeToken.document.parent);
    let unrestricted = flag(drake).commandedRound === roundKey() ||
        (rangerToken ? chrisPremades.utils.tokenUtils.checkIncapacitated(rangerToken) : ranger.statuses.has("incapacitated"));
    let text = unrestricted ? "<p>You can take your commanded action. If your ranger is Incapacitated, you may choose any action.</p>" :
        "<p>Your ranger has not commanded another action this round. Your action is <strong>Dodge</strong>. You can still move and use your reaction.</p>";
    let result = await choose(drake, "Your Drake’s Turn", text,
        unrestricted ? [["Understood", "ok"]] : [["Take Dodge", "dodge"], ["Resolve Manually", "manual"]]);
    if (result === "dodge") {
        let dodge = itemBy(drake, "persistentDrakeDodge");
        if (dodge) await chrisPremades.utils.workflowUtils.syntheticItemRoll(dodge, [drakeToken], {options: {asUser: owner(drake)}});
    }
}

function isMounted(ranger, drake) {
    return linkedTokens(drake).some(token =>
        token.flags.Rideable?.RidersFlag?.some(id => token.parent.tokens.get(id)?.actorId === ranger.id));
}

async function rideChanged(rider, mount) {
    if (!game.users.activeGM?.isSelf || !mount?.actorLink || !rider?.actorLink) return;
    let ranger = rider.actor;
    if (!flag(ranger).drakeUuid || flag(ranger).drakeUuid !== mount.actor?.uuid || flag(mount.actor).rangerUuid !== ranger.uuid) return;
    if (level(ranger) >= 7 && level(ranger) < 15)
        await updateChanged(mount.actor, {"system.attributes.movement.fly": isMounted(ranger, mount.actor) ? "0" : "40"});
}

Hooks.on("Rideable.Mount", rideChanged);
Hooks.on("Rideable.UnMount", rideChanged);
