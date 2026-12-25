import {notifyUser, registerNotice, registerRequest, requestUser} from "./user-requests.mjs?mmm=4f20b322f76d35425579";
import {localPrompt, promptContent, promptParts, receivedPrompt} from "./prompt-data.mjs?mmm=4f20b322f76d35425579";
import {allowSpend, spendButton} from "./spend-permissions.mjs?mmm=4f20b322f76d35425579";
import {pendingDecision} from "./pending-notices.mjs?mmm=4f20b322f76d35425579";
import {showSpellBrowser, warnCompendiumSetup} from "./spell-browser.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let openWindows = new Map();
let cancelledWindows = new Set();
let earlyCountdowns = new Map();
let reconnectClosures = new Map();
let pendingDisplays = new Map();

function playerTimeout(multiplier) {
    let seconds = Number(MidiQOL.configSettings().reactionTimeout);
    let scale = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
    return (Number.isFinite(seconds) && seconds > 0 ? seconds : 30) * 1000 * scale;
}

export function promptSession(actor, valid = () => true) {
    let userId = chrisPremades.utils.socketUtils.firstOwner(actor, true);
    return {userId, actorName: actor.name, valid, fallback: false};
}

function limitQueue(queue) {
    if (queue.size > 256) queue.delete(queue.keys().next().value);
}

function closePrompt(id) {
    earlyCountdowns.delete(id);
    let prompt = openWindows.get(id);
    if (prompt) return prompt.cancel();
    cancelledWindows.add(id);
    limitQueue(cancelledWindows);
}

function serverNow() {
    return game.time?.serverTime ?? Date.now();
}

function countdownLabel(milliseconds) {
    let seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function updatePromptCountdown(id, state) {
    if (!state || cancelledWindows.has(id)) return;
    let window = openWindows.get(id);
    let current = window ? window.countdown : earlyCountdowns.get(id);
    if ((window && !current) || (current && (state.host !== current.host || state.revision <= current.revision))) return;
    if (window) window.countdown = state;
    else {
        earlyCountdowns.set(id, state);
        limitQueue(earlyCountdowns);
    }
}

function hostCountdown(timeout, expire, publish) {
    let deadline = Date.now() + timeout;
    let frozen = null;
    let revision = 0;
    let stopped = false;
    let timer = setTimeout(expire, timeout);
    let remaining = () => frozen ?? Math.max(0, deadline - Date.now());
    let state = () => ({host: game.user.id, revision, deadline: serverNow() + remaining(), frozen});
    return {
        state,
        expired: () => remaining() === 0,
        stop() {
            stopped = true;
            clearTimeout(timer);
        },
        control: {
            get paused() { return frozen !== null; },
            get label() { return countdownLabel(remaining()); },
            toggle() {
                let left = remaining();
                if (stopped || left === 0) return;
                if (frozen === null) {
                    frozen = left;
                    clearTimeout(timer);
                } else {
                    deadline = Date.now() + frozen;
                    timer = setTimeout(expire, frozen);
                    frozen = null;
                }
                revision++;
                publish(state());
            }
        }
    };
}

function gmBanner(actorName, ownerName, message = "The remaining choices in this sequence will come to you.") {
    let escape = foundry.utils.escapeHTML;
    return `<aside role="note" style="margin:0 0 12px;padding:12px;border:2px solid #e6b35a;border-radius:8px;background:#3b2813;color:#fff0cf;overflow-wrap:anywhere"><strong>GM FALLBACK</strong><br>${escape(ownerName)} did not respond. Decide for <strong>${escape(actorName)}</strong>. ${escape(message)}</aside>`;
}

function showDialog(spec, control) {
    let dialog = new chrisPremades.DialogApp([
        spec.title, spec.content, spec.inputs, spec.buttons, {width: 470}
    ]);
    return new Promise(resolve => {
        let finished = false;
        let radioForm;
        let timerLine, countdownTicker;
        let refreshCountdown = () => {
            let state = control.countdown?.();
            if (!timerLine || !state) return;
            let text = state.frozen === null ? `Time left · ${countdownLabel(state.deadline - serverNow())}`
                : `Timer paused · ${countdownLabel(state.frozen)}`;
            if (timerLine.textContent !== text) timerLine.textContent = text;
        };
        let radioChanged = event => {
            let {target} = event;
            if (target.type !== "radio" || target.name !== spec.requiredRadio.name) return;
            event.stopImmediatePropagation();
            updateRadioButtons(radioForm, spec.requiredRadio);
        };
        let finish = response => {
            if (finished) return;
            finished = true;
            clearInterval(countdownTicker);
            resolve(response);
        };
        let closeWindow = dialog.close.bind(dialog);
        dialog.close = (...args) => {
            finish({status: "closed"});
            return closeWindow(...args);
        };
        let close = () => Promise.resolve(dialog.close()).catch(console.error);
        dialog.addEventListener("close", () => {
            radioForm?.removeEventListener("change", radioChanged, true);
        }, {once: true});
        dialog.addEventListener("render", () => {
            if (finished) {
                close();
                return;
            }
            control.opened?.();
            if (spec.presentation === "optional") styleOptionalPrompt(dialog.element);
            if (["lightningCaster", "gutShot", "counterMage"].includes(spec.presentation)) dialog.element.dataset.mmmPromptTheme = spec.presentation;
            if (control.countdown) {
                timerLine = dialog.element.querySelector("[data-mmm-prompt-timer]");
                if (timerLine) {
                    timerLine.hidden = false;
                    refreshCountdown();
                    countdownTicker ??= setInterval(refreshCountdown, 150);
                }
            }
            if (spec.requiredRadio) {
                if (radioForm !== dialog.element) {
                    radioForm?.removeEventListener("change", radioChanged, true);
                    radioForm = dialog.element;
                    radioForm.addEventListener("change", radioChanged, true);
                }
                updateRadioButtons(radioForm, spec.requiredRadio);
            }
        });
        dialog.submit = response => {
            finish(control.expired() ? {status: "expired"} : {status: "answered", response});
            close();
        };
        control.cancel = () => {
            finish({status: "expired"});
            close();
        };
        Promise.resolve(dialog.render({force: true})).catch(error => {
            console.error("Machinations prompt could not render", error);
            finish({status: "unavailable"});
        });
    });
}

function updateRadioButtons(element, {name, buttons}) {
    let selected = [...element.querySelectorAll("input[type=radio]:checked")].some(input => input.name === name);
    for (let button of element.querySelectorAll("button.form-button, .form-footer button[data-action=confirm]")) {
        if (buttons.includes(button.name)) button.disabled = !selected;
    }
}

function styleOptionalPrompt(element) {
    let list = element?.querySelector(".cpr-dialog .form-group .flex-col");
    if (!list) return;
    element.dataset.mmmMidiDialog = "optional";
    list.classList.add("dialog-buttons", "mmm-reaction-options");
    for (let button of list.querySelectorAll("button.form-button")) {
        button.classList.add("dialog-button");
        button.dataset.button = button.name;
    }
}

function validPoint(point) {
    return Number.isFinite(point?.x) && Number.isFinite(point?.y);
}

async function pickPoint(spec, control) {
    let {sceneId, ...config} = spec.point;
    let onScene = () => !!sceneId && canvas.scene?.id === sceneId;
    if (!onScene()) return {status: "unavailable"};
    if (spec.content) {
        let notice = await showDialog({...spec, buttons: "okCancel", inputs: []}, control);
        if (notice.status !== "answered") return notice;
        if (notice.response?.buttons !== true) return {status: "closed"};
    }
    if (control.expired()) return {status: "expired"};
    if (!onScene()) return {status: "closed"};

    let point = await chrisPremades.Crosshairs.showCrosshairs(config, {show(preview) {
        control.cancel = () => {
            if (!preview.inFlight) return;
            preview.cancelled = true;
            preview.clearHandlers();
        };
        if (control.expired() || !onScene()) control.cancel();
        else control.opened?.();
    }});
    if (control.expired()) return {status: "expired"};
    if (!onScene() || point?.cancelled || !validPoint(point)) return {status: "closed"};
    return {status: "answered", response: {x: point.x, y: point.y}};
}

async function displayPrompt({id, recipient, spec, timeout, countdown, spend}, sender = game.user, opened) {
    if (recipient !== game.user.id || cancelledWindows.delete(id) || openWindows.has(id)) {
        return {status: "unavailable"};
    }
    let deadline = !game.user.isGM && timeout ? Date.now() + timeout : Infinity;
    let cancelled = false;
    let control = {expired: () => cancelled || Date.now() >= deadline, cancel: () => {}};
    if (opened) control.opened = () => {
        delete control.opened;
        try { opened(); }
        catch (error) { console.warn("Machinations could not report an open prompt", error); }
    };
    let cancel = () => {
        cancelled = true;
        control.cancel();
    };
    let early = earlyCountdowns.get(id);
    earlyCountdowns.delete(id);
    if (countdown && early?.host === countdown.host && early.revision > countdown.revision) countdown = early;
    let window = {cancel, countdown, senderId: sender.id};
    if (countdown) control.countdown = () => window.countdown;
    openWindows.set(id, window);
    let timer = Number.isFinite(deadline) ? setTimeout(cancel, timeout) : undefined;
    try {
        let cast = spend?.activityUuid ? game.modules.get(moduleId).api.reactionCasts.prepareCast(spec, spend, sender) : undefined;
        if (cast === false) return {status: "unavailable"};
        let choice = spend && !cast && spendButton(spec, spend, sender);
        let display = spec.spellBrowser ? showSpellBrowser : spec.point ? pickPoint : showDialog;
        let reply = await display(spec, control);
        if (reply.status === "answered" && !control.expired()) {
            let approved = cast?.(reply.response);
            if (approved || (choice && reply.response?.buttons === choice))
                reply.proof = allowSpend(sender, spend, approved);
        }
        return reply;
    } finally {
        clearTimeout(timer);
        openWindows.delete(id);
    }
}

async function deliverPrompt(payload, pending) {
    let {id, recipient, spec} = payload;
    let opened = pending && (() => pending.show(game.users.get(recipient)));
    try {
        if (recipient === game.user.id) {
            return await displayPrompt({...payload, id: recipient + ":" + id, spec: localPrompt(spec)}, game.user, opened);
        }
        if (opened) pendingDisplays.set(id, {userId: recipient, opened});
        let {content, ...fields} = spec;
        return await requestUser(recipient, "displayPrompt", {...payload, reportOpen: !!opened,
            spec: {...fields, parts: promptParts(content)}});
    } catch (error) {
        if (spec.spellBrowser && recipient !== game.user.id) requestClose(recipient, id);
        if (game.users.get(recipient)?.active) console.warn("Machinations prompt recipient unavailable", error);
        return {status: "unavailable"};
    }
}

function publishCountdown(recipient, id, state) {
    if (recipient === game.user.id) return updatePromptCountdown(recipient + ":" + id, state);
    try { notifyUser(recipient, "promptCountdown", {id, state}); }
    catch (error) { console.warn("Machinations countdown update failed", error); }
}

function requestClose(recipient, id) {
    if (recipient === game.user.id) return closePrompt(recipient + ":" + id);
    if (game.users.get(recipient)?.active) {
        try { return notifyUser(recipient, "closePrompt", id); }
        catch (error) { console.warn("Machinations could not close the remote prompt", error); }
    }
    reconnectClosures.set(id, recipient);
    limitQueue(reconnectClosures);
}

async function sendPrompt(recipient, spec, {timeout, signal, onTimer, spend, pending}) {
    if (signal?.aborted) return {status: "cancelled"};
    let id = foundry.utils.randomID();
    let payload = {id, recipient, spec, spend};
    let deadline = timeout ? Date.now() + timeout : Infinity;
    let timer, countdown, abort;
    try {
        if (!timeout && !signal) return await deliverPrompt(payload, pending);
        let interruption = new Promise(resolve => {
            let expire = () => resolve({status: "expired"});
            if (timeout && onTimer) {
                countdown = hostCountdown(timeout, expire, state => publishCountdown(recipient, id, state));
                payload.countdown = countdown.state();
            } else if (timeout) {
                payload.timeout = timeout;
                timer = setTimeout(expire, timeout);
            }
            if (signal) {
                abort = () => resolve({status: "cancelled"});
                signal.addEventListener("abort", abort, {once: true});
            }
        });
        if (countdown) onTimer(countdown.control);
        if (signal?.aborted) return {status: "cancelled"};
        let reply = await Promise.race([deliverPrompt(payload, pending), interruption]);
        let expired = countdown ? countdown.expired() : Date.now() >= deadline;
        let settled = reply?.status === "answered" || reply?.status === "closed";
        if (signal?.aborted || (timeout && (expired || !settled))) {
            requestClose(recipient, id);
            return {status: signal?.aborted ? "cancelled" : "expired"};
        }
        return reply;
    } finally {
        clearTimeout(timer);
        countdown?.stop();
        if (abort) signal.removeEventListener("abort", abort);
        pendingDisplays.delete(id);
        if (countdown) onTimer(null);
    }
}

function withFallbackButton(inputs = [], button) {
    let last = inputs.at(-1);
    if (last?.[0] !== "button") return [...inputs, ["button", [button], {displayAsRows: true}]];
    let [type, choices, options] = last;
    return [...inputs.slice(0, -1), [type, [...choices, button], options]];
}

export async function ask(session, spec, options = {}) {
    if (options.spend) options.spend.proof = undefined;
    if (options.signal?.aborted || !session.valid()) return null;
    let mode = options.rollMode ?? session.rollMode;
    let announce = !options.notice && (options.pendingDecision || !game.users.get(session.userId)?.isGM || session.fallback);
    let pending = announce && !["blindroll", "gmroll", "selfroll"].includes(mode) ? options.pendingDecision ?? pendingDecision() : null;
    try {
        let reply = await askDecision(session, spec, options, pending);
        if (reply?.status !== "answered" || options.signal?.aborted || !session.valid()) return null;
        if (spec.point && !validPoint(reply.response)) return null;
        if (options.spend) options.spend.proof = reply.proof;
        return reply.response ?? null;
    } finally {
        if (!options.pendingDecision) pending?.close();
    }
}

async function askDecision(session, spec, {
    notice = false, timeoutMultiplier = 1, fallbackButton, fallbackMessage, signal, onFallback, onTimer, spend
}, pending) {
    let recipient = game.users.get(session.userId);
    if (recipient?.active && !session.fallback) {
        let timeout = recipient.isGM || spec.spellBrowser ? undefined : playerTimeout(timeoutMultiplier);
        let reply = await sendPrompt(recipient.id, spec, {timeout, signal, onTimer, spend, pending});
        if (recipient.isGM || notice || reply?.status === "answered" || reply?.status === "closed") return reply;
    }
    if (notice || signal?.aborted || !session.valid()) return null;
    let gm = game.users.activeGM;
    if (!gm?.active) {
        ui.notifications.warn("Machinations needs an active GM to answer this prompt.");
        return null;
    }
    session.ownerName ??= recipient?.name ?? session.actorName;
    session.userId = gm.id;
    session.fallback = true;
    onFallback?.();
    let fallbackSpec = {...spec,
        title: "GM Fallback | " + spec.title,
        content: gmBanner(session.actorName, session.ownerName, fallbackMessage) + (spec.content ?? "")
    };
    if (fallbackButton) fallbackSpec.inputs = withFallbackButton(spec.inputs, fallbackButton);
    return sendPrompt(gm.id, fallbackSpec, {signal, spend, pending});
}

function buttonFields(choices) {
    return [["button", choices.map(([label, name, options]) => ({label, name, options})), {displayAsRows: true}]];
}

export async function buttons(session, title, content, choices, {presentation, reaction, ...options} = {}) {
    let result = await ask(session, {title, content, inputs: buttonFields(choices), presentation, reaction}, options);
    return result?.buttons;
}

Hooks.once("ready", () => {
    let mod = game.modules.get(moduleId);
    mod.api = {...mod.api, prompts: {promptSession, ask, buttons, pendingDecision, promptContent}};
    warnCompendiumSetup();
});

function validId(id) {
    return typeof id === "string" && /^[a-zA-Z0-9]{1,64}$/.test(id);
}

function validCountdown(state, sender) {
    return state?.host === sender.id && Number.isSafeInteger(state.revision) && Number.isFinite(state.deadline) &&
        (state.frozen === null || Number.isFinite(state.frozen));
}

registerRequest("displayPrompt", (sender, payload) => {
    if (!validId(payload?.id) || payload.recipient !== game.user.id ||
        (payload.countdown && !validCountdown(payload.countdown, sender)) ||
        [...openWindows.values()].filter(window => window.senderId === sender.id).length >= 8) return {status: "unavailable"};
    let spec = receivedPrompt(payload.spec, sender, !!payload.countdown);
    let opened = payload.reportOpen === true ? () => notifyUser(sender.id, "promptOpened", payload.id) : undefined;
    return displayPrompt({...payload, id: sender.id + ":" + payload.id, spec}, sender, opened);
});
registerNotice("promptOpened", (sender, id) => {
    let entry = pendingDisplays.get(id);
    if (!entry || entry.userId !== sender.id) return;
    pendingDisplays.delete(id);
    entry.opened();
});
registerNotice("closePrompt", (sender, id) => {
    if (validId(id)) closePrompt(sender.id + ":" + id);
});
registerNotice("promptCountdown", (sender, data) => {
    let {id, state} = data ?? {};
    if (validId(id) && validCountdown(state, sender)) updatePromptCountdown(sender.id + ":" + id, state);
});
Hooks.on("userConnected", (user, active) => {
    if (active) {
        for (let [id, recipient] of reconnectClosures) {
            if (recipient !== user.id) continue;
            reconnectClosures.delete(id);
            requestClose(recipient, id);
        }
        return;
    }
    for (let entry of openWindows.values()) if (entry.senderId === user.id) entry.cancel();
});
