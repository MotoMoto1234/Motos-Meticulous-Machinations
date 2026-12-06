import {registerItemMacros} from "./items/shared/register-item-macros.mjs";
import {blissActivities, endBliss} from "./items/uncommon/bliss.mjs";
import {oozeActivities} from "./items/uncommon/frefils-jolly-oozebean-sugarbombs.mjs";
import {ankhActivities} from "./items/uncommon/life-tether-ankh.mjs";
import {endStoneTempHP, signetActivities} from "./items/uncommon/medusan-signet.mjs";
import {dragonBreathActivities} from "./items/uncommon/potion-of-dragons-breath.mjs";
import {propellerActivities} from "./items/uncommon/propeller-helm.mjs";
import {readyGunkActivities} from "./items/uncommon/ready-gunk.mjs";
import {beastChowActivities} from "./items/uncommon/satchel-of-beast-chow.mjs";
import {spellPower, spellPowerActivities} from "./items/uncommon/scroll-of-spell-power.mjs";
import {sledActivities} from "./items/uncommon/soarsled.mjs";
import {fanActivities} from "./items/uncommon/wind-fan.mjs";
import {wingwearActivities} from "./items/uncommon/wingwear.mjs";
import {sugarActivities} from "./items/uncommon/shared/frefils-tiny-tasty-tongue-twisty-sugarbombs.mjs";
import {keyActivities} from "./items/uncommon/gnashing-key.mjs";
import {friendshipActivities, useFlightGrant} from "./items/uncommon/grand-friendship.mjs";
import {lifeStealActivities} from "./items/uncommon/life-steal.mjs";
import {slotActivities} from "./items/uncommon/liquid-arcana.mjs";
import {sensoryActivities} from "./items/uncommon/sensory-stone.mjs";
import {sunriseActivities} from "./items/uncommon/celestial-sunrise.mjs";
import {demonActivities, demonHit, demonskinTriggers} from "./items/uncommon/demonskin.mjs";
import {awakenDreamer, dreamsActivities, useDreamReactionGrant} from "./items/uncommon/dreams-leaves.mjs";
import {moonActivities} from "./items/uncommon/full-moon-extract.mjs";
import {mutagenActivities} from "./items/uncommon/ichthyosis-mutagen.mjs";
import {cannonActivities} from "./items/uncommon/portable-cannonballs.mjs";
import {pumpkinActivities, resolvePumpkin} from "./items/uncommon/pumpkin-patch-guard.mjs";
import {useWithdrawGrant, withdrawActivities} from "./items/uncommon/rapid-withdrawal.mjs";
import {applyFlare, glowskinActivities, useGlowskinGrant} from "./items/uncommon/ratatams-glowskin-elixir.mjs";
import {shifterActivities, useShifterGrant} from "./items/uncommon/shifters-shine.mjs";
import {applyInk, silenceActivities} from "./items/uncommon/silence-of-the-drowned.mjs";
import {stormActivities, stormDamage, stormRoll} from "./items/uncommon/storm-boomerang.mjs";
import {focusActivities} from "./items/uncommon/uncanny-focus.mjs";
import {candleActivities} from "./items/uncommon/baffled-candle.mjs";
import {applied, fireAmount, fireDamageRow, fireShieldActivities, fireShieldTriggers} from "./items/uncommon/fire-shield.mjs";
import {applyLethargy, invulnerableActivities} from "./items/uncommon/invulnerability.mjs";
import {jinxActivities} from "./items/uncommon/jinxed-rum.mjs";
import {dispelActivities} from "./items/uncommon/shared/liquid-dispel.mjs";
import {mindActivities} from "./items/uncommon/mind-over-might.mjs";
import {joyActivities} from "./items/uncommon/philter-of-boundless-joy.mjs";
import {loveActivities, useLoveGrant} from "./items/uncommon/philter-of-love.mjs";
import {polychromyActivities, useCamouflageGrant} from "./items/uncommon/potion-of-polychromy.mjs";
import {recordSpellDamage, wrathActivities, wrathDamage, wrathTriggers} from "./items/uncommon/wrathful-spirit.mjs";
import {escapeBind, grantEscape} from "./items/uncommon/bottled-bind.mjs";
import {checkSight, resolveEyes} from "./items/uncommon/eyedrops-of-clarity.mjs";
import {recordKernelSleep, wakeAfterDamage} from "./items/uncommon/tossable-kernels.mjs";
import {removePoisonParents} from "./items/uncommon/keoghtoms-ointment.mjs";
import {endBreathing} from "./items/uncommon/respiratory-distress.mjs";
import {applyCrunchedDamage, pepperminceTriggers, useCrunchGrant} from "./items/uncommon/peppermince-sugarbomb.mjs";
import {leech, leechApplications, useDetachGrant} from "./items/uncommon/shared/dried-leech-arrows.mjs";
import {useAnchorGrant} from "./items/uncommon/arrow-of-anchoring.mjs";
import {useTreantGrant} from "./items/uncommon/treant-arrow.mjs";
import {cloudDeleted, cloudExposure, placeCloud, removeCloudTemplate} from "./items/uncommon/shared/vilesmog-bomb.mjs";
import {removeSunlight, resolveSunlight} from "./items/uncommon/bag-of-sundrops.mjs";
import {returnBanishedToken} from "./items/uncommon/shared/prismatic-arrows.mjs";
import {applyPugilism} from "./items/uncommon/potion-of-pugilism.mjs";
import {changeStrikeType} from "./items/uncommon/shared/salamander-sauce.mjs";
import {applyTunnelVision} from "./items/uncommon/tunnel-vision.mjs";
import {absorbWithWard, spendWard, wardOn, wardPoints} from "./items/uncommon/painted-juniper-stone.mjs";
import {buttons, promptSession} from "./prompts.mjs";
import {createPaintedStones} from "./items/uncommon/shared/painted-stone.mjs";
import "./items/uncommon/punch-card.mjs";
import {prepareBreakfast, resolveBreakfast} from "./items/uncommon/breakfast-in-a-bottle.mjs";
import {prepareGear, resolveGear} from "./items/uncommon/shared/arcane-solvent.mjs";
import {preparePool} from "./items/uncommon/essence-of-the-river-spirit.mjs";
import {prepareSuppress, resolveSuppress} from "./items/uncommon/potion-of-reprieve.mjs";
import {resolveDust} from "./items/uncommon/dust-of-disappearance.mjs";
import {resolveGem} from "./items/uncommon/gem-of-brightness.mjs";
import {resolveTea} from "./items/uncommon/canister-of-vreyvals-soothing-tea.mjs";
import {restoreBreathing} from "./items/uncommon/dust-of-sneezing-and-choking.mjs";
import {restoreLights} from "./items/shared/token-light.mjs";

let rulesByMode;
function uncommonRule(mode) {
    rulesByMode ??= {
        bliss: blissActivities,
        ooze: oozeActivities,
        ankh: ankhActivities,
        signet: signetActivities,
        dragonBreath: dragonBreathActivities,
        propeller: propellerActivities,
        readyGunk: readyGunkActivities,
        beastChow: beastChowActivities,
        spellPower: spellPowerActivities,
        sled: sledActivities,
        fan: fanActivities,
        wingwear: wingwearActivities,
        sugar: sugarActivities,
        key: keyActivities,
        friendship: friendshipActivities,
        lifeSteal: lifeStealActivities,
        slot: slotActivities,
        sensory: sensoryActivities,
        sunrise: sunriseActivities,
        demon: demonActivities,
        dreams: dreamsActivities,
        moon: moonActivities,
        mutagen: mutagenActivities,
        cannon: cannonActivities,
        pumpkin: pumpkinActivities,
        withdraw: withdrawActivities,
        glowskin: glowskinActivities,
        shifter: shifterActivities,
        silence: silenceActivities,
        storm: stormActivities,
        focus: focusActivities,
        candle: candleActivities,
        fireShield: fireShieldActivities,
        invulnerable: invulnerableActivities,
        jinx: jinxActivities,
        dispel: dispelActivities,
        mind: mindActivities,
        joy: joyActivities,
        love: loveActivities,
        polychromy: polychromyActivities,
        wrath: wrathActivities
    };
    return rulesByMode[mode];
}

async function planExtended(w, p) {
    let {target} = p;
    if (!target && w.activity.target.affects?.count === "1" && w.activity.target.affects.type === "creature")
        return warn("Target one creature before using this item.");
    return uncommonRule(p.r.special)?.preItemRoll?.(w, p);
}



async function planSpecial(w, p) {
    if (await uncommonRule(p.r.special)?.beforeTargetCheck?.(w, p)) return true;
    return planExtended(w, p);
}





async function specialUse(w, p) {
    let apply = uncommonRule(p.r.special)?.rollFinished;
    return apply?.(w, p);
}

let mod = "motos-meticulous-machinations";

Hooks.once("init", () => {
    let fields = CONFIG.Item.compendiumIndexFields;
    if (!fields.includes("flags.chris-premades.info.aliases")) fields.push("flags.chris-premades.info.aliases");
});

let state = (d) => d?.flags?.[mod] ?? {};

let utils = () => chrisPremades.utils;

let change = (key, value, mode = 5) => ({key, value: String(value), mode, priority: 20});

let update = (entity, data) => utils().genericUtils.update(entity, data);

let remove = (entity) => utils().genericUtils.remove(entity);

let plans = new WeakMap(),
    counting = new Set();

let claims = new WeakMap();

function claim(workflow, key) {
    let used = claims.get(workflow);
    if (!used) {
        used = new Set();
        claims.set(workflow, used);
    }
    if (used.has(key)) return false;
    used.add(key);
    return true;
}

let warn = (text) => {
    ui.notifications.warn(text);
    return true;
};

let choose = (actor, title, question, list) => buttons(promptSession(actor), title, question, list);

let kind = (actor, id) =>
    actor?.effects.find(
        (e) =>
            !e.disabled && !e.isSuppressed && (state(e).commonEffect?.kind === id || state(e).uncommonKind === id)
    );

let isGM = () => game.users.activeGM?.id === game.user.id;

let failed = (w) =>
    [...(w.failedSaves ?? [])].filter((t) =>
        w.saveDisplayData?.some((d) => d.target?.id === t.id && Number.isFinite(Number.parseFloat(d.rollTotal)))
    );

async function roll(formula, label, actor) {
    let value = await new Roll(formula, actor?.getRollData() ?? {}).evaluate();
    await value.toMessage({speaker: ChatMessage.getSpeaker({actor}), flavor: foundry.utils.escapeHTML(label)});
    return value.total;
}

function embedded(type, pass, method, args) {
    return {
        type,
        pass,
        name: method,
        priority: 50,
        macro: 'return await game.modules.get("' + mod + '").api.uncommon.' + method + "(" + args + ");"
    };
}

function effectMacros(flags, select = embedded) {
    let macros = [];
    if (flags.addictionSuppression || ["moonAddiction", "dreamAddiction"].includes(flags.uncommonKind))
        macros.push(
            select(
                "midi-actor",
                "targetRollFinished",
                "restoreAddiction",
                "workflow, trigger.entity, trigger.token"
            )
        );
    if (
        flags.cloudTemplate ||
        flags.sunlight ||
        flags.suppressed ||
        flags.banishedToken ||
        flags.commonEffect?.lights ||
        ["dreamTrance", "bliss", "stoneTemp", "invulnerable"].includes(flags.uncommonKind)
    )
        macros.push(select("effect", "deleted", "effectEnded", "trigger.entity"));
    if (["lethargy", "violentUrges"].includes(flags.uncommonKind))
        macros.push(select("midi-actor", "preItemRoll", "blockAction", "workflow, trigger.entity"));
    if (flags.uncommonKind === "wrath") {
        wrathTriggers(macros, select);
    }
    if (flags.uncommonKind === "demon") {
        demonskinTriggers(macros, select);
    }
    if (flags.uncommonKind === "fireShield") {
        fireShieldTriggers(macros, select);
    }
    if (flags.peppermince) {
        pepperminceTriggers(macros, select);
    }
    return macros;
}

function effectTriggerFlags(item, flags) {
    if (!item?.flags?.["chris-premades"]?.macros) return {embeddedMacros: effectMacros(flags)};
    let macros = {};
    for (let {type, id} of effectMacros(flags, (type, pass, method) => ({type, id: "mmmEffect" + method[0].toUpperCase() + method.slice(1)}))) {
        let [family, side] = type.split("-");
        let group = side ? (macros[family] ??= {}) : macros;
        (group[side ?? family] ??= []).push(id);
    }
    return {macros};
}

function effect(actor, item, name, seconds, opts = {}) {
    let {flags = {}, expires = [], ...attributes} = opts;
    return utils().effectUtils.createEffect(
        actor,
        {
            name,
            img: item.img,
            origin: item.uuid,
            transfer: false,
            duration: seconds ? {seconds} : {},
            ...attributes,
            flags: {
                dae: {stackable: "noneName", specialDuration: expires},
                [mod]: flags,
                "chris-premades": effectTriggerFlags(item, flags)
            }
        },
        {animate: false}
    );
}

async function selectDocument(actor, item, title, docs) {
    if (!docs.length) return;
    let id = await choose(
        actor,
        item.name,
        title,
        docs.map((d) => [d.name, d.id])
    );
    return docs.find((d) => d.id === id);
}

async function prepare(w) {
    let item = w.actor.items.get(w.item.id),
        r = state(w.item).uncommon;
    if (!r || !item || w.aborted) return true;
    let name = w.activity.name;
    if (name === "Count Contents") {
        if (!state(item).counted && !counting.has(item.uuid)) {
            counting.add(item.uuid);
            try {
                let count = await roll(r.stock, item.name, w.actor);
                await update(item, {
                    "system.uses.max": String(count),
                    ["flags." + mod + ".counted"]: true,
                    ["flags." + mod + ".opened"]: game.time.worldTime
                });
            } finally {
                counting.delete(item.uuid);
            }
        }
        return true;
    }
    if (r.stock && !state(item).counted) return warn("Use Count Contents before spending the first serving.");
    let target =
        w.activity.target.affects?.type === "self"
            ? w.actor
            : w.targets.size === 1
              ? w.targets.first()?.actor
              : null;
    let p = {item, r, name, target};
    if (
        (r.cure || r.tea || r.eyes || r.breakfast || r.gear || (r.pool && name !== "Open Healing Pool")) &&
        !target
    )
        return warn("Choose one recipient.");
    if (r.pool) {
        if (await preparePool(name, item)) return true;
    }
    if (r.breakfast && (game.time.worldTime - state(item).opened >= 86400 || kind(target, "breakfast"))) {
        if (await prepareBreakfast()) return true;
    }
    if (r.gear) {
        if (await prepareGear(r, p, w, item, target)) return true;
    }
    if (r.suppress) {
        if (await prepareSuppress(p, w, item)) return true;
    }
    if (r.prompt) {
        let answer = await choose(
            w.actor,
            item.name,
            r.prompt.question,
            r.prompt.choices.map((x) => [x, x])
        );
        if (!answer) return true;
        p.choice = answer;
    }
    if (r.special && (await planSpecial(w, p))) return true;
    plans.set(w, p);
}

async function cure(actor, statuses) {
    for (let status of statuses) {
        for (let e of actor.effects.filter((e) => !e.disabled && e.statuses.has(status))) {
            if (e.statuses.size === 1 && !e.transfer && !e.changes?.length) await remove(e);
            else await update(e, {statuses: [...e.statuses].filter((s) => s !== status)});
        }
    }
}

async function resolve(w) {
    let p = plans.get(w);
    plans.delete(w);
    if (!p || w.aborted) return;
    let {r, name, item, target} = p;
    if (target && target !== w.actor && ![...w.targets].some((t) => t.actor?.uuid === target.uuid)) return;
    if (
        r.gear &&
        target.items.has(p.gear.id) &&
        (r.gear === "attune" || name.includes("Unattended") || failed(w).some((t) => t.actor === target))
    ) {
        await resolveGear(p, r);
    }
    if (r.stock && r.cure?.includes("poisoned")) {
        await removePoisonParents(target);
    } else if (r.cure) await cure(target, r.cure);
    if (r.breakfast) {
        await resolveBreakfast(target, item);
    }
    if (r.tea) {
        await resolveTea(name, item, target);
    }
    if (r.sunlight) {
        await resolveSunlight(w, item);
    }
    if (r.eyes) {
        await resolveEyes(target, item);
    }
    if (r.suppress && w.actor.effects.has(p.suppressed.id) && !p.suppressed.disabled) {
        await resolveSuppress(w, item, p);
    }
    if (r.gem && name === "Toggle Light") {
        await resolveGem(w, item);
    }
    if (r.dust) {
        await resolveDust(item, w);
    }
    for (let t of failed(w)) {
        if (r.respiratory) {
            await endBreathing(t);
        }
        if (r.escape) {
            await grantEscape(t, item);
        }
    }
    if (r.special) await specialUse(w, p);
}

async function granted(actor, item, parent, name, mode) {
    let id = foundry.utils.randomID();
    let macro = {
        name,
        type: "midi-item",
        pass: "preItemRoll",
        priority: 50,
        macro: 'return await game.modules.get("' + mod + '").api.uncommon.grantedUse(workflow);'
    };
    await utils().itemUtils.createItems(
        actor,
        [
            {
                type: "feat",
                name,
                img: item.img,
                system: {
                    activities: {
                        [id]: {
                            _id: id,
                            type: "utility",
                            name,
                            activation: {type: mode === "sight" ? "special" : "action", value: 1, override: true},
                            consumption: {targets: [], spellSlot: false},
                            target: {affects: {type: "self"}, override: true}
                        }
                    }
                },
                flags: {[mod]: {parent: parent.uuid, mode}, ["chris-premades"]: item.flags?.["chris-premades"]?.macros ? {macros: {midi: {item: ["mmmGrantedUse"]}}} : {embeddedMacros: [macro]}}
            }
        ],
        {parentEntity: parent}
    );
}

async function grantedUse(w) {
    let s = state(w.item),
        parent = await fromUuid(s.parent);
    if (!parent || parent.disabled || parent.parent.uuid !== w.actor.uuid) return true;
    await grantedBenefits[s.mode]?.(w, parent);
    return true;
}

let ended = new WeakSet();

async function effectEnded(e) {
    if (ended.has(e)) return;
    ended.add(e);
    let flags = state(e);
    if (flags.cloudTemplate) {
        await removeCloudTemplate(e, flags);
    }
    if (flags.commonEffect?.lights) await restoreLights(flags.commonEffect.lights, update);
    if (flags.sunlight) {
        await removeSunlight(flags);
    }
    if (flags.suppressed) {
        let source = await fromUuid(flags.suppressed);
        if (source && state(source).suspension === e.uuid)
            await update(source, {disabled: false, ["flags." + mod + ".-=suspension"]: null});
    }
    if (flags.banishedToken && !flags.wasHidden) {
        await returnBanishedToken(e, flags);
    }
    if (flags.uncommonKind === "invulnerable") {
        await applyLethargy(e);
    }
    await finishCondition(e);
}

Hooks.on("deleteActiveEffect", (e) => {
    if (
        !isGM() || e.flags?.["chris-premades"]?.macros?.effect?.includes("mmmEffectEffectEnded") ||
        e.flags?.["chris-premades"]?.embeddedMacros?.some(
            (m) => m.type === "effect" && m.pass === "deleted" && m.name === "effectEnded"
        )
    )
        return;
    let f = state(e);
    if (
        f.suppressed ||
        f.sunlight ||
        f.banishedToken ||
        ["invulnerable", "dreamTrance", "bliss", "stoneTemp"].includes(f.uncommonKind)
    )
        return effectEnded(e);
});

Hooks.on("deleteMeasuredTemplate", async (template) => {
    if (isGM() && state(template).sunlightParent) {
        let parent = await fromUuid(state(template).sunlightParent);
        if (parent) await remove(parent);
    }
});

function excludeImmune(w) {
    let exempt = state(w.item).uncommon?.immune;
    if (exempt)
        for (let t of w.targets) if (exempt.includes(utils().actorUtils.typeOrRace(t.actor))) w.targets.delete(t);
}

function unarmed(w) {
    return (
        w.activity?.attack?.type?.classification === "unarmed" ||
        w.item.system.type?.baseItem === "unarmedstrike" ||
        ["unarmed-strike", "unarmedStrike", "monkUnarmedStrike", "pugilistUnarmedStrike"].includes(
            w.item.flags?.["chris-premades"]?.info?.identifier ?? w.item.system.identifier
        )
    );
}

function active(e, actor) {
    return e?.parent === actor && actor.effects.has(e.id) && !e.disabled && !e.isSuppressed;
}

function confirmed(w) {
    return new Set([...(w.hitTargets ?? []), ...(w.hitTargetsEC ?? [])]);
}

let strikeRules = {
    sugar: applyCrunchedDamage,
    uncommonPugilism: applyPugilism,
    uncommonStrikeType: changeStrikeType,
    uncommonTunnel: applyTunnelVision
};

async function strikeDamage(w, e) {
    if (
        !active(e, w.actor) ||
        w.aborted ||
        !w.activity?.hasAttack ||
        !confirmed(w).size ||
        !w.damageRolls?.length ||
        !claim(w, e.uuid)
    )
        return;
    let base = w.damageRolls[0],
        f = state(e),
        mode = f.commonEffect?.kind ?? f.uncommonKind;
    await strikeRules[mode]?.(w, e, base, f);
}

async function grantAction(actor, item, parent, name, activity, mode, native) {
    let id = foundry.utils.randomID();
    let a = {
        _id: id,
        name,
        type: "utility",
        activation: {type: "action", value: 1, override: true},
        target: {affects: {type: "self"}, override: true},
        consumption: {targets: [], spellSlot: false},
        ...activity
    };
    let f = {[mod]: {parent: parent.uuid, mode}};
    if (mode)
        f["chris-premades"] = {
            embeddedMacros: [
                {
                    name,
                    type: "midi-item",
                    pass: "preItemRoll",
                    priority: 50,
                    macro: 'return await game.modules.get("' + mod + '").api.uncommon.grantedUse(workflow);'
                }
            ]
        };
    if (native) {
        f[mod].native = native;
        f["chris-premades"] = {
            embeddedMacros: [
                ["preItemRoll", "beforeFeature"],
                ["rollFinished", "afterFeature"]
            ].map(([pass, method]) => ({
                name: method,
                type: "midi-item",
                pass,
                priority: 50,
                macro: 'return await game.modules.get("' + mod + '").api.uncommon.' + method + "(workflow);"
            }))
        };
    }
    if (item.flags?.["chris-premades"]?.macros && (native || mode))
        f["chris-premades"] = {macros: {midi: {item: [native ? "mmmNativeConsumableFeature" : "mmmGrantedUse"]}}};
    await utils().itemUtils.createItems(
        actor,
        [{name, img: item.img, type: "feat", system: {activities: {[id]: a}}, flags: f}],
        {parentEntity: parent}
    );
}

let grantedBenefits = {
    escape: escapeBind,
    sight: checkSight,
    glowskin: useGlowskinGrant,
    withdraw: useWithdrawGrant,
    shifter: useShifterGrant,
    dreamReaction: useDreamReactionGrant,
    camouflage: useCamouflageGrant,
    flight: useFlightGrant,
    love: useLoveGrant,
    crunch: useCrunchGrant,
    detach: useDetachGrant,
    anchor: useAnchorGrant,
    treant: useTreantGrant
};

let recipientActions = {
    friendship: ["Link or Unlink Hands", "flight"],
    polychromy: ["Change or Match Colors", "camouflage"],
    love: ["First Creature Seen", "love"]
};

let damagePart = (formula, type) => ({custom: {enabled: true, formula}, types: [type]});

let useRange = (feet) => ({
    range: {value: feet, units: "ft", override: true},
    target: {affects: {type: "creature", count: "1"}, prompt: true, override: true}
});

let speedKeys = ["walk", "fly", "climb", "swim", "burrow"];

let resist = (t) => change("system.traits.dr.value", t, 2);

let targetType = (a) => utils().actorUtils.typeOrRace(a);

async function tempHP(actor, value) {
    if (value > actor.system.attributes.hp.temp) await update(actor, {"system.attributes.hp.temp": value});
}

async function lightEffect(actor, item, name, seconds, bright, dim, angle = 360) {
    let fields = {bright, dim, angle},
        lights = [];
    for (let token of actor.getActiveTokens()) {
        let d = token.document;
        lights.push({
            uuid: d.uuid,
            fields: Object.entries(fields).map(([key, value]) => ({
                key,
                before: d.light[key],
                after: key === "angle" ? value : Math.max(value, d.light[key] ?? 0)
            }))
        });
    }
    let parent = await effect(actor, item, name, seconds, {
        flags: {commonEffect: {lights}, uncommonKind: "itemLight"}
    });
    if (parent)
        for (let light of lights) {
            let t = await fromUuid(light.uuid);
            if (t) await update(t, Object.fromEntries(light.fields.map((f) => ["light." + f.key, f.after])));
        }
    return parent;
}

let saveData = (ability, dc) => ({ability: [ability], dc: {calculation: "", formula: String(dc)}});

let area = (shape, size) => ({
    target: {
        override: true,
        prompt: true,
        affects: {type: "creature"},
        template: {
            type: shape,
            size: String(size),
            count: "1",
            units: "ft",
            ...(shape === "line" ? {width: "5"} : {})
        }
    }
});

let actionType = (type) => ({activation: {type, value: 1, override: true}});

async function makeFeature(actor, item, seconds, feature, mode, opts = {}) {
    let parent = await effect(actor, item, item.name, seconds, {
        flags: {uncommonKind: mode, ...opts.flags},
        changes: opts.changes ?? []
    });
    if (parent) await grantAction(actor, item, parent, feature, opts.activity ?? {}, mode);
    return parent;
}

async function suppressUntilRest(actor, item, source) {
    let owner = await effect(actor, item, source.name + " Suppressed", null, {
        flags: {suppressed: source.uuid, addictionSuppression: true},
        expires: ["longRest"]
    });
    if (owner) await update(source, {disabled: true, ["flags." + mod + ".suspension"]: owner.uuid});
}

async function beforeFeature(w) {
    let data = state(w.item),
        parent = await fromUuid(data.parent);
    if (!parent || parent.disabled || parent.parent.uuid !== w.actor.uuid) return true;
    if (
        data.native === "silence" &&
        (w.targets.size !== 1 ||
            w.targets.first().actor.effects.some((e) => !e.disabled && state(e).inkSource === w.actor.uuid))
    )
        return warn("Choose one creature without immunity to this ink.");
}

async function afterFeature(w) {
    if (w.aborted) return;
    let s = state(w.item),
        parent = await fromUuid(s.parent);
    if (!parent || parent.parent.uuid !== w.actor.uuid) return;
    if (s.native === "silence") {
        await applyInk(w);
    }
    if (s.native === "flare") {
        await applyFlare(w);
    }
    if (s.native === "pumpkin") {
        await resolvePumpkin(w, parent);
    }
    if (["flare", "dragonBreath"].includes(s.native)) await remove(parent);
}

async function finishCondition(e) {
    if (!e.parent?.system?.attributes) return;
    let actor = e.parent,
        flags = state(e);
    if (flags.uncommonKind === "dreamTrance" && game.time.worldTime >= flags.finish) {
        await awakenDreamer(e, actor);
    }
    if (flags.uncommonKind === "bliss") {
        await endBliss(actor);
    }
    if (flags.uncommonKind === "stoneTemp" && actor.system.attributes.hp.temp <= flags.value) {
        await endStoneTempHP(actor);
    }
}

function blockAction(w, e) {
    if (!active(e, w.actor)) return;
    let types = state(e).uncommonKind === "violentUrges" ? ["bonus", "reaction"] : ["action"];
    return types.includes(w.activity.activation.type);
}

let protectionAtHit = new WeakMap();

function recordProtection(row, target) {
    if (!row || !target || protectionAtHit.has(row)) return;
    let ward = wardPoints(wardOn(target));
    let shield = kind(target, "fireShield");
    if (ward || shield) protectionAtHit.set(row, {ward: ward ?? 0, shield: !!shield});
}

function remainingDamage(row) {
    if (!(row?.totalDamage > 0) || !(row.healingAdjustedTotalDamage > 0)) return 0;
    let protection = protectionAtHit.get(row);
    let fire = protection?.shield ? fireAmount(row.damageDetail ?? []) : 0;
    return Math.max(0, row.healingAdjustedTotalDamage - fire - Math.floor(fire / 2) - (protection?.ward ?? 0));
}

function realDamage(row, type) {
    if (!row?.wasHit || !remainingDamage(row)) return false;
    let protection = protectionAtHit.get(row);
    return [...(row.damageDetails?.defaultDamage ?? []), ...(row.damageDetails?.bonusDamage ?? [])].some(
        (p) =>
            (!type || p.type === type) &&
            p.value > 0 &&
            CONFIG.DND5E.damageTypes[p.type] &&
            !(protection?.shield && p.type === "fire") &&
            !["healing", "temphp", "vitality", "maximum", "midi-none"].includes(p.type) &&
            !p.active?.absorption &&
            !p.active?.type?.absorption
    );
}

let paintedStones = createPaintedStones({choose, grantAction, active, confirmed, recordProtection, realDamage});

export function applyRiderTemplate(actor, ammo, activity) {
    let template = activity.applicableEffects[0];
    if (!template) return;
    let data = template.toObject();
    delete data._id;
    data.origin = ammo.uuid;
    return chrisPremades.utils.effectUtils.createEffect(actor, data, {animate: false});
}

async function riderSave(w, item, actor, abilityOrActivity, dc) {
    let activity = typeof abilityOrActivity === "string" ? undefined : abilityOrActivity;
    let abilities = activity ? [...activity.save.ability] : [abilityOrActivity];
    dc ??= activity.save.dc.value;
    let owner = utils().socketUtils.firstOwner(actor);
    if (!owner?.active) return;
    let settings = MidiQOL.configSettings(),
        blind = settings.rollSavesBlind?.some((key) => key === "all" || abilities.includes(key));
    let [test] =
        (await MidiQOL.socket().executeAsUser("rollAbility", owner.id, {
            saveDetails: {
                actorUuid: actor.uuid,
                rollType: "save",
                rollAbilities: abilities,
                rollDC: dc,
                isMagicSave: true,
                saveItemUuid: item.uuid,
                saveActivityUuid: activity?.uuid,
                itemCardUuid: w.itemCardUuid
            },
            displayOptions: {
                chatMessage: true,
                fastForward: owner.isGM,
                rollMode: blind ? "blindroll" : settings.autoCheckSaves === "allShow" ? "publicroll" : "gmroll"
            }
        })) ?? [];
    return test?.total;
}

function restoration(w, e, token, identifier) {
    return (
        token?.actor &&
        active(e, token.actor) &&
        !w.aborted &&
        w.targets.has(token) &&
        w.item.type === "spell" &&
        w.item.system.identifier === identifier &&
        claim(w, e.uuid)
    );
}

async function restoreAddiction(w, e, token) {
    if (!restoration(w, e, token, "greater-restoration")) return;
    if (state(e).addictionSuppression) {
        let source = await fromUuid(state(e).suppressed);
        if (source?.parent === token.actor && state(source).suspension === e.uuid) await remove(source);
    }
    await remove(e);
}

Hooks.on("preUpdateItem", (item, changes, options) => {
    let current = item.flags?.["chris-premades"]?.info,
        next = changes.flags?.["chris-premades"]?.info;
    let data = changes.flags?.[mod];
    if (item.actor && data && options?.diff === false && options.recursive === false) {
        if (changes.name === item.name && next?.aliases?.includes(item.name))
            changes.name = item.name.replace(/\s+\(Legacy\)$/i, "");
        if (
            current?.identifier === "paperBirdLegacy" &&
            next?.identifier === current.identifier &&
            data.common?.stock &&
            changes.system?.uses
        ) {
            changes.system.quantity = item.system.quantity;
            changes.system.uses.spent = item.system.uses.spent;
            if (state(item).counted) {
                data.counted = true;
                changes.system.uses.max = item.system.uses.max;
            }
            return;
        }
    }
    if (
        !item.actor ||
        !["1.0", "1.1"].includes(current?.version) ||
        !["1.1", "1.2"].includes(next?.version) ||
        current.version >= next.version ||
        next.identifier !== current.identifier ||
        !changes.system?.uses ||
        !(
            data?.paintedStone ||
            data?.cloud ||
            data?.uncommon ||
            data?.uncommonAmmo ||
            data?.uncommonMeal ||
            data?.meditativeTrance ||
            data?.common?.nativeBenefit ||
            data?.common?.special === "mosspot"
        )
    )
        return;
    let old = state(item);
    if (item.system.quantity != null) changes.system.quantity = item.system.quantity;
    changes.system.uses.spent = item.system.uses.spent;
    if (old.counted) changes.system.uses.max = item.system.uses.max;
    for (let key of ["punches", "counted", "opened", "stormSpent"])
        if (Object.hasOwn(old, key)) data[key] = old[key];
});

Hooks.on("dnd5e.preApplyDamage", (actor, amount, updates, options) => {
    let hp = actor.system.attributes.hp,
        absorption = options?.mmmFireAbsorption;
    recordKernelSleep(actor, hp, options, active);
    let shield = absorption && actor.effects.get(absorption.id);
    let stone = wardOn(actor);
    let left = amount;
    if (shield && !applied.has(shield)) left -= absorption.amount + Math.floor(absorption.amount / 2);
    let blocked = absorbWithWard(stone, left);
    if (!blocked && left === amount) return;
    left -= blocked;
    let tempLost = Math.max(0, Math.min(hp.temp, left));
    updates["system.attributes.hp.temp"] = Math.max(
        (hp.temp ?? 0) - tempLost,
        updates["system.attributes.hp.temp"] ?? 0
    );
    updates["system.attributes.hp.value"] = Math.min(
        hp.value + hp.damage,
        Math.max(0, hp.value - left + tempLost)
    );
    options.mmmUncommonApplied = {shield: shield?.id, ward: blocked ? stone.id : null, blocked};
});

Hooks.on("dnd5e.applyDamage", async (actor, amount, options) => {
    let waking = wakeAfterDamage(actor, options, active, remove);
    if (waking) await waking;
    let p = options?.mmmUncommonApplied;
    if (leechApplications.has(options))
        leechApplications.set(options, Math.max(0, amount - (p?.blocked ?? 0) - (options.mmmBangleAbsorbed ?? 0)));
    if (!p) return;
    delete options.mmmUncommonApplied;
    let shield = actor.effects.get(p.shield),
        ward = actor.effects.get(p.ward);
    if (shield && !applied.has(shield)) {
        applied.add(shield);
        await remove(shield);
    }
    if (ward) await spendWard(ward, p.blocked);
});

Hooks.once("ready", () => {
    let m = game.modules.get(mod);
    m.api = {
        ...m.api,
        uncommon: {
            prepare,
            resolve,
            stormRoll,
            stormDamage,
            restoreBreathing,
            restoreAddiction,
            placeCloud,
            cloudExposure,
            cloudDeleted,
            grantedUse,
            beforeFeature,
            afterFeature,
            leech,
            spellPower,
            excludeImmune,
            effectEnded,
            strikeDamage,
            recordSpellDamage,
            wrathDamage,
            demonHit,
            fireDamageRow,
            blockAction
        }
    };
});

export {
    prepare,
    resolve,
    paintedStones,
    unarmed,
    actionType,
    active,
    area,
    change,
    choose,
    claim,
    confirmed,
    cure,
    damagePart,
    effect,
    embedded,
    failed,
    grantAction,
    granted,
    kind,
    lightEffect,
    makeFeature,
    mod,
    plans,
    realDamage,
    recipientActions,
    recordProtection,
    remainingDamage,
    remove,
    resist,
    restoration,
    riderSave,
    roll,
    saveData,
    selectDocument,
    speedKeys,
    state,
    suppressUntilRest,
    targetType,
    tempHP,
    update,
    useRange,
    utils,
    warn
};

registerItemMacros({
    identifier: "mmmGrantedUse",
    name: "Granted consumable action",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: ({workflow}) => grantedUse(workflow)}
        ]
    }
});

registerItemMacros({
    identifier: "mmmNativeConsumableFeature",
    name: "Granted consumable feature",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: ({workflow}) => beforeFeature(workflow)},
            {pass: "rollFinished", priority: 50, macro: ({workflow}) => afterFeature(workflow)}
        ]
    }
});

registerItemMacros({
    identifier: "mmmEffectRestoreAddiction",
    name: "Consumable effect",
    midi: {
        actor: [
            {pass: "targetRollFinished", priority: 50, macro: ({workflow, trigger}) => restoreAddiction(workflow, trigger.entity, trigger.token)}
        ]
    }
});

registerItemMacros({
    identifier: "mmmEffectEffectEnded",
    name: "Consumable effect",
    effect: [
        {pass: "deleted", priority: 50, macro: ({trigger}) => effectEnded(trigger.entity)}
    ]
});

registerItemMacros({
    identifier: "mmmEffectBlockAction",
    name: "Consumable effect",
    midi: {
        actor: [
            {pass: "preItemRoll", priority: 50, macro: ({workflow, trigger}) => blockAction(workflow, trigger.entity)}
        ]
    }
});

export function prepareUncommonTrigger({workflow}) {
    return prepare(workflow);
}

export function resolveUncommonTrigger({workflow}) {
    return resolve(workflow);
}

export function prepareStoneTrigger({workflow}) {
    return paintedStones.prepare(workflow);
}

export function resolveStoneTrigger({workflow}) {
    return paintedStones.resolve(workflow);
}
