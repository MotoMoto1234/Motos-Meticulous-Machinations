import {registerMedkitRule} from "../lib/utilities/medkit.mjs?mmm=4f20b322f76d35425579";
import {moduleId, identifier} from "../lib/utilities/item.mjs?mmm=4f20b322f76d35425579";
import {buttons} from "../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";
import {animationSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";
import {registerRequest, requestUser} from "../lib/utilities/user-requests.mjs?mmm=4f20b322f76d35425579";
import {canSpend} from "../lib/utilities/spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {registerLegendaryResolve, knownDC} from "../game-mechanics/save-reactions.mjs?mmm=4f20b322f76d35425579";

let feature = "fourBellsOfTheLeviathan";
let cpr = "chris-premades";
let defaults = [20, 15, 10, 5];
let title = "Legendary Resolve";
let oldTitle = "Four Bells of the Leviathan";
let icon = "icons/commodities/treasure/crown-blue-gold.webp";
let resolveItem = actor => actor?.items?.find(item => identifier(item) === feature);
let mark = entry => entry.flags[moduleId]?.bell;
let activeGM = () => game.user.id === game.users.activeGM?.id;
let remaining = item => item?.system.uses.value ?? 0;
let escape = value => foundry.utils.escapeHTML(String(value));
let queues = new Map();
let reviewed = new WeakSet();
let offered = new WeakMap();

function parseCounts(value) {
    let parts = String(value).split(",").map(part => part.trim());
    if (!parts.every(part => /^-?\d+$/.test(part) && Number.isSafeInteger(Number(part)))) return;
    let counts = parts.map(Number);
    if (new Set(counts).size !== counts.length) return;
    return counts.sort((a, b) => b - a);
}

let amounts = {healing: 50, resistanceGain: 1, startingResistances: 0, lairStartingResistances: 2, maximumResistances: 0};
function rules(config = {}, state) {
    let inLair = state ? state.inLair === true : config.inLair === true;
    let counts = parseCounts(config.initiativeCounts) ?? defaults;
    let initiative = Number(config.lairInitiative);
    if (!Number.isSafeInteger(initiative)) initiative = 25;
    if (inLair && !counts.includes(initiative)) counts = [...counts, initiative].sort((a, b) => b - a);
    let result = {counts, inLair, checks: config.abilityChecks !== false};
    for (let [key, fallback] of Object.entries(amounts)) {
        let value = Number(config[key]);
        result[key] = Number.isSafeInteger(value) && value >= 0 ? value : fallback;
    }
    if (inLair) {
        result.startingResistances = state ? state.startingResistances ?? amounts.lairStartingResistances : result.lairStartingResistances;
        if (result.maximumResistances) result.maximumResistances = Math.max(result.maximumResistances, result.startingResistances);
    } else if (result.maximumResistances) result.startingResistances = Math.min(result.startingResistances, result.maximumResistances);
    return result;
}

function schedule(item, combat) {
    let state = item.flags[moduleId]?.bellTurns;
    if (combat?.started && state?.combat === combat.id && state.counts?.length) return state.counts;
    return rules(item.flags[cpr].config).counts;
}

let count = entry => mark(entry)?.count ?? schedule(resolveItem(entry.actor), entry.parent)[0];

function pool(value, maximum) {
    let total = maximum || value;
    return {"system.uses.max": String(total), "system.uses.spent": Math.max(0, total - value)};
}

function usesText(value) {
    return value + (value === 1 ? " use" : " uses") + " of Legendary Resistance";
}

function benefits(healing, gain) {
    let parts = [];
    if (healing) parts.push("regain [[/heal " + healing + "]]");
    if (gain) parts.push("gain " + usesText(gain));
    return parts.join(" and ");
}

function description(config) {
    let {counts, inLair, checks, healing, resistanceGain, startingResistances, maximumResistances} = rules(config);
    let turns = counts.length === 1 ? "one turn on initiative count " : counts.length + " turns on initiative counts ";
    let list = new Intl.ListFormat("en").format(counts.map(String));
    let text = "<p><strong><em>Legendary Resolve.</em></strong> " + (inLair ? "In its lair, [[lookup @name]] takes " : "Each round, [[lookup @name]] takes ") +
        turns + list + (inLair ? " each round" : "") + " in place of its normal initiative turn.</p>";
    text += "<p>At the start of combat, [[lookup @name]] has " + usesText(startingResistances || "no") + ".";
    if (healing || resistanceGain) text += " At the start of any of its turns, it can forgo that entire turn to " +
        benefits(healing, resistanceGain) + ".";
    if (maximumResistances) text += " It can hold up to " + usesText(maximumResistances) + " at a time.";
    return text + "</p><p>When [[lookup @name]] fails a saving throw" + (checks ? " or an ability check" : "") +
        ", it can expend one use of Legendary Resistance to succeed instead.</p>";
}

function banner(item, stage) {
    let theme = item.flags[cpr].config?.dialogTheme;
    if (theme === "standard") return;
    return {feature: theme === "nautical" ? "nauticalResolve" : "legendaryResolve", stage, img: item.img};
}

let originalDescription = "<p><strong><em>Four Bells of the Leviathan.</em></strong> [[lookup @name]] takes four turns each round, " +
    "one on each of initiative counts 20, 15, 10, and 5. These turns replace its normal initiative turn.</p>" +
    "<p>At the start of combat, [[lookup @name]] has no uses of Legendary Resistance. When one of its four turns begins, " +
    "it can forgo that entire turn to regain [[/heal 50]] and gain one use of Legendary Resistance. It can accumulate multiple uses this way.</p>" +
    "<p>When [[lookup @name]] fails a saving throw or an ability check, it can expend one use of Legendary Resistance to succeed instead.</p>";

registerMedkitRule(feature, ["bellTurns"], (item, changes) => {
    let old = item.flags[cpr].config ?? {};
    let next = changes.flags[cpr];
    next.config ??= {};
    for (let field of next.customConfig) next.config[field.value] = old[field.value] ?? next.config[field.value] ?? field.default;
    changes.system.uses.max = String(item.system.uses.max || 0);
    if (item.name === oldTitle) {
        changes.name = title;
        if (item.img === "icons/tools/instruments/bell-brass.webp") {
            changes.img = icon;
            for (let effect of changes.effects ?? []) if (effect.img === item.img) effect.img = icon;
        }
    }
    let previous = item.system.description.value;
    changes.system.description.value = previous === originalDescription || previous === description(old) ? description(next.config) : previous;
});

function configChange(changes) {
    return changes.flags?.["==chris-premades"]?.config ?? changes.flags?.[cpr]?.config;
}

Hooks.on("preUpdateItem", (item, changes, options) => {
    if (identifier(item) !== feature || options?.recursive === false) return;
    let patch = configChange(changes);
    if (!patch) return;
    let old = item.flags[cpr].config ?? {};
    let config = {...old, ...patch};
    if ("initiativeCounts" in patch && !parseCounts(config.initiativeCounts)) {
        ui.notifications.warn("Legendary Resolve needs distinct initiative counts separated by commas, such as 20, 15, 10, 5.");
        return false;
    }
    if ("lairInitiative" in patch && !Number.isSafeInteger(Number(patch.lairInitiative))) {
        ui.notifications.warn("Legendary Resolve needs a whole number for the extra lair initiative count.");
        return false;
    }
    if (Object.keys(amounts).some(key => key in patch && (!Number.isSafeInteger(Number(patch[key])) || Number(patch[key]) < 0))) {
        ui.notifications.warn("Legendary Resolve needs whole numbers of zero or more for healing and resistances.");
        return false;
    }
    let state = item.flags[moduleId]?.bellTurns;
    if (state && !game.combats.get(state.combat)?.started) state = undefined;
    let next = rules(config, state);
    if (item.system.description.value === description(old) && !changes.system?.description) {
        (changes.system ??= {}).description = {value: description(config)};
    }
    if (next.maximumResistances !== rules(old, state).maximumResistances) {
        let max = next.maximumResistances || remaining(item);
        (changes.system ??= {}).uses = {max: String(max), spent: Math.max(0, max - remaining(item))};
    }
});

async function queue(document, fn) {
    let key = document.uuid;
    let task = (queues.get(key) ?? Promise.resolve()).catch(() => {}).then(fn);
    queues.set(key, task);
    try {
        return await task;
    } finally {
        if (queues.get(key) === task) queues.delete(key);
    }
}

function report(error) {
    console.error(title, error);
    ui.notifications.warn("Legendary Resolve could not finish. Check the tracker and remaining uses.");
}

async function ring(item, token) {
    if (!globalThis.Sequence || item.flags.autoanimations?.isEnabled || !token || token.document.hidden) return;
    try {
        let setting = key => chrisPremades.utils.itemUtils.getConfig(item, key);
        let opacity = Math.clamp(Number(setting("opacity")) / 100, 0, 1);
        if (!setting("playAnimation") || !opacity) return;
        let size = Math.max(token.w, token.h) * Math.clamp(Number(setting("size")) || 130, 50, 300) / 100;
        let file = animationSource(setting("bellFile"));
        let sequence = new Sequence({softFail: true});
        let center = {x: token.center.x, y: token.center.y};
        if (file) sequence.effect().file(file).atLocation(center).size(size).opacity(opacity);
        else {
            let nautical = item.flags[cpr].config?.dialogTheme === "nautical";
            for (let i = 0; i < 4; i++) {
                sequence.effect().atLocation(center).delay(i * 190).duration(920).opacity(opacity).fadeOut(600)
                    .shape("circle", {radius: size / 2, fillAlpha: 0, lineColor: i % 2 ? 0xffda87 : nautical ? 0x72efdd : 0xc299ff, lineSize: size * 0.014})
                    .scaleIn(0.18, 880, {ease: "easeOutQuad"});
            }
            let emblem = nautical ? "icons/tools/instruments/bell-brass.webp" : item.img;
            sequence.effect().file(emblem).atLocation(center).size(size * 0.32).opacity(opacity)
                .duration(1430).fadeIn(120).fadeOut(320)
                .loopProperty("sprite", "rotation", {values: [-18, 18], duration: 200, pingPong: true});
        }
        await sequence.play();
    } catch (error) {
        console.warn("Legendary Resolve animation unavailable", error);
    }
}

function sync(combat, start = false) {
    return queue(combat, async () => {
        if (!game.combats.has(combat.id)) return;
        let add = [], update = [], items = new Set();
        let roots = combat.combatants.filter(entry => !mark(entry) && resolveItem(entry.actor));
        let extras = combat.combatants.filter(entry => mark(entry));
        for (let root of roots) {
            let item = resolveItem(root.actor);
            items.add(item);
            let counts = start ? rules(item.flags[cpr].config).counts : schedule(item, combat);
            for (let initiative of counts) {
                let index = extras.findIndex(entry => mark(entry).root === root.id && count(entry) === initiative &&
                    entry.tokenId === root.tokenId && entry.sceneId === root.sceneId && entry.actorId === root.actorId);
                let entry = initiative === counts[0] ? root : index < 0 ? null : extras.splice(index, 1)[0];
                let data = {initiative, hidden: root.hidden, defeated: root.defeated, group: null};
                if (!entry) {
                    add.push({...data, actorId: root.actorId, tokenId: root.tokenId, sceneId: root.sceneId,
                        flags: {[moduleId]: {bell: {root: root.id, count: initiative}}}});
                } else if (entry.initiative !== initiative || entry.group || entry.hidden !== root.hidden || entry.defeated !== root.defeated) {
                    update.push({_id: entry.id, ...data});
                }
            }
        }
        let remove = extras.map(entry => entry.id);
        if (start) for (let entry of combat.combatants) offered.delete(entry);
        for (let item of items) {
            if (!start && (!combat.started || item.flags[moduleId]?.bellTurns?.combat === combat.id)) continue;
            let {counts, inLair, startingResistances, maximumResistances} = rules(item.flags[cpr].config);
            await queue(item, () => item.update({...pool(startingResistances, maximumResistances),
                ["flags." + moduleId + ".bellTurns"]: {combat: combat.id, counts, inLair, startingResistances, rounds: counts.map(() => 0)}}));
        }
        let options = {mmmFourBells: true};
        if (remove.length) await combat.deleteEmbeddedDocuments("Combatant", remove, {...options});
        if (update.length) await combat.updateEmbeddedDocuments("Combatant", update, {...options});
        if (add.length) await combat.createEmbeddedDocuments("Combatant", add, {...options});
    });
}

Hooks.on("preCreateCombatant", entry => {
    if (resolveItem(entry.actor)) entry.updateSource({initiative: count(entry), group: null});
});

Hooks.on("preUpdateCombatant", (entry, changes, options) => {
    if (options?.mmmFourBells || !resolveItem(entry.actor)) return;
    if ("initiative" in changes) changes.initiative = count(entry);
    if ("group" in changes) changes.group = null;
});

for (let event of ["createCombatant", "deleteCombatant"]) Hooks.on(event, (entry, options) => {
    if (activeGM() && !options.mmmFourBells && (mark(entry) || resolveItem(entry.actor))) return sync(entry.parent).catch(report);
});

Hooks.on("updateCombatant", (entry, changes, options) => {
    if (!activeGM() || options.mmmFourBells || !resolveItem(entry.actor)) return;
    let fields = ["hidden", "defeated"].filter(key => key in changes);
    if (!fields.length) return;
    let root = mark(entry)?.root ?? entry.id;
    let siblings = entry.parent.combatants.filter(other => (mark(other)?.root ?? other.id) === root && other !== entry);
    let values = Object.fromEntries(fields.map(key => [key, entry[key]]));
    if (siblings.length) return entry.parent.updateEmbeddedDocuments("Combatant",
        siblings.map(other => ({_id: other.id, ...values})), {mmmFourBells: true}).catch(report);
});

for (let event of ["createItem", "deleteItem", "updateItem"]) Hooks.on(event, (item, changes) => {
    if (!activeGM() || !item.actor || identifier(item) !== feature) return;
    if (event === "updateItem") {
        let patch = configChange(changes);
        if (!patch || !("initiativeCounts" in patch || "inLair" in patch || "lairInitiative" in patch)) return;
    }
    let tasks = [];
    for (let combat of game.combats) {
        if (event === "updateItem" && combat.started) continue;
        if (combat.combatants.some(entry => entry.actor === item.actor)) tasks.push(sync(combat).catch(report));
    }
    return Promise.all(tasks);
});

Hooks.once("ready", () => {
    if (activeGM()) for (let combat of game.combats) void sync(combat).catch(report);
    libWrapper.register(moduleId, "CONFIG.Combat.documentClass.prototype.startCombat", async function (wrapped, ...args) {
        if (game.user.isGM) await sync(this, true);
        return wrapped(...args);
    }, "WRAPPER");
    CONFIG.MachinationsFourBells = {eligible, succeed};
});

async function turn(combat, previous, current) {
    if (!activeGM() || !combat.started || current.round < previous.round ||
        (current.round === previous.round && current.turn < previous.turn)) return;
    let entry = combat.combatants.get(current.combatantId);
    let item = resolveItem(entry?.actor);
    if (!item || entry.isDefeated || offered.get(entry) === current.round) return;
    let index = schedule(item, combat).indexOf(count(entry));
    if (index < 0) return;
    let state = item.flags[moduleId]?.bellTurns;
    let {inLair, healing, resistanceGain, maximumResistances} = rules(item.flags[cpr].config, state);
    let gain = () => maximumResistances ? Math.max(0, Math.min(resistanceGain, maximumResistances - remaining(item))) : resistanceGain;
    let reward = gain();
    if (!healing && !reward) return;
    let rounds = () => item.flags[moduleId]?.bellTurns?.rounds;
    let unchanged = () => {
        let current = rules(item.flags[cpr].config, state);
        return current.healing === healing && current.maximumResistances === maximumResistances && current.resistanceGain === resistanceGain;
    };
    let valid = () => activeGM() && game.combats.has(combat.id) && combat.combatant === entry &&
        combat.round === current.round && !entry.isDefeated && resolveItem(entry.actor) === item &&
        item.flags[moduleId]?.bellTurns?.combat === combat.id && rounds()?.[index] < current.round && gain() === reward && unchanged();
    if (!valid()) return;
    offered.set(entry, current.round);
    let benefits = [];
    if (healing) benefits.push("regain <strong>" + healing + " HP</strong>");
    if (reward) benefits.push("gain <strong>" + usesText(reward) + "</strong>");
    let limit = maximumResistances ? " / " + maximumResistances : "";
    let choice = await buttons({userId: game.user.id, valid}, item.name,
        "<p><strong>" + escape(entry.name) + "</strong>" + (inLair ? " · In lair" : "") +
        " · Round " + current.round + " · Initiative " + count(entry) +
        "</p><p>Forgo this entire turn to " + benefits.join(" and ") + ".</p>" +
        "<p>HP " + item.actor.system.attributes.hp.value + " · Legendary Resistance " + remaining(item) + limit + "</p>",
        [["Take the turn", "act"], ["Forgo the turn", "forgo"]], {reaction: banner(item, "turn")});
    if (choice !== "forgo" || !valid()) return;
    let gained = await queue(item, async () => {
        if (!valid()) return;
        let next = [...rounds()];
        next[index] = current.round;
        let after = remaining(item) + reward;
        await item.update({...pool(after, maximumResistances),
            ["flags." + moduleId + ".bellTurns.rounds"]: next});
        return remaining(item) === after && rounds()[index] === current.round;
    });
    if (!gained) return;
    if (healing) await item.actor.applyDamage([{type: "healing", value: healing}]);
    if (!entry.hidden) void ring(item, entry.token?.object);
    if (combat.combatant === entry && combat.round === current.round && game.combats.has(combat.id)) await combat.nextTurn();
}

Hooks.on("combatTurnChange", (...args) => turn(...args).catch(report));

Hooks.on("midi-qol.preItemRollV2", ({workflow, usage}) => {
    let entry = game.combat?.combatant;
    if (!entry || !mark(entry) || !game.combat.started || !workflow.activity.attack) return;
    if (!workflow.token || entry.token !== workflow.token.document || entry.actor !== workflow.actor) return;
    let activation = workflow.activity.effectiveActivationType;
    let options = usage.midiOptions.workflowOptions;
    if (activation === "special" || activation?.startsWith("reaction") ||
        usage.midiOptions.isReaction || options.isReaction || options.castUsesReaction) return;
    options.notReaction = true;
});

async function spend(item, valid) {
    return queue(item, async () => {
        if (!valid() || resolveItem(item.actor) !== item || !remaining(item)) return false;
        let before = remaining(item);
        await item.update({"system.uses.spent": item.system.uses.spent + 1});
        return remaining(item) === before - 1;
    });
}

registerRequest("fourBellsSpend", async (sender, {actorUuid, itemId, proof}) => {
    if (!activeGM()) return false;
    let actor = await fromUuid(actorUuid);
    let item = resolveItem(actor);
    if (!item || item.id !== itemId || !await canSpend(sender, actor, feature, itemId, proof)) return false;
    return spend(item, activeGM);
});

registerLegendaryResolve(async ({target, details, roll, context, valid, getSave}) => {
    let item = resolveItem(target.actor);
    let gm = game.users.activeGM;
    let kind = context.rollType;
    let enabled = () => kind === "save" || item.flags[cpr].config?.abilityChecks !== false;
    if (!gm || !remaining(item) || !enabled() || !["save", "check", "skill", "tool"].includes(kind) ||
        !roll?.validD20Roll || reviewed.has(details) || !valid() ||
        !(knownDC(roll.options.target) || knownDC(context.rollDC))) return;
    let pending = () => valid() && enabled() && gm === game.users.activeGM && resolveItem(target.actor) === item && remaining(item) > 0;
    reviewed.add(details);
    let failure = await getSave();
    if (!failure || !pending()) return;
    let payment = {actorUuid: item.actor.uuid, itemId: item.id, action: feature};
    let test = kind === "save" ? "a saving throw" : "an ability check";
    let answer = await buttons({userId: gm.id, valid: pending}, "Legendary Resistance",
        "<p><strong>" + escape(target.name) + "</strong> failed " + test + " against <strong>DC " + failure.dc +
        "</strong>.</p><p>Spend one use to succeed instead? <strong>" + remaining(item) + "</strong> remaining.</p>",
        [["Succeed instead", "succeed"], ["Keep the failure", "decline"]],
        {reaction: banner(item, "resist"), spend: payment});
    if (answer !== "succeed" || !pending() || !await getSave() || !pending()) return;
    return activeGM() ? spend(item, pending) : requestUser(gm.id, "fourBellsSpend", payment);
});

for (let type of ["AbilityCheck", "SavingThrow"]) Hooks.on("dnd5e.post" + type + "RollConfiguration", (rolls, config) => {
    if (!activeGM() || config.midiOptions?.workflowId || config.midiOptions?.simulate || config.simulate ||
        config.hookNames.some(name => ["initiativeDialog", "deathSave"].includes(name)) ||
        !remaining(resolveItem(config.subject)) || !rolls[0]) return;
    if (type === "AbilityCheck" && resolveItem(config.subject).flags[cpr].config?.abilityChecks === false) return;
    rolls[0].options.mmmBells = config.subject.uuid;
    rolls[0].options.mmmResolveType = type;
});

function failed(actor, roll) {
    let item = resolveItem(actor);
    return remaining(item) > 0 && (roll?.options?.mmmResolveType === "SavingThrow" || item.flags[cpr].config?.abilityChecks !== false) &&
        activeGM() && roll?.options?.mmmBells === actor.uuid &&
        roll.validD20Roll && knownDC(roll.options.target) && Number.isFinite(roll.total) &&
        roll.total < Number(roll.options.target) && !reviewed.has(roll);
}

function eligible(message) {
    let raw = message?.rolls?.[0];
    if (!raw || !activeGM()) return false;
    let roll = typeof raw === "string" ? Roll.fromJSON(raw) : raw instanceof Roll ? raw : Roll.fromData(raw);
    return !!roll.options.mmmBells && failed(fromUuidSync(roll.options.mmmBells), roll);
}

async function succeed({actor, args}) {
    let roll = args[0].roll;
    if (!failed(actor, roll)) return "0";
    let item = resolveItem(actor);
    reviewed.add(roll);
    let delta = Number(roll.options.target) - roll.total;
    let paid = await spend(item, () => activeGM() &&
        (roll.options.mmmResolveType === "SavingThrow" || item.flags[cpr].config?.abilityChecks !== false) &&
        Number(roll.options.target) - roll.total === delta);
    return paid ? String(delta) + "[Legendary Resistance]" : "0";
}
