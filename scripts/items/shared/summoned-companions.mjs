import {registerMedkitFamily, keepMedkitFlags} from "../../lib/utilities/medkit.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {moduleId as mod, spendOne} from "../../lib/utilities/item.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {state, remove, update} from "../../lib/utilities/effect.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {companionTokens, linkedSummons} from "../../lib/utilities/token.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareVox, unwindSeeker} from "../common/vox-seeker.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareSeedMount} from "../common/shared/seed-companions.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {prepareRaven, trackRaven} from "../uncommon/feather-token-raven.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {clearSpentStone, markSpentStone, prepareSpiritToken} from "../uncommon/orc-stone.mjs?mmm=fcf2b8787cae4e4d8ac9";
import {setWonderPower} from "./wound-wonders.mjs?mmm=fcf2b8787cae4e4d8ac9";

let companionConfig = item => state(item).companion;
let primaryGM = () => game.user.id === game.users.activeGM?.id;
let turnHolder = token => state(token).initiativeHolder ?? state(token).broomHolder;

function trackToken(token) {
    let flags = token.flags?.[mod];
    if (!flags?.summonItem && !flags?.initiativeHolder && !flags?.summonExpires) return;
    companionTokens.add(token);
    trackRaven(token, true);
}

function trackScene(scene) {
    for (let token of scene.tokens) trackToken(token);
}

Hooks.once("ready", () => {
    for (let scene of game.scenes) trackScene(scene);
});
Hooks.on("createScene", trackScene);
Hooks.on("createToken", trackToken);

Hooks.on("deleteToken", token => {
    if (!companionTokens.delete(token)) return;
    trackRaven(token, false);
    if (state(token).orcSpirit && primaryGM()) return clearSpentStone(state(token).summonItem);
});

Hooks.on("deleteScene", async scene => {
    let stones = new Set();
    for (let token of companionTokens) {
        if (token.parent !== scene) continue;
        companionTokens.delete(token);
        trackRaven(token, false);
        if (state(token).orcSpirit) stones.add(state(token).summonItem);
    }
    if (primaryGM()) for (let uuid of stones) await clearSpentStone(uuid);
});

Hooks.on("preUpdateItem", (item, changes) => {
    if (changes.system?.uses?.spent === 0 && companionConfig(item)?.retainSummon &&
        item.system.uses.spent > 0 && state(item).placedSummon)
        foundry.utils.setProperty(changes, "flags." + mod + ".-=placedSummon", null);
});

Hooks.on("dnd5e.activityConsumption", (activity, config, message, updates) => {
    if (activity.type !== "summon" || !companionConfig(activity.item)?.retainSummon) return;
    let item = activity.actor?.items.get(activity.item.id);
    if (!item || item.system.quantity <= 1) return;
    let spend = updates.item.find((row) => row._id === item.id && row["system.uses.spent"] === 1);
    if (!spend) return;
    let remaining = item.toObject();
    remaining._id = foundry.utils.randomID();
    remaining.system.quantity = item.system.quantity - 1;
    remaining.system.uses.spent = 0;
    for (let key of ["placedSummon", "woundUntil", "plantedAt"]) delete remaining.flags[mod][key];
    (updates.create ??= []).push(remaining);
    spend["system.quantity"] = 1;
});

function alreadyPlaced(activity, profile) {
    let recipe = companionConfig(activity.item);
    if (!recipe) return false;
    let source = activity.actor?.items.get(activity.item.id);
    let r = companionConfig(source);
    if (
        recipe.orcStone &&
        (!source ||
            state(source).stoneDust ||
            !source.system.attuned ||
            state(source).stoneRecipient !== activity.actor.uuid)
    )
        return true;
    if ((recipe.broom || recipe.windDays || recipe.shareInitiative) && (!r || (!r.spendOnPlacement && !source.system.uses.spent))) return true;
    if (recipe.shareInitiative && profile && !source.system.activities.get(activity.id)?.profiles.some(entry => entry.uuid === profile.uuid))
        return true;
    if (recipe.ink && (!source || !source.system.attuned || state(source).inkLost || !state(source).boundUncommon || state(source).rechargeAt > game.time.worldTime))
        return true;
    if (r?.multiple)
        return (
            (state(source).placements ?? 0) >= source.system.uses.spent ||
            (r.knight && profile && state(source).usedProfiles?.includes(profile.uuid))
        );
    return r?.retainSummon && (state(source).placedSummon || linkedSummons(source).length);
}

Hooks.on("dnd5e.preSummon", (activity, profile) => {
    if (alreadyPlaced(activity, profile)) {
        ui.notifications.warn("This item has already placed its summon.");
        return false;
    }
});

function prepareCompanionTurn(r, a, config) {
    if (r.broom || r.windDays || r.shareInitiative) {
        let holder = a.getUsageToken();
        if (!holder) return false;
        config.tokenUpdates["flags." + mod + (r.broom ? ".broomHolder" : ".initiativeHolder")] = holder.uuid;
        if (r.broom || r.windDays) config.actorUpdates["system.attributes.hp.value"] = config.actor.system.attributes.hp.max;
        if (r.windDays) {
            config.tokenUpdates["flags." + mod + ".woundWonder"] = true;
            config.tokenUpdates["flags." + mod + ".summonExpires"] = game.time.worldTime + r.windDays * 86400;
        }
    }
}

function prepareDismissal(r, config, a) {
    if (r.dismiss) {
        config.tokenUpdates.disposition = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
        config.tokenUpdates["flags." + mod + ".dismissOnDeath"] = true;
        if (!r.serpent) {
            config.actorUpdates["system.traits.languages.value"] = [...a.actor.system.traits.languages.value];
            config.actorUpdates["system.traits.languages.custom"] = a.actor.system.traits.languages.custom;
        }
    }
}

Hooks.on("dnd5e.preSummonToken", (a, profile, config) => {
    let r = companionConfig(a.item);
    if (!r?.summon && !r?.actorName && !r?.ink) return;
    if (alreadyPlaced(a, profile)) return false;
    config.tokenUpdates.actorLink = false;
    if (r.retainSummon) config.tokenUpdates["flags." + mod + ".summonItem"] = a.item.uuid;
    if (r.neutral) config.tokenUpdates.disposition = CONST.TOKEN_DISPOSITIONS.NEUTRAL;
    else if (r.actorName || r.friendly) config.tokenUpdates.disposition = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
    if (prepareSpiritToken(r, a, config) === false) return false;
    if (prepareCompanionTurn(r, a, config) === false) return false;
    if (prepareRaven(r, config, mod, a) === false) return false;
    prepareDismissal(r, config, a);
    prepareSeedMount(r, config);
    if (r.seconds) config.tokenUpdates["flags." + mod + ".summonExpires"] = game.time.worldTime + r.seconds;
    prepareVox(r, config, a);
});

Hooks.on("dnd5e.postSummon", async (activity, profile, tokens) => {
    let r = companionConfig(activity.item);
    if (!r || !tokens.length) return;
    let source = activity.actor?.items.get(activity.item.id);
    if (source && r.retainSummon) {
        if (state(source).placedSummon === tokens[0].uuid || (r.orcStone && state(source).stoneDust)) return;
        let patch = {["flags." + mod + ".placedSummon"]: tokens[0].uuid};
        if (r.multiple) patch["flags." + mod + ".placements"] = (state(source).placements ?? 0) + 1;
        if (r.orcStone) markSpentStone(patch);
        if (r.knight)
            patch["flags." + mod + ".usedProfiles"] = [...(state(source).usedProfiles ?? []), profile.uuid];
        if (r.ink) patch["flags." + mod + ".rechargeAt"] = game.time.worldTime + 259200;
        if (r.spendOnPlacement) patch["system.uses.spent"] = 1;
        await update(source, patch);
    }
    if (tokens.some(token => turnHolder(token))) {
        for (let token of tokens) {
            let owner = game.combat?.combatants.find((c) => c.token?.uuid === turnHolder(token));
            if (owner) await syncCompanionTurn(owner, token);
        }
        return;
    }
    if (!r.dismiss) return;
    let combat = game.combat;
    let owner = combat?.combatants.find((c) => c.actor?.uuid === activity.actor.uuid);
    if (owner?.initiative == null) return;
    let entries = tokens
        .filter((t) => !combat.combatants.some((c) => c.tokenId === t.id && c.sceneId === t.parent.id))
        .map((t) => ({
            tokenId: t.id,
            sceneId: t.parent.id,
            actorId: t.actorId,
            initiative: owner.initiative - (r.serpent ? 0 : 0.01)
        }));
    if (entries.length)
        await chrisPremades.utils.genericUtils.createEmbeddedDocuments(combat, "Combatant", entries);
});

async function syncCompanionTurn(owner, token) {
    let combat = owner.parent;
    let existing = combat.combatants.find((c) => c.token?.uuid === token.uuid);
    if (existing) {
        if (existing.initiative !== owner.initiative) await update(existing, {initiative: owner.initiative});
    } else
        await chrisPremades.utils.genericUtils.createEmbeddedDocuments(combat, "Combatant", [
            {
                tokenId: token.id,
                sceneId: token.parent.id,
                actorId: token.actorId,
                initiative: owner.initiative
            }
        ]);
}
async function syncHolder(owner) {
    if (!companionTokens.size || !primaryGM() || !owner.token || turnHolder(owner.token)) return;
    for (let token of companionTokens) {
        if (token.parent === owner.token.parent && turnHolder(token) === owner.token.uuid)
            await syncCompanionTurn(owner, token);
    }
}

Hooks.on("createCombatant", syncHolder);
Hooks.on("updateCombatant", (owner, changes) => {
    if ("initiative" in changes) return syncHolder(owner);
});

Hooks.once("ready", () => {
    libWrapper.register(
        mod,
        "CONFIG.Combat.documentClass.prototype._sortCombatants",
        function (wrapped, a, b) {
            if (a.initiative !== b.initiative) return wrapped(a, b);
            let holder = (c) =>
                turnHolder(c.token) &&
                c.parent.combatants.find(
                    (other) => other.token?.uuid === turnHolder(c.token) && other.initiative === c.initiative
                );
            let first = holder(a),
                second = holder(b);
            if (first === b) return 1;
            if (second === a) return -1;
            if (first !== second) return wrapped(first || a, second || b);
            return wrapped(a, b);
        },
        "WRAPPER"
    );
});

let ending = new WeakSet();

async function endCompanion(token, destroyed) {
    if (ending.has(token) || !token.parent.tokens.has(token.id)) return;
    ending.add(token);
    try {
        let flags = state(token);
        if (!destroyed) {
            if (flags.woundWonder) return await setWonderPower(token, 0);
            if (flags.clockworkItem && await fromUuid(flags.clockworkItem)) return await unwindSeeker(token);
        } else if (flags.broomHolder || flags.woundWonder) {
            let source = await fromUuid(flags.summonItem);
            let recipe = companionConfig(source);
            if (recipe?.broom || recipe?.windDays) await spendOne(source);
        }
        if (token.parent.tokens.has(token.id)) await remove(token);
    } finally {
        ending.delete(token);
    }
}

Hooks.on("updateActor", (actor, change) => {
    if (change.system?.attributes?.hp?.value !== 0 || !actor.isToken || !primaryGM()) return;
    let token = actor.token;
    let flags = token?.flags?.[mod];
    if (flags && (flags.dismissOnDeath || flags.clockworkItem || turnHolder(token))) return endCompanion(token, true);
});

Hooks.on("updateWorldTime", async time => {
    if (!companionTokens.size || !primaryGM()) return;
    for (let token of companionTokens) {
        let expires = state(token).summonExpires;
        if (expires && expires <= time) await endCompanion(token, false);
    }
});

registerMedkitFamily("companion", (item, changes, state) => {
    let config = companionConfig(changes);
    if (config.retainSummon) keepMedkitFlags(state, changes, ["placedSummon"]);
    if (config.multiple) keepMedkitFlags(state, changes, ["placements"]);
});
