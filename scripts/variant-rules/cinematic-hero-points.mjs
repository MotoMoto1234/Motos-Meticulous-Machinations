const moduleId = "motos-meticulous-machinations";
const settingKey = "cinematicHeroPoints";
const trackerUuid = `Compendium.${moduleId}.machinations-feats.Item.CinematicHeroP01`;
const hpPath = "system.attributes.hp.value";
const triggers = {
    assignedZero: "Assigned character drops to 0 HP",
    ownedZero: "Any player character you own drops to 0 HP",
    deathSave: "A death save is about to be rolled",
    paralyzed: "Become Paralyzed",
    charmed: "Become Charmed",
    frightened: "Become Frightened",
    lowInitiative: "Roll an initiative total below 5",
    belowHalfHP: "Drop below half HP for the first time in combat",
    narrowSave: "Fail a saving throw by exactly 1",
    criticalDealt: "Score a critical hit",
    criticalTaken: "Take a critical hit"
};
const conditions = ["paralyzed", "charmed", "frightened"];
const reasons = {
    assignedZero: "dropped to 0 HP",
    ownedZero: "dropped to 0 HP",
    deathSave: "is facing a death save",
    paralyzed: "became Paralyzed",
    charmed: "became Charmed",
    frightened: "became Frightened",
    lowInitiative: "rolled initiative below 5",
    belowHalfHP: "dropped below half HP for the first time this combat",
    narrowSave: "failed a saving throw by 1",
    criticalDealt: "scored a critical hit",
    criticalTaken: "took a critical hit"
};
const defaults = {
    enabled: false, tracker: "Hero Points",
    assignedZero: true, ownedZero: false, deathSave: true,
    paralyzed: true, charmed: true, frightened: true, lowInitiative: true,
    belowHalfHP: false, narrowSave: false, criticalDealt: false, criticalTaken: false
};
const hpTriggers = ["assignedZero", "ownedZero", "belowHalfHP"];
const crossedHalfHP = new WeakSet();
const pending = new Map();
const recent = new Map();
let settings = defaults;
let socket;
let trackerName;
let listeners = [];

class CinematicHeroPointsSettings extends foundry.applications.api.ApplicationV2 {
    static DEFAULT_OPTIONS = {
        id: "mmm-cinematic-hero-points",
        tag: "form",
        window: {title: "Cinematic Hero Points"},
        position: {width: 520},
        form: {
            closeOnSubmit: true,
            handler: async function (_event, _form, formData) {
                const data = formData.object;
                await game.settings.set(moduleId, settingKey, {
                    enabled: data.enabled === true,
                    tracker: data.tracker.trim() || defaults.tracker,
                    ...Object.fromEntries(Object.keys(triggers).map(key => [key, data[key] === true]))
                });
            }
        },
        actions: {
            useTracker() {
                this.element.querySelector("[name=tracker]").value = trackerUuid;
            }
        }
    };

    async _renderHTML() {
        const checkbox = (key, label) => `
            <div class="form-group">
                <label for="mmm-hero-${key}">${label}</label>
                <div class="form-fields"><input id="mmm-hero-${key}" type="checkbox" name="${key}" ${settings[key] ? "checked" : ""}></div>
            </div>`;
        const content = document.createElement("div");
        content.className = "standard-form";
        content.innerHTML = `
            ${checkbox("enabled", "Enable reminders")}
            <div class="form-group stacked">
                <label for="mmm-hero-tracker">Hero Points item name or compendium UUID</label>
                <div class="form-fields">
                    <input id="mmm-hero-tracker" type="text" name="tracker" value="${foundry.utils.escapeHTML(settings.tracker)}">
                </div>
                <p class="hint">The balance comes from the copy on the character's sheet. For the included tracker, drag Cinematic Hero Points from Machinations Feats onto the character and choose Use MMM Tracker.</p>
                <button type="button" data-action="useTracker"><i class="fa-solid fa-star"></i> Use MMM Tracker</button>
            </div>
            <fieldset>
                <legend>Remind players when they</legend>
                ${Object.entries(triggers).map(([key, label]) => checkbox(key, label)).join("")}
            </fieldset>
            <footer class="form-footer">
                <button type="submit"><i class="fa-solid fa-floppy-disk"></i> Save Changes</button>
            </footer>`;
        return content;
    }

    _replaceHTML(result, content) {
        content.replaceChildren(result);
    }
}

function isPC(actor) {
    return actor?.type === "character" && !actor.pack;
}

function owns(actor, user) {
    return user?.active && !user.isGM && actor.testUserPermission(user, "OWNER");
}

function isAssigned(actor, user) {
    return !!user.character && user.character.id === (actor.token?.actorId ?? actor.id);
}

function observer(userId) {
    return game.user.id === (game.users.activeGM?.id ?? userId);
}

function preferredOwner(actor, userId) {
    const owners = game.users.filter(user => owns(actor, user));
    return owners.find(user => user.id === userId) ??
        owners.find(user => isAssigned(actor, user)) ?? owners.find(user => user.character) ?? owners[0];
}

async function findTracker(actor) {
    const reference = settings.tracker;
    const named = name => actor.items.find(item => item.name.toLowerCase() === name.toLowerCase());
    if (!reference.startsWith("Compendium.")) return named(reference);

    const sourced = actor.items.find(item => [item._stats?.compendiumSource, item._source?._stats?.compendiumSource,
        item.getFlag("core", "sourceId"), item.getFlag("dnd5e", "sourceId")].includes(reference));
    if (sourced) return sourced;

    // Older imports can lack a source UUID. Resolve the name without reading the template's balance.
    if (trackerName?.reference !== reference) {
        trackerName = {reference, name: fromUuid(reference).then(item =>
            item?.documentName === "Item" ? item.name : null).catch(() => null)};
    }
    const name = await trackerName.name;
    return name ? named(name) : null;
}

async function showReminder(actor, moments) {
    if (!settings.enabled || !owns(actor, game.user)) return;
    const applicable = moments.filter(key => settings[key] && (key !== "assignedZero" || isAssigned(actor, game.user)));
    if (!applicable.length) return;
    const tracker = await findTracker(actor);
    if (!settings.enabled || !owns(actor, game.user)) return;
    const uses = tracker?.system.uses;
    if (!uses || !Number.isFinite(uses.max) || !Number.isFinite(uses.spent)) return;
    // Some tables track earned points by letting spent go negative.
    const points = uses.max - uses.spent;
    if (points <= 0) return;

    const now = Date.now();
    for (const [key, time] of recent) if (now - time >= 1000) recent.delete(key);
    const newReasons = [...new Set(applicable.map(key => reasons[key]))].filter(reason => {
        const key = `${actor.uuid}:${reason}`;
        if (recent.has(key)) return false;
        recent.set(key, now);
        return true;
    });
    if (!newReasons.length) return;
    const name = foundry.utils.escapeHTML(actor.name);
    const moment = `${name} ${newReasons.join(" and ")}.`;
    const noun = points === 1 ? "Hero Point" : "Hero Points";
    ui.notifications.info(`${moment} You have ${points} ${noun} available. Ask the GM about a heroic move.`);
}

async function receiveReminder(actorUuid, moments) {
    if (!settings.enabled || game.user.isGM || !Array.isArray(moments)) return;
    const actor = await fromUuid(actorUuid);
    if (isPC(actor)) await showReminder(actor, moments.filter(moment => Object.hasOwn(triggers, moment)));
}

function queueReminder(user, actor, ...moments) {
    if (!user) return;
    const key = `${user.id}:${actor.uuid}`;
    const queued = pending.get(key);
    if (queued) {
        moments.forEach(moment => queued.moments.add(moment));
        return;
    }
    const event = {moments: new Set(moments), timer: setTimeout(() => {
        pending.delete(key);
        if (!settings.enabled || !owns(actor, user)) return;
        const active = [...event.moments].filter(moment => settings[moment]);
        if (!active.length) return;
        const delivery = user.id === game.user.id
            ? showReminder(actor, active)
            : socket?.executeAsUser("cinematicHeroPointsReminder", user.id, actor.uuid, active);
        Promise.resolve(delivery).catch(error => console.warn("Machinations could not send a Hero Points reminder", error));
    }, 120)};
    pending.set(key, event);
}

function beforeActorUpdate(actor, change, options) {
    if (!isPC(actor)) return;
    const nextHP = change[hpPath] ?? foundry.utils.getProperty(change, hpPath);
    if (nextHP === undefined) return;
    const hp = actor.system.attributes.hp;
    if (hp.value > 0) (options.mmmHeroPreviousHP ??= {})[actor.uuid] = {value: hp.value, max: hp.effectiveMax ?? hp.max};
}

function remindBelowHalfHP(actor) {
    const combatant = actor.token?.combatant ?? game.combat?.combatants.find(entry => entry.actor?.uuid === actor.uuid);
    if (!combatant?.parent.started || crossedHalfHP.has(combatant) || combatant.getFlag(moduleId, "cinematicHeroPointsBloodied")) return;
    crossedHalfHP.add(combatant);
    if (combatant.isOwner) {
        combatant.setFlag(moduleId, "cinematicHeroPointsBloodied", true).catch(error =>
            console.warn("Machinations could not record the first drop below half HP", error));
    }
    queueReminder(preferredOwner(actor), actor, "belowHalfHP");
}

function afterActorUpdate(actor, _change, options, userId) {
    let before = options.mmmHeroPreviousHP?.[actor.uuid];
    if (!before || !isPC(actor)) return;
    let hp = actor.system.attributes.hp;
    if (!(hp.value < before.value)) return;
    let belowHalf = settings.belowHalfHP && before.max > 0 && before.value >= before.max / 2 &&
        hp.value < (hp.effectiveMax ?? hp.max) / 2;
    let zero = hp.value === 0 && (settings.assignedZero || settings.ownedZero);
    if ((!belowHalf && !zero) || !observer(userId)) return;
    if (belowHalf) remindBelowHalfHP(actor);
    if (!zero) return;
    for (const user of game.users.filter(user => owns(actor, user))) {
        if (settings.assignedZero && isAssigned(actor, user)) queueReminder(user, actor, "assignedZero");
        else if (settings.ownedZero) queueReminder(user, actor, "ownedZero");
    }
}

function effectActor(effect) {
    const target = effect.target;
    return target?.documentName === "Actor" ? target : effect.parent?.actor;
}

function rememberConditions(actor, options) {
    if (!isPC(actor)) return;
    const previous = options.mmmHeroPreviousStatuses ??= {};
    previous[actor.uuid] ??= conditions.filter(status => actor.statuses.has(status));
}

function checkConditions(actor, options, userId) {
    if (!observer(userId) || !isPC(actor)) return;
    const previous = options.mmmHeroPreviousStatuses?.[actor?.uuid];
    if (!previous) return;
    delete options.mmmHeroPreviousStatuses[actor.uuid];
    // Transferred effects can finish preparing their actor after the embedded Item update hook.
    queueMicrotask(() => {
        const gained = conditions.filter(status => settings[status] &&
            actor.statuses.has(status) && !previous.includes(status));
        if (gained.length) queueReminder(preferredOwner(actor), actor, ...gained);
    });
}

function deathSave(config) {
    const actor = config.subject;
    if (!isPC(actor)) return;
    queueReminder(preferredOwner(actor, game.user.id), actor, "deathSave");
}

function initiative(message, _options, userId) {
    if (!observer(userId) || !message.getFlag("core", "initiativeRoll")) return;
    const total = message.rolls[0]?.total;
    if (!Number.isFinite(total) || total >= 5) return;
    const actor = ChatMessage.implementation.getSpeakerActor(message.speaker);
    if (!isPC(actor)) return;
    const user = preferredOwner(actor, userId);
    if (!user || (message.whisper.length && !message.whisper.includes(user.id) &&
        (message.blind || message.author?.id !== user.id))) return;
    queueReminder(user, actor, "lowInitiative");
}

function canReadMessage(message, user) {
    return !message?.blind && !message?.flags?.["midi-qol"]?.obscureRoll &&
        (!message?.whisper?.length || message.whisper.includes(user.id) || message.author?.id === user.id);
}

function canSeeSaveMargin(workflow, details, user, blindAbilities) {
    let roll = details?.saveRoll;
    if (!roll || !canReadMessage(workflow.chatCard, user) || !canReadMessage(roll.parent, user)) return false;
    let receipt = roll.options?.mmmAcceptedSaveReactions;
    let mode = roll.options?.rollMode ?? receipt?.mode;
    if (receipt?.obscure || mode === "blindroll" || receipt?.mode === "blindroll") return false;

    if (mode !== "selfroll" && blindAbilities.length) {
        let chosen = roll.options?.midiChosenId;
        let abilities = chosen ? [chosen] : Array.from(details.rollAbilities ?? workflow.saveActivity.save.ability ?? []);
        if (blindAbilities.includes("all") || !abilities.length || abilities.some(id => blindAbilities.includes(id))) return false;
    }
    if ([mode, receipt?.mode].some(value => value === "selfroll" || value === "gmroll")) {
        return roll.parent?.whisper?.includes(user.id) || (roll.parent?.author?.id ?? receipt?.userId) === user.id;
    }
    return !!roll.parent || mode === "publicroll";
}

function narrowSave(workflow) {
    if (workflow.aborted || !workflow.saveActivity?.save) return;
    let {autoCheckSaves, rollSavesBlind = []} = MidiQOL.configSettings();
    let visibleDisplays = ["all", "allShow"];
    let display = workflow.activity?.saveDisplay;
    if (!visibleDisplays.includes(autoCheckSaves) || (display && display !== "default" && !visibleDisplays.includes(display)) ||
        !MidiQOL.shouldDisplaySaveDC(workflow.actor)) return;
    for (let {target, rollTotal} of workflow.saveDisplayData ?? []) {
        let actor = target?.actor;
        if (!isPC(actor) || !workflow.failedSaves?.has(target)) continue;
        let user = preferredOwner(actor);
        let details = workflow.targetSaveDetails?.[target.document?.uuid];
        if (!user || !canSeeSaveMargin(workflow, details, user, rollSavesBlind)) continue;
        let dc = details.saveRoll.options?.target ?? workflow.saveDC;
        if (Number.isFinite(dc) && dc - Number.parseFloat(rollTotal) === 1) {
            queueReminder(user, actor, "narrowSave");
        }
    }
}

function criticalHit(workflow) {
    if (workflow.aborted || !workflow.attackRoll || !workflow.isCritical || !workflow.hitTargets?.size) return;
    const config = MidiQOL.configSettings();
    if (config.autoCheckHit === "none" || workflow.attackRoll.options?.rollMode === "blindroll") return;
    const actor = workflow.actor;
    if (settings.criticalDealt && isPC(actor)) {
        queueReminder(preferredOwner(actor, game.user.id), actor, "criticalDealt");
    }
    if (!settings.criticalTaken) return;
    for (const target of workflow.hitTargets) {
        if (isPC(target.actor)) queueReminder(preferredOwner(target.actor), target.actor, "criticalTaken");
    }
}

function configure(value) {
    settings = {...defaults, ...value};
    trackerName = undefined;
    for (const [event, id] of listeners) Hooks.off(event, id);
    listeners = [];
    for (const event of pending.values()) clearTimeout(event.timer);
    pending.clear();
    recent.clear();
    if (!settings.enabled) return;

    const listen = (event, handler) => listeners.push([event, Hooks.on(event, handler)]);
    if (hpTriggers.some(key => settings[key])) {
        listen("preUpdateActor", beforeActorUpdate);
        listen("updateActor", afterActorUpdate);
    }
    if (conditions.some(key => settings[key])) {
        listen("preCreateActiveEffect", (effect, _data, options) => {
            if (conditions.some(status => effect.statuses.has(status))) rememberConditions(effectActor(effect), options);
        });
        listen("preUpdateActiveEffect", (effect, change, options) => {
            if ("statuses" in change || "disabled" in change || "transfer" in change) {
                rememberConditions(effectActor(effect), options);
            }
        });
        listen("createActiveEffect", (effect, options, userId) => checkConditions(effectActor(effect), options, userId));
        listen("updateActiveEffect", (effect, _change, options, userId) => checkConditions(effectActor(effect), options, userId));
        listen("preUpdateItem", (item, _change, options) => {
            if (item.effects.some(effect => effect.transfer && conditions.some(status => effect.statuses.has(status)))) {
                rememberConditions(item.actor, options);
            }
        });
        listen("updateItem", (item, _change, options, userId) => checkConditions(item.actor, options, userId));
    }
    if (settings.deathSave) listen("dnd5e.preRollDeathSaveV2", deathSave);
    if (settings.lowInitiative) listen("createChatMessage", initiative);
    if (settings.narrowSave) listen("midi-qol.postCheckSaves", narrowSave);
    if (settings.criticalDealt || settings.criticalTaken) listen("midi-qol.AttackRollComplete", criticalHit);
}

Hooks.once("init", () => {
    game.settings.register(moduleId, settingKey, {
        scope: "world", config: false, type: Object, default: defaults, onChange: configure
    });
    game.settings.registerMenu(moduleId, "cinematicHeroPointsMenu", {
        name: "Cinematic Hero Points",
        label: "Configure Hero Points",
        hint: "Remind players about their Hero Points at selected moments.",
        icon: "fas fa-star",
        type: CinematicHeroPointsSettings,
        restricted: true
    });
});

Hooks.once("socketlib.ready", () => {
    socket = globalThis.socketlib?.registerModule(moduleId);
    socket?.register("cinematicHeroPointsReminder", receiveReminder);
});

Hooks.once("ready", () => configure(game.settings.get(moduleId, settingKey)));
