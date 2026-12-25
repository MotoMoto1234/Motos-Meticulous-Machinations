let moduleId = "motos-meticulous-machinations";
let setting = "reactionIcons";
let defaultIcon = "icons/svg/lightning.svg";
// Midi's getStaticID("reaction") is stable before its ready hook populates midiReactionEffect.
let trackerId = "dnd5ereaction000";
let defaults = {
    enabled: false,
    icons: ["#ff4444", "#b366ff", "#4499ff"].map(tint => ({path: defaultIcon, tint}))
};
let labels = ["Final reaction spent", "One reaction left", "Two or more reactions left"];
let settings = defaults;
let originals = new WeakMap();
let corrections;
let usedKey = "flags.midi-qol.actions.reactionsUsed";
let spentKey = "flags.midi-qol.actions.reaction";

function imagePath(value) {
    let path = value?.trim() || defaultIcon;
    if (/^[a-z][a-z\d+.-]*:/i.test(path) && !/^https?:\/\//i.test(path)) return;
    return path;
}

function reactionCounts(actor, effect) {
    let actions = actor.getFlag("midi-qol", "actions");
    let count = effect?.changes.find(change => change.key === usedKey &&
        change.mode === CONST.ACTIVE_EFFECT_MODES.OVERRIDE);
    let used = Number(count?.value ?? actions?.reactionsUsed ?? 0);
    let max = Number(actions?.reactionsMax ?? actor.appliedEffects.find(entry =>
        entry.flags?.[moduleId]?.severedReactionBoon || entry.name === "Boon: Severed Reaction"
    )?.changes?.find(change => change.key === "flags.midi-qol.actions.reactionsMax")?.value ?? 1);
    return {used, max};
}

function reaction(actor) {
    let effect = actor?.effects.get(trackerId);
    if (!effect?.active || !effect.img) return;
    let {used, max} = reactionCounts(actor, effect);
    if (!Number.isInteger(used) || used < 1 || !Number.isInteger(max) || max < 1) return;
    let remaining = Math.max(0, max - used);
    let icon = settings.icons[Math.min(remaining, 2)];
    return {effect, icon, fallback: originals.get(effect)?.img ?? effect.img, title: `${effect.name} · ${used} of ${max} spent · ${remaining} left`};
}

function prepareIcon(actor) {
    let effect = actor.effects.get(trackerId);
    if (!effect) return;
    let original = originals.get(effect);
    if (original) {
        if (effect.img === original.path) effect.img = original.img;
        if (effect.tint === original.color) effect.tint = original.tint;
        originals.delete(effect);
    }
    if (!settings.enabled) return;
    let state = reaction(actor);
    if (!state) return;
    let color = foundry.utils.Color.from(state.icon.tint);
    originals.set(effect, {img: effect.img, tint: effect.tint, path: state.icon.path, color});
    effect.img = state.icon.path;
    effect.tint = color;
}

Hooks.once("setup", () => {
    libWrapper.register(moduleId, "CONFIG.Actor.documentClass.prototype.prepareData", function (wrapped, ...args) {
        let result = wrapped(...args);
        if (settings.enabled) prepareIcon(this);
        return result;
    }, "WRAPPER");
    if (settings.enabled) for (let actor of game.actors) prepareIcon(actor);
});

async function refreshIcon(token) {
    let state = reaction(token.actor);
    if (!state) return;
    let {effect, icon} = state;
    let index = token.actor.temporaryEffects.indexOf(effect);
    if (index < 0) return;
    let sprite = token.effects.children.find(child => child.zIndex === index && child instanceof PIXI.Sprite);
    if (!sprite) return;
    sprite.tint = Number.parseInt(icon.tint.slice(1), 16);
    let texture = await foundry.canvas.loadTexture(icon.path, {fallback: state.fallback});
    if (!texture?.valid || sprite.destroyed || sprite.parent !== token.effects || !settings.enabled ||
        token.actor.effects.get(trackerId) !== effect || reaction(token.actor)?.icon !== icon) return;
    if (sprite.texture !== texture) {
        let {width, height} = sprite;
        sprite.texture = texture;
        sprite.width = width;
        sprite.height = height;
    }
    if (sprite.statusHaloOverlay === false && sprite.mask?.parent === sprite) {
        sprite.mask.width = texture.width;
        sprite.mask.height = texture.height;
        sprite.mask.position.set(-texture.width / 2, -texture.height / 2);
    }
}

Hooks.on("refreshToken", (token, flags) => {
    if (!settings.enabled || !flags.refreshEffects || !token.effects?.renderable) return;
    void refreshIcon(token).catch(error => console.warn("MMM could not display the reaction icon", error));
});

function tintImage(image, tint) {
    let filter = image.parentElement.querySelector("svg.mmm-reaction-tint");
    if (!filter) {
        filter = document.createElementNS("http://www.w3.org/2000/svg", "svg");
        filter.classList.add("mmm-reaction-tint");
        filter.style.cssText = "position:absolute;width:0;height:0;pointer-events:none";
        filter.setAttribute("aria-hidden", "true");
        image.parentElement.append(filter);
    }
    let id = "mmm-reaction-" + foundry.utils.randomID();
    let [r, g, b] = [1, 3, 5].map(i => Number.parseInt(tint.slice(i, i + 2), 16) / 255);
    filter.innerHTML = `<filter id="${id}" color-interpolation-filters="sRGB">
        <feColorMatrix type="matrix" values="${r} 0 0 0 0  0 ${g} 0 0 0  0 0 ${b} 0 0  0 0 0 1 0"/>
    </filter>`;
    image.style.filter = `url(#${id})`;
}

function displayIcon(image, icon, fallback) {
    image.onerror = () => {
        image.onerror = null;
        image.src = fallback;
    };
    image.src = icon.path;
    tintImage(image, icon.tint);
}

Hooks.on("renderActorSheetV2", (app, html) => {
    if (!settings.enabled) return;
    let state = reaction(app.actor);
    if (!state) return;
    for (let image of html.querySelectorAll('[data-effect-id="' + trackerId + '"] img.item-image')) {
        displayIcon(image, state.icon, state.fallback);
        image.alt = state.title;
    }
});

async function adjustReaction(actor, delta) {
    if (!settings.enabled || !actor.isOwner) return;
    let effect = actor.effects.get(trackerId);
    if (effect && !effect.active) return;
    let {used, max} = reactionCounts(actor, effect);
    if (!Number.isInteger(used) || used < 0 || !Number.isInteger(max) || max < 0) return;
    if ((delta > 0 && used >= max) || (delta < 0 && !used)) return;
    if (!effect) {
        if (!used) await chrisPremades.utils.actorUtils.setReactionUsed(actor);
        return;
    }
    let next = used + delta;
    if (!next) return effect.delete();

    let changes = effect.toObject().changes;
    for (let [key, value] of [[usedKey, next], [spentKey, next >= max]]) {
        let change = changes.find(entry => entry.key === key);
        let data = {key, mode: CONST.ACTIVE_EFFECT_MODES.OVERRIDE, value: String(value)};
        if (change) Object.assign(change, data);
        else changes.push(data);
    }
    await effect.update({changes});
}

Hooks.on("renderTokenHUD", (app, html) => {
    if (!settings.enabled) return;
    let actor = app.actor;
    if (!actor) return;
    let image = html.querySelector("img[data-status-id=reaction]");
    if (!image) return;
    let state = reaction(actor);
    if (state) {
        displayIcon(image, state.icon, state.fallback);
        image.dataset.tooltipText = state.title;
    }
    if (!actor.isOwner || !["all", "displayOnly", actor.type].includes(MidiQOL.configSettings().enforceReactions)) return;
    if (actor.effects.get(trackerId)?.active === false) return;
    image.dataset.tooltipText += " · Left-click to spend one · Right-click to restore one";
    let adjust = event => {
        event.preventDefault();
        event.stopPropagation();
        corrections ??= new foundry.utils.Semaphore();
        return corrections.add(adjustReaction, actor, event.type === "click" ? 1 : -1).catch(error => {
            console.error("MMM could not adjust Reaction Used", error);
            ui.notifications.warn("Could not adjust Reaction Used for " + actor.name + ".");
        });
    };
    image.addEventListener("click", adjust);
    image.addEventListener("contextmenu", adjust);
});

Hooks.on("renderCombatTracker", (app, html) => {
    if (!settings.enabled || !app.viewed) return;
    for (let row of html.querySelectorAll(".combatant[data-combatant-id]")) {
        let actor = app.viewed.combatants.get(row.dataset.combatantId)?.actor;
        let state = reaction(actor);
        if (!state) continue;
        let effects = actor.temporaryEffects.filter(effect => effect.img && !effect.statuses.has(CONFIG.specialStatusEffects.DEFEATED));
        let index = effects.indexOf(state.effect);
        if (index < 0) continue;
        let group = row.querySelector(".token-effects");
        let image = group?.querySelectorAll("img.token-effect")[index];
        if (!image || image.alt !== state.effect.name) continue;
        displayIcon(image, state.icon, state.fallback);
        image.alt = state.title;
        group.dataset.tooltipHtml = app._formatEffectsTooltip(effects.map(effect => effect === state.effect
            ? {name: state.title, img: state.icon.path} : effect));
    }
});

function configure(value) {
    let redraw = settings.enabled || value.enabled;
    settings = value;
    if (!redraw || !game.ready) return;
    let actors = new Set(game.actors);
    if (canvas.ready) {
        for (let token of canvas.tokens.placeables) {
            if (!token.actor?.effects.has(trackerId)) continue;
            actors.add(token.actor);
            token.renderFlags.set({redrawEffects: true});
        }
        if (canvas.tokens.hud.rendered) canvas.tokens.hud.render();
    }
    for (let actor of actors) {
        if (!actor.effects.has(trackerId)) continue;
        prepareIcon(actor);
        actor.render();
    }
    ui.visualActiveEffects?.render();
    ui.combat.render();
}

Hooks.once("init", () => {
    class ReactionIcons extends foundry.applications.api.ApplicationV2 {
        static DEFAULT_OPTIONS = {
            id: "mmm-reaction-icons", tag: "form", position: {width: 560},
            window: {title: "Reaction Used Icons", contentClasses: ["standard-form", "mmm-reaction-settings"]},
            form: {handler: async function (_event, _form, formData) {
                let data = formData.object;
                let icons = labels.map((_, i) => ({
                    path: imagePath(data["icon" + i]), tint: data["tint" + i] || defaults.icons[i].tint
                }));
                if (icons.some(icon => !icon.path || !/^#[0-9a-f]{6}$/i.test(icon.tint))) {
                    return ui.notifications.warn("Choose an image path or HTTP(S) URL and a six-digit hex tint for each icon.");
                }
                await game.settings.set(moduleId, setting, {enabled: data.enabled === true, icons});
                await this.close();
            }}
        };

        async _renderHTML() {
            let content = document.createElement("div");
            content.className = "standard-form scrollable mmm-reaction-list";
            content.innerHTML = `<div class="form-group">
                <label for="mmm-track-reactions">Enable multi-reaction icons</label>
                <input type="checkbox" name="enabled" id="mmm-track-reactions">
                <p class="hint">On the token HUD, left-click Reaction Used to spend one or right-click to restore one. Severed Reaction shows icon 2 after the first use and icon 1 after the second.</p>
            </div>
            ${labels.map((label, i) => `<fieldset>
                <legend>Icon ${i + 1} · ${label}</legend>
                <div class="flexrow mmm-reaction-row">
                    <div class="noflex mmm-reaction-preview"><img width="44" height="44" alt="Icon ${i + 1} preview"></div>
                    <div class="standard-form">
                        <div class="form-group"><label for="mmm-icon-${i}">Image</label>
                            <file-picker id="mmm-icon-${i}" name="icon${i}" type="image"></file-picker></div>
                        <div class="form-group"><label for="mmm-tint-${i}">Tint</label>
                            <color-picker id="mmm-tint-${i}" name="tint${i}"></color-picker></div>
                    </div>
                </div>
            </fieldset>`).join("")}
            <p class="hint">Clear a path for Foundry’s lightning icon or clear a tint for its default color. White keeps the image’s original colors.</p>
            <footer class="form-footer">
                <button type="button" data-reset><i class="fa-solid fa-rotate-left"></i> Reset icons</button>
                <button type="submit"><i class="fa-solid fa-floppy-disk"></i> Save</button>
            </footer>`;
            content.querySelector("[name=enabled]").checked = settings.enabled;
            let reset = content.querySelector("[data-reset]");
            content.querySelectorAll("fieldset").forEach((row, i) => {
                let picker = row.querySelector("file-picker");
                let color = row.querySelector("color-picker");
                let preview = () => displayIcon(row.querySelector("img"), {
                    path: imagePath(picker.value) || defaultIcon,
                    tint: /^#[0-9a-f]{6}$/i.test(color.value) ? color.value : defaults.icons[i].tint
                }, defaultIcon);
                picker.setAttribute("value", settings.icons[i].path);
                color.value = settings.icons[i].tint;
                displayIcon(row.querySelector("img"), settings.icons[i], defaultIcon);
                row.addEventListener("change", preview);
                reset.addEventListener("click", () => {
                    picker.value = defaults.icons[i].path;
                    color.value = defaults.icons[i].tint;
                    preview();
                });
            });
            return content;
        }

        _replaceHTML(result, content) {
            content.replaceChildren(result, result.querySelector("footer"));
        }
    }

    game.settings.register(moduleId, setting, {
        scope: "world", config: false, type: Object, default: defaults, onChange: configure
    });
    game.settings.registerMenu(moduleId, "reactionIconMenu", {
        name: "Reaction Used Icons", label: "Configure Reaction Icons", icon: "fa-solid fa-rotate-left",
        hint: "Customize reaction icons and adjust reactions spent from the token HUD.",
        type: ReactionIcons, restricted: true
    });
    settings = game.settings.get(moduleId, setting);
});
