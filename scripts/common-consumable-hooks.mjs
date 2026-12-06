import "./items/common/shared/unbreakable-arrow.mjs";
import {registerFanfare} from "./items/common/shared/fanfare-arrow.mjs";
import {restoreLights} from "./items/shared/token-light.mjs";
import {registerEagleVision} from "./items/common/eagles-vision.mjs";
import {registerLuckyFoot} from "./items/common/lucky-foot.mjs";
import {offerCoating} from "./items/common/dancing-juice.mjs";
import {endFirstAttack} from "./items/common/warrior-honey.mjs";
import {applyMagicWeapon} from "./items/common/wonder-juice.mjs";
import {applyKineticPop} from "./items/common/kinetic-pop.mjs";
import {registerMerrimentAbilityCheck, registerMerrimentSkillRoll} from "./items/common/merriment.mjs";
import {registerBubbleEntry} from "./items/common/tiny-bubbles.mjs";
import {checkStench, registerStinkBrewMovement} from "./items/common/stink-brew.mjs";
import {moveFog} from "./items/common/potion-of-fog.mjs";
import {prepareVox} from "./items/common/vox-seeker.mjs";
import {prepareFlyingWonder} from "./items/common/flying-wonder.mjs";
import {prepareSeedMount} from "./items/common/shared/stallion-seed.mjs";
import {prepareRaven, checkRavenDistance} from "./items/uncommon/feather-token-raven.mjs";
import {
    registerSummonConsumption,
    registerSummonEligibility,
    prepareCompanionTurn,
    prepareDismissal,
    registerSummonPlacement,
    registerSummonCombatantCreation,
    registerSummonCombatantUpdate,
    registerSummonExpiry,
    registerCompanionInitiative
} from "./items/shared/summoned-companions.mjs";
import {registerBirdDamage} from "./items/common/bird-of-a-feather.mjs";
import {registerSpiritArmorItemUpdate} from "./items/common/spirit-armor.mjs";
import {registerAnimatedInksItemUpdate} from "./items/uncommon/animated-inks.mjs";
import {applyLethargy, registerMarilithReaction} from "./items/common/bloody-marilith.mjs";
import {exhaustCharm} from "./items/common/masque-charm.mjs";
import {revertFrog, endFrogAtZero} from "./items/common/lilypad-tonic.mjs";
import {registerHelsCoinDeathSave} from "./items/common/hels-coin.mjs";
import {
    setOriginalRecipient,
    checkOriginalRecipient,
    prepareSpiritToken,
    registerOrcStoneTokenDeletion,
    registerOrcStoneSceneDeletion
} from "./items/uncommon/orc-stone.mjs";
import {registerD20Wrapper, registerPostAttackWrapper} from "./shared-roll-wrappers.mjs";
import {ask, buttons, promptSession} from "./prompts.mjs";

let mod = "motos-meticulous-machinations";
let fired = new WeakSet(),
    damaged = new WeakSet(),
    bursting = new Set();
let offeredFoot = new WeakSet(),
    pendingFoot = new Set();
let flags = (doc) => doc?.flags?.[mod] ?? {};
let marker = (actor, kind) => actor?.effects.find((e) => !e.disabled && flags(e).commonEffect?.kind === kind);
let primaryGM = () => game.user.id === game.users.activeGM?.id;
let pos = (t) => ({x: t.center.x, y: t.center.y});
export function linkedSummons(item) {
    return game.scenes.contents
        .flatMap((scene) => scene.tokens.contents)
        .filter(
            (t) =>
                flags(t).summonItem === item.uuid ||
                flags(t).clockworkItem === item.uuid ||
                t.actor?.flags?.dnd5e?.summon?.origin === item.uuid
        );
}
export async function placeZone(w, parent, kind) {
    let t = w.activity.id === flags(w.item).common?.feedId ? w.targets.first() : w.token;
    let point = w.commonBubblePoint ?? (t && pos(t));
    if (!point || !canvas.scene) return;
    let data = {
        t: kind === "bubbles" ? "rect" : "circle",
        x: point.x,
        y: point.y,
        distance: kind === "bubbles" ? 20 * Math.SQRT2 : 20,
        direction: kind === "bubbles" ? 45 : 0,
        fillColor: kind === "bubbles" ? "#dfa2d3" : "#bfc6ce",
        user: game.user.id,
        flags: {[mod]: {commonZone: parent.uuid}}
    };
    let template = await chrisPremades.utils.genericUtils.createEmbeddedDocuments(
        canvas.scene,
        "MeasuredTemplate",
        [data]
    );
    if (template?.[0])
        await chrisPremades.utils.genericUtils.update(parent, {
            ["flags." + mod + ".commonEffect.template"]: template[0].uuid
        });
}
export function installCommonHooks({
    state,
    mark,
    effect,
    update,
    remove,
    spendOne,
    stinkSave,
    countBag,
    setDomesticPower
}) {
    let turnHolder = (token) => state(token).initiativeHolder ?? state(token).broomHolder;
    Hooks.on("preCreateItem", (item) => {
        let r = state(item).common;
        setOriginalRecipient(item, r, state, mod);
        if (item.actor && r?.stock && !state(item).counted) item.updateSource(countBag(item, r));
    });
    Hooks.on("preUpdateItem", (item, changes) => {
        let r = state(item).common;
        if (checkOriginalRecipient(item, r, changes, state, mod) === false) return false;
        if (r?.retainSummon && changes.system?.uses?.spent === 0 && item.system.uses.spent > 0)
            foundry.utils.setProperty(changes, "flags." + mod + ".-=placedSummon", null);
        if (
            !item.actor ||
            !r?.stock ||
            changes.system?.quantity !== item.system.quantity - 1 ||
            changes.system?.uses?.spent !== 0
        )
            return;
        for (let [key, value] of Object.entries(countBag(item, r))) foundry.utils.setProperty(changes, key, value);
    });
    registerHelsCoinDeathSave(state, spendOne);
    Hooks.on("dnd5e.restCompleted", async (actor, result, config) => {
        if ((config?.type ?? result.type) !== "long" && !result.longRest) return;
        if (state(actor).potatoes || state(actor).marilith)
            await update(actor, {["flags." + mod + ".potatoes"]: 0, ["flags." + mod + ".marilith"]: false});
    });
    Hooks.on("deleteActiveEffect", async (e) => {
        let m = mark(e);
        if (!primaryGM()) return;
        if (m.lights && !e.flags?.["chris-premades"]?.macros?.effect?.includes("mmmEffectEffectEnded") && !e.flags?.["chris-premades"]?.embeddedMacros?.some((m) => m.name === "effectEnded"))
            await restoreLights(m.lights, update);
        if (!m.kind) return;
        if (m.template) {
            let template = await fromUuid(m.template);
            if (template) await remove(template);
        }
        await revertFrog(m, e);
        await exhaustCharm(m, update);
        await applyLethargy(m, effect, e);
    });
    registerAnimatedInksItemUpdate(primaryGM, state, linkedSummons, remove, update, mod);
    registerSpiritArmorItemUpdate(primaryGM, marker, remove);
    Hooks.on("updateActor", async (actor, change) => {
        if (!primaryGM() || change.system?.attributes?.hp?.value !== 0) return;
        await endFrogAtZero(marker, actor, remove);
        let token = actor.isToken && actor.token;
        if (token && turnHolder(token)) {
            let source = await fromUuid(state(token).summonItem);
            if (state(source).common?.broom || state(source).common?.windDays) await spendOne(source);
            if (token.parent.tokens.has(token.id)) await remove(token);
        } else if (token && state(token).dismissOnDeath) await remove(token);
        else if (token && state(token).clockworkItem) {
            let source = await fromUuid(state(token).clockworkItem);
            await remove(token);
            if (source && !state(source).common?.retainSummon) await spendOne(source);
        }
    });
    registerBirdDamage(marker, remove);
    registerSummonConsumption(state, mod);
    function alreadyPlaced(activity, profile) {
        let source = activity.actor?.items.get(activity.item.id);
        let r = state(source).common;
        let recipe = state(activity.item).common;
        if (
            recipe?.orcStone &&
            (!source ||
                state(source).stoneDust ||
                !source.system.attuned ||
                state(source).stoneRecipient !== activity.actor.uuid)
        )
            return true;
        if ((recipe?.broom || recipe?.windDays) && (!r || !source.system.uses.spent)) return true;
        if (r?.ink && (!source.system.attuned || state(source).inkLost || !state(source).boundUncommon))
            return true;
        if (r?.multiple)
            return (
                (state(source).placements ?? 0) >= source.system.uses.spent ||
                (r.knight && profile && state(source).usedProfiles?.includes(profile.uuid))
            );
        return state(source).common?.retainSummon && (state(source).placedSummon || linkedSummons(source).length);
    }
    registerSummonEligibility(alreadyPlaced);
    Hooks.on("dnd5e.preSummonToken", (a, profile, config) => {
        let r = state(a.item).common;
        if (!r?.summon && !r?.actorName) return;
        if (alreadyPlaced(a, profile)) return false;
        config.tokenUpdates.actorLink = false;
        if (r.retainSummon) config.tokenUpdates["flags." + mod + ".summonItem"] = a.item.uuid;
        if (r.actorName || r.friendly) config.tokenUpdates.disposition = CONST.TOKEN_DISPOSITIONS.FRIENDLY;
        if (prepareSpiritToken(r, a, config, mod) === false) return false;
        if (prepareCompanionTurn(r, a, config, mod) === false) return false;
        prepareRaven(r, config, mod, a);
        prepareDismissal(r, config, mod, a);
        prepareSeedMount(r, config);
        if (r.seconds) config.tokenUpdates["flags." + mod + ".summonExpires"] = game.time.worldTime + r.seconds;
        prepareFlyingWonder(r, config, mod, a);
        prepareVox(r, config, mod, a, state);
    });
    registerSummonPlacement(state, mod, update, turnHolder, syncCompanionTurn);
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
        if (!primaryGM() || !owner.token || turnHolder(owner.token)) return;
        for (let t of owner.token.parent.tokens.filter((t) => turnHolder(t) === owner.token.uuid))
            await syncCompanionTurn(owner, t);
    }
    registerSummonCombatantCreation(syncHolder);
    async function clearSpentStone(uuid) {
        let stone = await fromUuid(uuid);
        if (state(stone).stoneDust && !linkedSummons(stone).length) await remove(stone);
    }
    registerOrcStoneTokenDeletion(primaryGM, state, clearSpentStone);
    registerOrcStoneSceneDeletion(primaryGM, state, clearSpentStone);
    registerSummonCombatantUpdate(syncHolder);
    registerSummonExpiry(primaryGM, state, setDomesticPower, update, mod, marker, remove);
    Hooks.on("updateToken", async (doc, changes) => {
        if (!primaryGM() || (changes.x === undefined && changes.y === undefined) || !doc.object) return;
        await checkRavenDistance(doc, flags, remove);
        await moveFog(marker, doc, mark, update, pos);
        await checkStench(marker, doc, stinkSave);
    });
    registerStinkBrewMovement(mark);
    registerBubbleEntry(primaryGM, state, bursting, mark, update, mod, remove);
    registerMerrimentAbilityCheck(marker, mark);
    registerMerrimentSkillRoll(marker, mark);
    registerMarilithReaction(marker);
    Hooks.on("midi-qol.DamageRollComplete", async (w) => {
        if (w.aborted || !w.damageRolls?.length || damaged.has(w)) return;
        damaged.add(w);
        await applyKineticPop(marker, w, mark, remove);
        await applyMagicWeapon(marker, w);
    });
    Hooks.on("midi-qol.RollComplete", async (w) => {
        if (w.aborted || fired.has(w)) return;
        fired.add(w);
        await endFirstAttack(marker, w, remove);
        if (!w.hitTargets?.size) return;
        await offerCoating(marker, w, mark, state, buttons, promptSession);
    });
    Hooks.once("ready", () => {
        registerCompanionInitiative(mod, turnHolder);
        registerLuckyFoot(registerD20Wrapper, state, pendingFoot, offeredFoot, buttons, promptSession, spendOne);
        registerEagleVision(mod, marker);
        registerFanfare(registerPostAttackWrapper);
    });
}

