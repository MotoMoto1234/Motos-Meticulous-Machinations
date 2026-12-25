import {distanceInFeet, feetLabel} from "../../../lib/utilities/distance.mjs?mmm=4f20b322f76d35425579";
import {pickCompanionSpace, confirmSpace, placeCompanion, itemBy, localToken, setDefeated, updateLinkedTokens, updateChanged, linkCompanion, bondedPair, reviewEffects, withLock, keepCompanionOptions} from "../../shared/permanent-companions.mjs?mmm=4f20b322f76d35425579";

let bondKey = "persistentSteelDefender";
export let state = document => document?.flags.world?.[bondKey] ?? {};
export let statePath = field => `flags.world.${bondKey}.${field}`;
export let artificerLevel = actor => Number(actor.classes?.artificer?.system.levels ?? 0);
export let intMod = actor => Number(actor.system.abilities.int.mod);
export let ownerId = actor => chrisPremades.utils.socketUtils.firstOwner(actor, true);
export let escape = value => foundry.utils.escapeHTML(String(value));
export let online = userId => Boolean(game.users.get(userId)?.active);
export let hp = actor => actor.system.attributes.hp;
export let isDead = actor => actor.statuses.has("dead") || actor.effects.some(effect =>
    !effect.disabled && /^(dead|defeated)$/i.test(effect.name));
export let living = actor => actor && hp(actor).value > 0 && !isDead(actor);
export let distance = (a, b, wallsBlock = false) => a === b ? 0 : distanceInFeet(chrisPremades.utils.tokenUtils.getDistance(a, b, {wallsBlock}), a.document.parent);
export async function pair(actor) {
    let {smith, defender} = await bondedPair(actor, state, "smith", "defender");
    if (!itemBy(smith, "persistentSteelDefender") || !itemBy(defender, "persistentSteelBond")) return {};
    return {smith, defender};
}

export function panel(title, content) {
    return `<style>
    .application:has(.battle-smith-dialog){width:500px!important;min-width:0!important;max-width:calc(100vw - 24px)!important}
    .application:has(.battle-smith-dialog) .window-content{min-width:0;overflow:auto}
    .cpr-dialog:has(.battle-smith-dialog) :is(.form-group,.flex-col,.row-display,label,button,p){min-width:0;max-width:100%;white-space:normal;overflow-wrap:anywhere}
    .cpr-dialog:has(.battle-smith-dialog) .row-display{grid-template-columns:24px minmax(0,1fr);width:100%;gap:8px}
    .cpr-dialog:has(.battle-smith-dialog) :is(label,button.form-button){display:flex;align-items:center;gap:9px;text-align:left}
    .cpr-dialog:has(.battle-smith-dialog) :is(.button-text,.label-text){flex:1;text-align:left;margin:0;padding:0}
    .cpr-dialog:has(.battle-smith-dialog) :is(.button-image,.label-image){width:36px!important;height:36px!important;object-fit:contain;flex:0 0 36px;margin:0}
    </style><div class="battle-smith-dialog" style="padding:16px;border:1px solid #b6a172;border-radius:12px;background:linear-gradient(140deg,#142a3a,#1e242e 67%,#3b3022);color:#f2ecdf">
    <small style="color:#ebc580;letter-spacing:.17em">BATTLE SMITH</small><h2 style="color:#f4d69e;margin:9px 0">${title}</h2>${content}</div>`;
}

export async function animate(item, setting, source, destination) {
    if (!source || !destination || !game.modules.get("sequencer")?.active) return;
    if (chrisPremades.utils.itemUtils.getConfig(item, "playAnimation") === false) return;
    let defaults = {
        constructionVisual: "jb2a.impact.004.blue",
        joltDamageVisual: "jb2a.chain_lightning.primary.blue",
        joltHealVisual: "jb2a.healing_generic.03.burst.bluepurple",
        deflectVisual: "jb2a.shield.02.complete.01.white"
    };
    let file = chrisPremades.utils.itemUtils.getConfig(item, setting) || defaults[setting];
    try {
        if (!file || (!Sequencer.Database.entryExists(file) && !/\.(webm|webp|png|jpg|jpeg)$/i.test(file))) return;
        let sequence = new Sequence();
        let effect = sequence.effect().file(file).atLocation(source);
        if (setting === "joltDamageVisual" && source !== destination) effect.stretchTo(destination);
        await sequence.play();
    } catch (error) {
        console.warn("Battle Smith animation failed", error);
    }
}

export async function say(item, token, content) {
    await ChatMessage.implementation.create({
        speaker: ChatMessage.implementation.getSpeaker({actor: item.actor, token}),
        content
    });
}

async function synchronize(smith, defender, refill = false) {
    let ranks = artificerLevel(smith);
    let intelligence = intMod(smith);
    let proficiency = Number(smith.system.attributes.prof);
    let maximum = 5 + 5 * ranks;
    let changes = {
        "prototypeToken.actorLink": true,
        "system.attributes.ac.calc": "natural",
        "system.attributes.ac.flat": 12 + intelligence,
        "system.attributes.hp.max": maximum,
        "system.attributes.hp.formula": `${ranks}d8`,
        [statePath("intMod")]: intelligence,
        [statePath("proficiency")]: proficiency,
        [statePath("spellAttack")]: smith.classes.artificer.system.spellcasting?.attack ?? intelligence + proficiency
    };
    let language = smith.system.traits?.languages;
    if (language) {
        changes["system.traits.languages.value"] = Array.from(language.value ?? []);
        changes["system.traits.languages.custom"] = language.custom ?? "";
    }
    if (refill) Object.assign(changes, {
        "system.attributes.hp.value": maximum,
        "system.attributes.hp.temp": 0,
        "system.attributes.death.failure": 0,
        "system.attributes.death.success": 0,
        [statePath("built")]: true,
        [statePath("destroyedAt")]: null
    });
    else if (hp(defender).value > maximum) changes["system.attributes.hp.value"] = maximum;
    await updateChanged(defender, changes);
}

export async function bindDefender(smith) {
    if (artificerLevel(smith) < 3) return ui.notifications.warn("Steel Defender requires at least 3 Artificer levels.");
    if (smith.isToken) return ui.notifications.warn("Bind from the permanent Artificer actor or a linked token.");
    let candidates = game.actors.filter(actor => actor.type === "npc" &&
        itemBy(actor, "persistentSteelBond") && (!state(actor).smithUuid || state(actor).smithUuid === smith.uuid));
    if (!candidates.length) return ui.notifications.warn("Import the persistent Steel Defender actor before binding.");
    let userId = ownerId(smith);
    if (!online(userId)) return;
    let defender = await chrisPremades.utils.dialogUtils.selectDocumentDialog("Bind Steel Defender",
        panel("Pair the Artificer and Defender", "<p>Choose the permanent sidebar actor whose inventory, hit points and bond will carry across scenes.</p>"),
        candidates, {userId});
    if (!defender) return;
    return withLock(defender.uuid, async () => {
        if (state(defender).smithUuid && state(defender).smithUuid !== smith.uuid) {
            return ui.notifications.warn("That Defender is already bound to another Artificer.");
        }
        let previous = state(smith).defenderUuid && await fromUuid(state(smith).defenderUuid);
        if (previous && previous.uuid !== defender.uuid) {
            return ui.notifications.warn("This Artificer is already bound. Use their same sidebar actor for construction and restoration.");
        }
        await linkCompanion(smith, defender, {
            [statePath("role")]: "defender", [statePath("smithUuid")]: smith.uuid
        });
        await updateChanged(smith, {
            [statePath("role")]: "artificer",
            [statePath("defenderUuid")]: defender.uuid,
            [statePath("buildAvailable")]: state(smith).buildAvailable ?? true
        });
        await synchronize(smith, defender);
        ui.notifications.info(`${defender.name} is bound to ${smith.name}.`);
    });
}

let terminalStatuses = new Set(["dead", "defeated", "bleeding-out", "bleedingOut", "stable"]);
function isTerminal(effect) {
    return Array.from(effect.statuses).some(status => terminalStatuses.has(status)) ||
        /^(dead|defeated|bleeding out|stable)$/i.test(effect.name);
}

async function reviewCleanup(defender) {
    let effects = defender.effects.filter(effect => !effect.disabled && !effect.flags.world?.steelDefenderDodge);
    let selection = await reviewEffects(defender, effects, {
        title: "Steel Defender Effects",
        content: panel("Review the Repair Bench", "<p>Choose effects to remove. Harmful statuses are selected to start. The automation clears death markers when the Defender returns.</p>"),
        terminal: isTerminal, extra: ["diseased", "cursed"], exhaustion: "Clear Exhaustion"
    });
    return selection?.map(row => row.id);
}

async function clearWreck(defender, removals) {
    let ids = new Set(removals.filter(id => id !== "exhaustion"));
    for (let effect of defender.effects) if (isTerminal(effect) || effect.flags.world?.steelDefenderDodge) ids.add(effect.id);
    let present = Array.from(ids).filter(id => defender.effects.has(id));
    if (present.length) await chrisPremades.utils.genericUtils.deleteEmbeddedDocuments(defender, "ActiveEffect", present);
    if (removals.includes("exhaustion")) await updateChanged(defender, {"system.attributes.exhaustion": 0});
    await setDefeated(defender, false);
}

async function recordDestruction(defender) {
    if (!state(defender).built || hp(defender).value > 0) return;
    let deathTimes = defender.effects.filter(isTerminal).map(effect => effect._source?.duration?.startTime).filter(Number.isFinite);
    let when = state(defender).destroyedAt ?? Math.min(game.time.worldTime, ...deathTimes);
    await updateChanged(defender, {[statePath("destroyedAt")]: when});
    if (!defender.statuses.has("dead") && !defender.effects.some(effect => !effect.disabled && /^dead$/i.test(effect.name))) {
        let dead = await ActiveEffect.implementation.fromStatusEffect("dead");
        if (dead) await chrisPremades.utils.effectUtils.createEffect(defender, {...dead.toObject(), origin: defender.uuid}, {animate: false, keepId: true});
    }
    let deathStates = defender.effects.filter(effect => isTerminal(effect) && !effect.statuses.has("dead") &&
        !/^dead$/i.test(effect.name));
    if (deathStates.length) await chrisPremades.utils.genericUtils.deleteEmbeddedDocuments(defender, "ActiveEffect", deathStates.map(effect => effect.id));
}

export async function buildDefender(smith, defender, token, item) {
    if (!token || token.document.parent !== canvas.scene) return ui.notifications.warn("Place the Artificer's linked token on the current scene first.");
    let userId = ownerId(smith);
    if (!online(userId)) return;
    if (!state(smith).buildAvailable) return ui.notifications.warn("Finish a Long Rest before building or replacing the Defender.");
    let accepted = await chrisPremades.utils.dialogUtils.confirm("Construct Steel Defender",
        panel("Light the Forge", "<p>Confirm you have Smith's Tools in hand. Construction uses your Long Rest opportunity and activates the same sidebar actor at full HP.</p>"), {userId});
    if (!accepted) return;
    let choice = await pickCompanionSpace(token, defender, 1, 5, "Place the Steel Defender");
    if (!choice) return;
    let removals = await reviewCleanup(defender);
    if (!removals) return;
    await withLock(defender.uuid, async () => {
        if (!state(smith).buildAvailable || !living(smith) || token.document.parent !== canvas.scene) return;
        let placement = confirmSpace(choice);
        if (!placement) return;
        let placed = (await placeCompanion(placement)).object;
        await clearWreck(defender, removals);
        await synchronize(smith, defender, true);
        await updateChanged(defender, {"system.attributes.hd.spent": 0,
            [statePath("commandTurn")]: null, [statePath("actedTurn")]: null});
        let repair = itemBy(defender, "persistentSteelRepair");
        if (repair) await updateChanged(repair, {"system.uses.spent": 0});
        await updateChanged(smith, {[statePath("buildAvailable")]: false, [statePath("pendingRestoration")]: null});
        await say(item, token, `<p><strong>${escape(defender.name)}</strong> is ready at full HP. Its permanent actor and inventory are linked.</p>`);
        await animate(item, "constructionVisual", placed, placed);
    });
}

export async function startRestoration(smith, defender, token, item) {
    let userId = ownerId(smith);
    if (!online(userId)) return;
    let body = token && localToken(defender, token.document.parent);
    let separation = body && distance(token, body, true);
    if (!body || !(separation >= 0 && separation <= 5)) return ui.notifications.warn(`Move within ${feetLabel(5)} of the Defender's linked body to touch it.`);
    if (!state(defender).built || hp(defender).value > 0) return ui.notifications.warn("This activity restores a destroyed Defender.");
    if (state(smith).pendingRestoration) return ui.notifications.info("Restoration is already in progress.");
    await withLock(defender.uuid, () => recordDestruction(defender));
    if (game.time.worldTime - state(defender).destroyedAt > 3600) return ui.notifications.warn("The Defender has been destroyed for over an hour.");
    let slots = Object.entries(smith.system.spells).filter(([key, slot]) =>
        (/^spell[1-9]$/.test(key) || (key === "pact" && slot.level > 0)) && slot.value > 0);
    if (!slots.length) return ui.notifications.warn("An available spell slot is required.");
    let choice = await chrisPremades.utils.dialogUtils.buttonDialog("Restore Steel Defender",
        panel("Restart the Core", "<p>Spend a spell slot to repair the destroyed Defender. It returns at full HP after one minute of world time.</p>"),
        slots.map(([key, slot]) => [`${key === "pact" ? "Pact" : "Level " + key.slice(5)} slot (${slot.value} available)`, key]), {userId});
    if (!slots.some(([key]) => key === choice)) return;
    let removals = await reviewCleanup(defender);
    if (!removals) return;
    await withLock(defender.uuid, async () => {
        let value = smith.system.spells[choice]?.value ?? 0;
        if (!value || !living(smith) || hp(defender).value > 0 || state(smith).pendingRestoration ||
            game.time.worldTime - state(defender).destroyedAt > 3600 || !body.document.parent.tokens.has(body.id)) return;
        await updateChanged(smith, {
            [`system.spells.${choice}.value`]: value - 1,
            [statePath("pendingRestoration")]: {at: game.time.worldTime + 60, defenderUuid: defender.uuid, tokenUuid: body.document.uuid, removals}
        });
        await say(item, token, `<p><strong>${escape(defender.name)}</strong> will return at full HP in one minute.</p>`);
    });
}

export async function refreshBond(subject, {sync = false, notify = false, defender: linked} = {}) {
    let {smith, defender} = linked ? {smith: subject, defender: linked} : await pair(subject);
    if (!defender) {
        if (notify) ui.notifications.warn("Bind the permanent Steel Defender first.");
        return;
    }
    let item = itemBy(smith, "persistentSteelDefender");
    await withLock(defender.uuid, async () => {
        if (isDead(smith) && state(defender).built) {
            await updateLinkedTokens(defender, token => !token.hidden && {hidden: true});
            await updateChanged(defender, {"system.attributes.hp.value": 0, [statePath("built")]: false,
                [statePath("destroyedAt")]: null});
            await updateChanged(smith, {[statePath("pendingRestoration")]: null});
            return;
        }
        if (artificerLevel(smith) < 3) return;
        let pending = state(smith).pendingRestoration;
        if (pending?.defenderUuid === defender.uuid && pending.at <= game.time.worldTime && state(defender).built) {
            await clearWreck(defender, pending.removals);
            await synchronize(smith, defender, true);
            await updateChanged(smith, {[statePath("pendingRestoration")]: null});
            let restored = (await fromUuid(pending.tokenUuid))?.object;
            let restoredHere = restored?.document.parent === canvas.scene ? restored : null;
            await say(item, restoredHere, `<p><strong>${escape(defender.name)}</strong> returns at full HP.</p>`);
            await animate(item, "constructionVisual", restoredHere, restoredHere);
        } else {
            await recordDestruction(defender);
            if (sync) await synchronize(smith, defender);
        }
        if (notify) ui.notifications.info(`Refreshed ${defender.name}'s bond and statistics.`);
    });
}

export async function defenderRest(smith) {
    await updateChanged(smith, {[statePath("buildAvailable")]: true});
    await refreshBond(smith, {sync: true});
}

keepCompanionOptions("persistentSteelDefender", "battleSmithArcaneJolt", "persistentSteelDeflect");
