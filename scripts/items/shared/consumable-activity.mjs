import {registerItemMacros} from "./register-item-macros.mjs";
import {inscribeActivities} from "../common/shared/spell-scroll-and-spellwrought-tattoo.mjs";
import {dyeActivities} from "../common/alluring-dye.mjs";
import {birdActivities} from "../common/bird-of-a-feather.mjs";
import {diskActivities} from "../common/blast-disk.mjs";
import {coffeeActivities} from "../common/bottle-of-boundless-coffee.mjs";
import {coatActivities, stopMovement} from "../common/dancing-juice.mjs";
import {sugarbombActivities} from "../common/everlasting-sugarbomb.mjs";
import {crystalsActivities} from "../common/firecracker-crystals.mjs";
import {glyphActivities} from "../common/glyph-of-wayward-travels.mjs";
import {helActivities} from "../common/hels-coin.mjs";
import {kineticActivities} from "../common/kinetic-pop.mjs";
import {frogActivities} from "../common/lilypad-tonic.mjs";
import {persuasionActivities} from "../common/lustrous-harpy-feather.mjs";
import {socketActivities} from "../common/magik-oil.mjs";
import {masqueActivities} from "../common/masque-charm.mjs";
import {merrimentActivities} from "../common/merriment.mjs";
import {berryActivities} from "../common/merry-berry.mjs";
import {watchActivities} from "../common/potion-of-watchful-rest.mjs";
import {fallActivities} from "../common/slip-bane-bracelet.mjs";
import {smashActivities} from "../common/smash-potatoes.mjs";
import {armorActivities} from "../common/spirit-armor.mjs";
import {armorProfActivities} from "../common/spirit-of-salyri.mjs";
import {bubblesActivities, burstBubbles} from "../common/tiny-bubbles.mjs";
import {weaponProfActivities} from "../common/weapon-masters-elixir.mjs";
import {keyActivities} from "../common/mystery-key.mjs";
import {flowerActivities} from "../common/fortunes-flower.mjs";
import {candyActivities} from "../common/candy-xorn.mjs";
import {daggerActivities} from "../common/coins-edge.mjs";
import {catEyesActivities} from "../common/cats-eye.mjs";
import {childActivities} from "../common/manifested-nostalgia.mjs";
import {temp5Activities} from "../common/iron-belly.mjs";
import {soupActivities} from "../common/grandmas-turnip-soup.mjs";
import {marilithActivities} from "../common/bloody-marilith.mjs";
import {bonfireActivities} from "../common/bonfire-seed.mjs";
import {teaActivities} from "../common/orostead-iced-tea.mjs";
import {warriorActivities} from "../common/warrior-honey.mjs";
import {treatActivities} from "../common/tote-of-tricky-treat-sugarbombs.mjs";
import {coatTarget} from "../common/seeking-smoke.mjs";
import {initialStink, repelTarget, stinkSave} from "../common/stink-brew.mjs";
import {checkInkRecharge, chooseInkCreature} from "../uncommon/animated-inks.mjs";
import {chooseSeedCreatures} from "../uncommon/knightly-seed.mjs";
import {checkOrcRecipient} from "../uncommon/orc-stone.mjs";
import {windSeeker} from "../common/vox-seeker.mjs";
import {setDomesticPower, turnWonderKey, windWonder} from "../uncommon/domestic-wonder.mjs";
import {buttons, promptSession} from "../../prompts.mjs";
import {grantClaws} from "../common/shepherds-bane.mjs";
import {linkedSummons, placeZone} from "../../common-consumable-hooks.mjs";
import {plantShrub} from "../common/pot-of-awakening.mjs";
import {prepareBroom, useBroom} from "../uncommon/baba-yagas-dancing-broom.mjs";
import {prepareMosspot, useMosspot} from "../uncommon/mosspot.mjs";

let rulesByMode;
function commonRule(mode) {
    rulesByMode ??= {
        inscribe: inscribeActivities,
        dye: dyeActivities,
        bird: birdActivities,
        disk: diskActivities,
        coffee: coffeeActivities,
        coat: coatActivities,
        sugarbomb: sugarbombActivities,
        crystals: crystalsActivities,
        glyph: glyphActivities,
        hel: helActivities,
        kinetic: kineticActivities,
        frog: frogActivities,
        persuasion: persuasionActivities,
        socket: socketActivities,
        masque: masqueActivities,
        merriment: merrimentActivities,
        berry: berryActivities,
        watch: watchActivities,
        fall: fallActivities,
        smash: smashActivities,
        armor: armorActivities,
        armorProf: armorProfActivities,
        bubbles: bubblesActivities,
        weaponProf: weaponProfActivities,
        key: keyActivities,
        flower: flowerActivities,
        candy: candyActivities,
        dagger: daggerActivities,
        catEyes: catEyesActivities,
        child: childActivities,
        temp5: temp5Activities,
        soup: soupActivities,
        marilith: marilithActivities,
        bonfire: bonfireActivities,
        tea: teaActivities,
        warrior: warriorActivities,
        treat: treatActivities
    };
    return rulesByMode[mode];
}

let mod = "motos-meticulous-machinations";

let cpr = "chris-premades";

let utils = () => chrisPremades.utils;

let plans = new WeakMap();

let complete = new WeakSet();

let state = (doc) => doc?.flags?.[mod] ?? {};

let change = (key, value, mode = 5) => ({key, value: String(value), mode, priority: 20});

let owned = (w) => w.actor.items.get(w.item.id);

let warn = (s) => {
    ui.notifications.warn(s);
    return true;
};

let recipient = (w, r) =>
    w.activity.id === r.feedId ? (w.targets.size === 1 ? w.targets.first()?.actor : null) : w.actor;

let chat = (w, text) =>
    ChatMessage.create({
        speaker: ChatMessage.getSpeaker({actor: w.actor}),
        content: foundry.utils.escapeHTML(w.item.name + " · " + text)
    });

async function dice(w, formula, label) {
    let roll = await new Roll(formula, w.actor.getRollData()).evaluate();
    await roll.toMessage({
        speaker: ChatMessage.getSpeaker({actor: w.actor}),
        flavor: foundry.utils.escapeHTML(label ?? w.item.name)
    });
    return roll.total;
}

function pick(w, text, choices) {
    return buttons(
        promptSession(w.actor, () => !w.aborted),
        w.item.name,
        text,
        choices
    );
}

let labels = (obj) => Object.entries(obj).map(([id, v]) => [game.i18n.localize(v.label ?? v), id]);

let previousPotionMedkits = new Set([
    "bruteBrew", "cinderskin", "potionOfComprehension", "detectivesTonic", "displacementField",
    "duckFoot", "flipAndSkip", "irresistibleCharm", "rabbitsSpeed", "rubberskin", "sensoriusMaximus", "wispySourCommon"
]);

let effect = (actor, item, name, seconds, changes = [], flags = {}, expires = []) =>
    utils().effectUtils.createEffect(
        actor,
        {
            name,
            img: item.img,
            origin: item.uuid,
            transfer: false,
            duration: seconds ? {seconds} : {},
            changes,
            flags: {
                [mod]: {commonEffect: flags},
                dae: {stackable: previousPotionMedkits.has(item.flags?.[cpr]?.info?.identifier) ? "noneNameOnly" : "noneName", specialDuration: expires}
            }
        },
        {animate: false}
    );

let macro = (method, pass) => ({
    type: "midi-item",
    name: method,
    pass,
    priority: 50,
    macro: 'return await game.modules.get("' + mod + '").api.common.' + method + "(workflow);"
});

let mark = (e) => state(e).commonEffect ?? {};

let remove = (e) => utils().genericUtils.remove(e);

let update = (doc, data) => utils().genericUtils.update(doc, data);

let turnKey = () =>
    game.combat?.started ? [game.combat.id, game.combat.round, game.combat.turn].join(".") : null;

function bagRoll(formula) {
    let [, n, d, add] = /^(\d+)d(\d+)\+(\d+)$/.exec(formula);
    return (
        Number(add) +
        Array.from({length: Number(n)}, () => 1 + Math.floor(CONFIG.Dice.randomUniform() * Number(d))).reduce(
            (a, b) => a + b,
            0
        )
    );
}

function bagContents(r, count) {
    return r.special === "crystals"
        ? Array.from({length: count}, () => 1 + Math.floor(CONFIG.Dice.randomUniform() * 8))
        : undefined;
}

function countBag(item, r) {
    let count = bagRoll(r.stock),
        contents = bagContents(r, count);
    let patch = {"system.uses.max": String(count), ["flags." + mod + ".counted"]: true};
    if (contents) patch["flags." + mod + ".crystals"] = contents;
    return patch;
}

async function bindActor(w, item, r) {
    let match = (a) => a.type === "npc" && a.name.trim().toLowerCase() === r.actorName.toLowerCase();
    let options = game.actors.filter(match).map((a) => [a.name + " · World", a.uuid]);
    for (let pack of game.packs.filter((p) => p.visible && p.documentName === "Actor")) {
        for (let a of (await pack.getIndex()).filter(match)) options.push([a.name + " · " + pack.title, a.uuid]);
    }
    if (!options.length)
        return warn("Import or enable the " + r.actorName + " actor, then use this binding again.");
    let uuid = options.length === 1 ? options[0][1] : await pick(w, "Choose the summon source.", options);
    if (!uuid || !match((await fromUuid(uuid)) ?? {})) return true;
    let a = {
        _id: "DeployBoundActor",
        type: "summon",
        name: "Release " + r.actorName,
        activation: {type: r.actorName === "Vox Seeker" ? "special" : "action", value: 1, override: true},
        target: {affects: {type: "space"}, override: true},
        range: {value: r.range ?? 5, units: "ft", override: true},
        profiles: [{_id: "CommonActorEntry", name: r.actorName, count: "1", uuid}],
        summon: {mode: "", prompt: true},
        match: {disposition: false},
        consumption: {spellSlot: false, targets: r.reusable ? [] : [{type: "itemUses", target: "", value: "1"}]}
    };
    await item.update({
        ["system.activities.-=" + w.activity.id]: null,
        ["system.activities." + a._id]: a,
        ["flags." + mod + ".boundActor"]: uuid
    });
    return true;
}

async function bindUncommonSummon(w, item, r) {
    if (state(item).inkLost) return warn("The tattoo disappeared when its attunement ended.");
    if (state(item).boundUncommon) return warn("This item already has a bound summon.");

    let profiles = r.ink ? await chooseInkCreature(w, item) : await chooseSeedCreatures(w);
    if (!Array.isArray(profiles)) return true;
    let activity = item.system.activities.find((a) => a.type === "summon");
    await update(item, {
        ["system.activities." + activity.id + ".profiles"]: profiles,
        ["flags." + mod + ".boundUncommon"]: true,
        "system.uses.max": String(profiles.length)
    });
    return true;
}

function withinReach(w, token) {
    if (!w.token || !token?.object || token.parent !== w.token.document.parent) return false;
    let distance = utils().tokenUtils.getDistance(w.token, token.object);
    let units = String(token.parent.grid?.units ?? "ft")
        .toLowerCase()
        .replace(/\.$/, "");
    units = {feet: "ft", foot: "ft", meters: "m", metres: "m"}[units] ?? units;
    return (
        distance >= 0 &&
        (units === "ft"
            ? distance <= 5
            : CONFIG.DND5E.movementUnits[units] && dnd5e.utils.convertLength(distance, units, "ft") <= 5)
    );
}

async function prepare(w) {
    if (state(w.item).commonGrant) return prepareGrant(w);
    let r = state(w.item).common;
    if (!r || w.aborted) return;
    let item = owned(w),
        actor = recipient(w, r);
    if (!actor || (w.activity.id === r.feedId && actor.uuid === w.actor.uuid))
        return warn("Choose exactly one other creature within reach.");
    let p = {
        actor,
        r,
        changes: [...(r.changes ?? [])],
        seconds: r.seconds,
        label: r.label,
        grants: [...(r.granted ?? [])],
        flags: {kind: r.special},
        expires: r.expires ?? []
    };
    if (r.special === "mosspot") {
        let token = w.activity.id === r.feedId ? w.targets.first() : w.token;
        p.mosspot = await prepareMosspot(token?.document, actor, r.form);
        if (!p.mosspot) return true;
    }
    if (r.broom && ["Revert Broom", "Command Broom"].includes(w.activity.name)) {
        return prepareBroom(w, p, item);
    }
    if (["Bind Tattoo", "Crack Seed and Roll"].includes(w.activity.name) && (r.ink || r.knight))
        return bindUncommonSummon(w, item, r);
    if (r.retainSummon && w.activity.name === "Open Summon") {
        let tokens = linkedSummons(item).filter((t) => t.actor?.testUserPermission(game.user, "LIMITED"));
        if (!tokens.length) return warn("There is no accessible summoned creature linked to this item.");
        let token = tokens[0];
        if (tokens.length > 1) {
            let uuid = await pick(
                w,
                "Choose your summoned creature.",
                tokens.map((t) => [t.name + " · " + t.parent.name, t.uuid])
            );
            token = tokens.find((t) => t.uuid === uuid);
        }
        if (token?.actor) await token.actor.sheet.render(true);
        return true;
    }
    if (r.dismiss && w.activity.name === "Dismiss Summon") {
        let tokens = linkedSummons(item);
        if (tokens.length > 1) {
            let uuid = await pick(
                w,
                "Choose the creature to dismiss.",
                tokens.map((t) => [t.name + " · " + t.parent.name, t.uuid])
            );
            tokens = tokens.filter((t) => t.uuid === uuid);
        }
        for (let t of tokens) await remove(t);
        return true;
    }
    if (r.retainSummon && w.activity.type === "summon") {
        if (r.orcStone) {
            if (await checkOrcRecipient(w, item)) return true;
        }
        if ((r.ink || r.knight) && !state(item).boundUncommon)
            return warn("Bind the tattoo or roll the seed result first.");
        if (r.ink) {
            if (await checkInkRecharge(item)) return true;
        }
        if (
            item.system.uses.spent >= Number(item.system.uses.max) ||
            (!r.multiple && (state(item).placedSummon || linkedSummons(item).length))
        )
            return warn("This item's summon has already been deployed.");
    }
    if (w.activity.name === "Count Contents") {
        if (!item) return true;
        if (!state(item).counted) await item.update(countBag(item, r));
        await chat(w, "Remaining uses: " + (Number(item.system.uses.max) - item.system.uses.spent));
        return true;
    }
    if (r.stock && !state(item).counted) return warn("Use Count Contents once before using this container.");
    if (r.special === "plantShrub") {
        if (await plantShrub(w, item)) return true;
    }
    if (r.summon && !w.activity.canSummon) return warn("Use this summon with a user who can create its token.");
    if (r.actorName) {
        let clockwork = r.windDays || r.actorName === "Flying Wonder" || r.actorName === "Vox Seeker";
        let deployed = clockwork && linkedSummons(item)[0];
        if (w.activity.name === "Wind for One Minute") {
            return await windSeeker(w, r, item, deployed);
        }
        if (
            w.activity.name === "Deactivate with Key" ||
            (w.activity.name === "Wind with Key" && (deployed || r.retainSummon))
        ) {
            return await turnWonderKey(w, r, p, deployed);
        }
        if (w.activity.type !== "summon" && r.special === "bindActor") return bindActor(w, item, r);
        if (r.windDays && !w.activity.getUsageToken())
            return warn("Place the key holder's token before deploying the wonder.");
        if (!w.activity.canSummon) return warn("Use the summon with a user who can create tokens.");
        if (r.actorName === "Vox Seeker" && !(state(item).woundUntil > game.time.worldTime))
            return warn("Wind the device first.");
        if (r.actorName === "Vox Seeker" && deployed) return warn("The device is already deployed.");
    }
    if (await commonRule(r.special)?.preItemRoll?.(w, p)) return true;
    plans.set(w, p);
}

async function grant(actor, item, parent, list) {
    if (!list.length) return;
    if (mark(parent).kind === "shepherdClaws") {
        return grantClaws(actor, item, parent, list);
    }
    let macros = [macro("prepare", "preItemRoll"), macro("resolve", "rollFinished")];
    if (list.some((g) => g.rule.radius && !g.rule.includeSelf))
        macros.push(macro("excludeSource", "preambleComplete"));
    await utils().itemUtils.createItems(
        actor,
        [
            {
                name: item.name + " · Actions",
                img: item.img,
                type: "feat",
                system: {activities: Object.fromEntries(list.map((g) => [g.activity._id, g.activity]))},
                flags: {
                    [mod]: {
                        commonGrant: {
                            parent: parent.uuid,
                            actions: Object.fromEntries(list.map((g) => [g.activity._id, g.rule]))
                        }
                    },
                    [cpr]: item.flags?.[cpr]?.macros ? {macros: {midi: {item: macros.length > 2
                        ? ["mmmConsumableActions", "mmmExcludeActionSource"] : ["mmmConsumableActions"]}}} : {embeddedMacros: macros}
                }
            }
        ],
        {parentEntity: parent}
    );
}

function excludeSource(w) {
    let rule = state(w.item).commonGrant?.actions[w.activity.id];
    if (rule?.radius && !rule.includeSelf)
        for (let t of w.targets) if (t.actor?.uuid === w.actor.uuid) w.targets.delete(t);
}

async function resolve(w) {
    if (state(w.item).commonGrant) return resolveGrant(w);
    let p = plans.get(w);
    if (!p || complete.has(w) || w.aborted || recipient(w, p.r)?.uuid !== p.actor.uuid) return;
    complete.add(w);
    let {actor, r} = p,
        item = w.item,
        source = owned(w);
    if (p.mosspot) {
        let token = w.activity.id === r.feedId ? w.targets.first() : w.token;
        if (token?.document.uuid === p.mosspot.tokenUuid) await useMosspot(p.mosspot, actor, item);
        return;
    }
    if (p.keyTarget) {
        return windWonder(w, p, r, source);
    }
    if (r.broom && ["Revert Broom", "Command Broom"].includes(w.activity.name)) {
        return useBroom(w, p, actor, source);
    }
    if (r.selfDamage) {
        let target = w.activity.id === r.feedId ? w.targets.first() : w.token;
        if (target) await utils().workflowUtils.applyDamage([target], await dice(w, "2d4"), r.selfDamage);
        else await actor.applyDamage([{type: r.selfDamage, value: await dice(w, "2d4")}]);
    }
    if (r.nativeBenefit) return;
    if (r.strikeType) p.flags.strikeType = r.strikeType;
    if (r.roll) await dice(w, r.roll);
    if (r.message) await chat(w, r.message);
    if (r.table) await chat(w, r.table[(await dice(w, "1d" + r.table.length)) - 1]);
    if (r.durationRoll) p.seconds = (await dice(w, r.durationRoll)) * r.unit;
    if (await commonRule(r.special)?.rollFinished?.(w, p)) return;
    if (r.summon || r.actorName) return;
    if (r.primary?.status) await applyStatus(w, r.primary.status, p);
    if (!p.seconds && r.seconds !== null && !p.grants.length) return;
    let name = p.label ? item.name + " · " + p.label : item.name;
    let lights = p.changes.filter((c) => c.key.startsWith("ATL.light."));
    if (lights.length && !game.modules.get("ATL")?.active) {
        p.changes = p.changes.filter((c) => !lights.includes(c));
        p.flags.lights = actor.getActiveTokens().map((token) => {
            let doc = token.document;
            return {
                uuid: doc.uuid,
                fields: lights.map((c) => {
                    let key = c.key.slice(10),
                        before = doc.light[key],
                        after = key === "angle" ? Number(c.value) : Math.max(before ?? 0, Number(c.value));
                    return {key, before, after};
                })
            };
        });
    }
    let parent = await effect(actor, item, name, p.seconds, p.changes, p.flags, p.expires);
    if (!parent) return;
    for (let light of p.flags.lights ?? []) {
        let token = await fromUuid(light.uuid);
        if (token) await update(token, Object.fromEntries(light.fields.map((f) => ["light." + f.key, f.after])));
    }
    if (r.special === "bird")
        await actor
            .beginConcentrating(w.activity, {duration: {seconds: 60}})
            .then((c) => c?.addDependent?.(parent));
    if (["bubbles", "fog"].includes(r.special)) await placeZone(w, parent, r.special);
    if (r.special === "stink") await initialStink(w, parent, p);
    await grant(actor, item, parent, p.grants);
}

function utility(id, name) {
    return {
        _id: id,
        name,
        type: "utility",
        activation: {type: "special", override: true},
        target: {affects: {type: "self"}, override: true},
        consumption: {targets: [], spellSlot: false}
    };
}

async function spendOne(item) {
    let q = item.system.quantity ?? 1;
    if (q > 1) await update(item, {"system.quantity": q - 1});
    else await remove(item);
}

async function grantState(w) {
    let data = state(w.item).commonGrant;
    let parent = data && (await fromUuid(data.parent));
    return parent && !parent.disabled && parent.parent.uuid === w.actor.uuid
        ? {parent, g: data.actions[w.activity.id]}
        : {};
}

async function prepareGrant(w) {
    let {parent, g} = await grantState(w);
    if (!parent || !g) return warn("This benefit has expired.");
    if (g.onceTurn && game.combat?.started && game.combat.combatant?.actor?.uuid !== w.actor.uuid)
        return warn("This rider is available only on your own turn.");
    if (g.endOnFail && mark(parent).weapon && !w.actor.items.has(mark(parent).weapon))
        return warn("The coated weapon is no longer present.");
    if (g.onceTurn && turnKey() && mark(parent).lastTurn === turnKey()) return warn("Already used this turn.");
    let result;
    if (g.skill) {
        result = await conditionalRoll(w, g);
        if (!result) return true;
    }
    plans.set(w, {parent, g});
}

async function conditionalRoll(w, g) {
    let actor = w.actor,
        kind = g.skill,
        ability,
        rollSkill = true;
    if (["choose", "mental", "saving", "cha", "take10"].includes(kind)) {
        let choices =
            kind === "saving"
                ? labels(CONFIG.DND5E.abilities)
                : [
                      ...labels(CONFIG.DND5E.abilities).filter(([, k]) =>
                          kind === "mental"
                              ? ["int", "wis"].includes(k)
                              : ["cha", "take10"].includes(kind)
                                ? k === "cha"
                                : true
                      ),
                      ...labels(CONFIG.DND5E.skills).filter(([, k]) =>
                          kind === "mental"
                              ? ["int", "wis"].includes(CONFIG.DND5E.skills[k].ability)
                              : ["cha", "take10"].includes(kind)
                                ? CONFIG.DND5E.skills[k].ability === "cha"
                                : true
                      )
                  ];
        let select = await pick(w, "Choose the check or save.", choices);
        if (!select) return;
        if (kind === "take10") {
            let config = {rolls: [{options: {minimum: 10, maximum: 10}}]};
            let rolls = CONFIG.DND5E.abilities[select]
                ? await actor.rollAbilityCheck({...config, ability: select})
                : await actor.rollSkill({...config, skill: select});
            return Boolean(rolls?.length);
        }
        if (CONFIG.DND5E.abilities[select]) {
            ability = select;
            rollSkill = false;
        } else kind = select;
    }
    let extra = g.extra;
    if (g.singing)
        extra = String(
            Math.max(
                0,
                (actor.system.skills.prf.value >= 1 ? 2 : 1) * actor.system.attributes.prof -
                    (actor.system.skills.prf.prof?.flat ?? 0)
            )
        );
    let config = {
        rolls: [
            {
                parts: extra ? [String(extra)] : [],
                options: g.disadvantage ? {disadvantage: true} : !g.normal && !extra ? {advantage: true} : {}
            }
        ]
    };
    let rolls;
    if (g.skill === "cook") rolls = await actor.rollToolCheck({...config, tool: "cook"});
    else if (g.skill === "saving") rolls = await actor.rollSavingThrow({...config, ability});
    else if (!rollSkill) rolls = await actor.rollAbilityCheck({...config, ability});
    else rolls = await actor.rollSkill({...config, skill: kind});
    return Boolean(rolls?.length);
}

async function applyStatus(w, status, p) {
    if (
        !w.saveResults?.length &&
        !w.saves?.size &&
        !w.saveDisplayData?.some((d) => d.rollDetail || d.rollTotal != null)
    )
        return false;
    let targets = [...w.failedSaves].filter(
        (t) =>
            t.actor &&
            w.saveDisplayData?.some(
                (d) => d.target?.id === t.id && Number.isFinite(Number.parseFloat(d.rollTotal))
            )
    );
    for (let t of targets) {
        if (status === "stop") {
            await stopMovement(w, t);
        }
        if (status === "smoke") {
            await coatTarget(w, t);
        }
        if (status === "repelled") {
            await repelTarget(w, t, p);
        }
    }
    return Boolean(targets.length);
}

async function resolveGrant(w) {
    let p = plans.get(w);
    if (!p || complete.has(w) || w.aborted) return;
    complete.add(w);
    let {parent, g} = await grantState(w);
    if (!parent || !g) return;
    if (mark(parent).kind === "marilith") await MidiQOL.removeReactionUsed(w.actor, true);
    if (mark(parent).kind === "uncommonReaction") await MidiQOL.removeReactionUsed(w.actor, true);
    let failed = g.status && (await applyStatus(w, g.status, {parent}));
    if (g.status === "burst" && failed) {
        return await burstBubbles(w, parent);
    }
    if (g.special === "expel") await update(parent, {["flags." + mod + ".commonEffect.stationary"]: true});
    if (g.onceTurn && turnKey()) await update(parent, {["flags." + mod + ".commonEffect.lastTurn"]: turnKey()});
    if (g.end || (g.endOnFail && failed)) await remove(parent);
    else if (g.endFeature) await remove(w.item);
}

export {
    change,
    chat,
    dice,
    effect,
    labels,
    mark,
    mod,
    owned,
    pick,
    plans,
    remove,
    spendOne,
    state,
    update,
    utility,
    utils,
    warn,
    withinReach
};

export {grant, prepare, resolve, excludeSource, stinkSave, countBag, setDomesticPower};

registerItemMacros({
    identifier: "mmmConsumableActions",
    name: "Consumable actions",
    midi: {
        item: [
            {pass: "preItemRoll", priority: 50, macro: ({workflow}) => prepare(workflow)},
            {pass: "rollFinished", priority: 50, macro: ({workflow}) => resolve(workflow)}
        ]
    }
});

registerItemMacros({
    identifier: "mmmExcludeActionSource",
    name: "Exclude the source",
    midi: {
        item: [
            {pass: "preambleComplete", priority: 50, macro: ({workflow}) => excludeSource(workflow)}
        ]
    }
});

export function prepareConsumableTrigger({workflow}) {
    return prepare(workflow);
}

export function resolveConsumableTrigger({workflow}) {
    return resolve(workflow);
}
