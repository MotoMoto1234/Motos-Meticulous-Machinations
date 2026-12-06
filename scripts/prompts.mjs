import {notifyUser, registerNotice, registerRequest, requestUser} from "./user-requests.mjs";
import {promptParts, receivedPrompt} from "./prompt-data.mjs";
import {allowSpend, spendButton} from "./spend-permissions.mjs";

const moduleId = "motos-meticulous-machinations";
const pendingPlayers = new Map();
const openWindows = new Map();
const cancelledWindows = new Set();
const earlyCountdowns = new Map();
const reconnectClosures = new Map();

function playerTimeout(multiplier) {
    const seconds = Number(MidiQOL.configSettings().reactionTimeout);
    const scale = Number.isFinite(multiplier) && multiplier > 0 ? multiplier : 1;
    return (Number.isFinite(seconds) && seconds > 0 ? seconds : 30) * 1000 * scale;
}

export function promptSession(actor, valid = () => true) {
    const userId = chrisPremades.utils.socketUtils.firstOwner(actor, true);
    return {userId, actorName: actor.name, valid, fallback: false};
}

function closePrompt(id) {
    earlyCountdowns.delete(id);
    if (openWindows.has(id)) {
        openWindows.get(id).cancel();
    } else {
        // A cancellation can arrive before the matching display request.
        cancelledWindows.add(id);
        if (cancelledWindows.size > 256) cancelledWindows.delete(cancelledWindows.values().next().value);
    }
}

function serverNow() {
    return game.time?.serverTime ?? Date.now();
}

function countdownLabel(milliseconds) {
    const seconds = Math.ceil(Math.max(0, milliseconds) / 1000);
    return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, "0")}`;
}

function updatePromptCountdown(id, state) {
    if (!state || cancelledWindows.has(id)) return;
    const window = openWindows.get(id);
    const current = window ? window.countdown : earlyCountdowns.get(id);
    if ((window && !current) || (current && (state.host !== current.host || state.revision <= current.revision))) return;
    if (window) window.countdown = state;
    else {
        earlyCountdowns.set(id, state);
        if (earlyCountdowns.size > 256) earlyCountdowns.delete(earlyCountdowns.keys().next().value);
    }
}

function hostCountdown(timeout, expire, publish) {
    let deadline = Date.now() + timeout;
    let frozen = null;
    let revision = 0;
    let stopped = false;
    let timer = setTimeout(expire, timeout);
    const remaining = () => frozen ?? Math.max(0, deadline - Date.now());
    const state = () => ({host: game.user.id, revision, deadline: serverNow() + remaining(), frozen});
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
                const left = remaining();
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
    const escape = foundry.utils.escapeHTML;
    return `<aside role="note" style="margin:0 0 12px;padding:12px;border:2px solid #e6b35a;border-radius:8px;background:#3b2813;color:#fff0cf;overflow-wrap:anywhere"><strong>GM FALLBACK</strong><br>${escape(ownerName)} did not respond. Decide for <strong>${escape(actorName)}</strong>. ${escape(message)}</aside>`;
}

function showDialog(spec, control) {
    const dialog = new chrisPremades.DialogApp([
        spec.title, spec.content, spec.inputs, spec.buttons, {width: 470}
    ]);
    return new Promise(resolve => {
        let finished = false;
        let radioForm;
        let timerLine, countdownTicker;
        const refreshCountdown = () => {
            const state = control.countdown?.();
            if (!timerLine || !state) return;
            const text = state.frozen === null ? `Time left · ${countdownLabel(state.deadline - serverNow())}`
                : `Timer paused · ${countdownLabel(state.frozen)}`;
            if (timerLine.textContent !== text) timerLine.textContent = text;
        };
        const radioChanged = event => {
            const {target} = event;
            if (target.type !== "radio" || target.name !== spec.requiredRadio.name) return;
            // CPR re-renders the whole window on change. Submission reads the live form instead.
            event.stopImmediatePropagation();
            updateRadioButtons(radioForm, spec.requiredRadio);
        };
        const finish = response => {
            if (finished) return;
            finished = true;
            clearInterval(countdownTicker);
            resolve(response);
        };
        const close = () => Promise.resolve(dialog.close()).catch(console.error);
        dialog.addEventListener("close", () => {
            radioForm?.removeEventListener("change", radioChanged, true);
            finish({status: "closed"});
        }, {once: true});
        dialog.addEventListener("render", () => {
            if (finished) {
                close();
                return;
            }
            if (spec.presentation === "optional") styleOptionalPrompt(dialog.element);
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
    const selected = [...element.querySelectorAll('input[type="radio"]:checked')].some(input => input.name === name);
    for (const button of element.querySelectorAll("button.form-button")) {
        if (buttons.includes(button.name)) button.disabled = !selected;
    }
}

function styleOptionalPrompt(element) {
    const list = element?.querySelector(".cpr-dialog .form-group .flex-col");
    if (!list) return;
    element.dataset.mmmMidiDialog = "optional";
    list.classList.add("dialog-buttons", "mmm-reaction-options");
    for (const button of list.querySelectorAll("button.form-button")) {
        button.classList.add("dialog-button");
        button.dataset.button = button.name;
    }
}

async function pickPoint(spec, control) {
    if (canvas.scene?.id !== spec.point.sceneId) return {status: "unavailable"};
    if (spec.content) {
        const notice = await showDialog({...spec, buttons: "okCancel", inputs: []}, control);
        if (notice.status !== "answered" || !notice.response?.buttons) return notice;
    }
    if (control.expired()) return {status: "expired"};
    const {sceneId, ...config} = spec.point;
    const point = await chrisPremades.Crosshairs.showCrosshairs(config, {show(preview) {
        control.cancel = () => {
            if (!preview.inFlight) return;
            preview.cancelled = true;
            preview.clearHandlers();
        };
        if (control.expired()) control.cancel();
    }});
    if (control.expired()) return {status: "expired"};
    return point.cancelled ? {status: "closed"} : {status: "answered", response: {x: point.x, y: point.y}};
}

async function displayPrompt({id, recipient, spec, timeout, countdown, spend}, sender = game.user) {
    if (recipient !== game.user.id || cancelledWindows.delete(id) || openWindows.has(id)) {
        return {status: "unavailable"};
    }
    const deadline = !game.user.isGM && timeout ? Date.now() + timeout : Infinity;
    let cancelled = false;
    const control = {expired: () => cancelled || Date.now() >= deadline, cancel: () => {}};
    const cancel = () => {
        cancelled = true;
        control.cancel();
    };
    const early = earlyCountdowns.get(id);
    earlyCountdowns.delete(id);
    if (countdown && early?.host === countdown.host && early.revision > countdown.revision) countdown = early;
    const window = {cancel, countdown, senderId: sender.id};
    if (countdown) control.countdown = () => window.countdown;
    openWindows.set(id, window);
    const timer = Number.isFinite(deadline) ? setTimeout(cancel, timeout) : undefined;
    try {
        let choice = spend && spendButton(spec, spend, sender);
        let reply = await (spec.point ? pickPoint(spec, control) : showDialog(spec, control));
        if (choice && reply.status === "answered" && reply.response?.buttons === choice && !control.expired())
            reply.proof = allowSpend(sender, spend);
        return reply;
    } finally {
        clearTimeout(timer);
        openWindows.delete(id);
    }
}

function sendPrompt(userId, spec, timeout, signal, onTimer, spend) {
    if (signal?.aborted) return Promise.resolve({status: "cancelled"});
    const id = foundry.utils.randomID();
    const managed = !!(timeout && onTimer);
    const payload = {id, recipient: userId, spec, timeout: managed ? undefined : timeout, spend};
    const local = userId === game.user.id;
    const answer = () => {
        if (local) return displayPrompt({...payload, id: game.user.id + ":" + id});
        let {content, ...fields} = spec;
        return requestUser(userId, "displayPrompt", {...payload, spec: {...fields, parts: promptParts(content)}});
    };
    const result = Promise.resolve().then(answer).catch(error => {
        console.warn("Machinations prompt recipient unavailable", error);
        return {status: "unavailable"};
    });
    if (!timeout && !signal) return result;
    const deadline = timeout ? Date.now() + timeout : Infinity;
    let timer, abort, countdown;
    const watchdog = new Promise(resolve => {
        if (timeout) {
            const abandon = () => resolve({status: "expired"});
            pendingPlayers.set(id, {userId, abandon});
            if (managed) {
                // The host owns expiration so the recipient cannot time out while a pause is in transit.
                countdown = hostCountdown(timeout, abandon, state => {
                    if (local) updatePromptCountdown(game.user.id + ":" + id, state);
                    else Promise.resolve().then(() => notifyUser(userId, "promptCountdown", {id, state}))
                        .catch(error => console.warn("Machinations countdown update failed", error));
                });
                payload.countdown = countdown.state();
            } else timer = setTimeout(abandon, timeout);
        }
        if (signal) {
            abort = () => resolve({status: "cancelled"});
            signal.addEventListener("abort", abort, {once: true});
        }
    });
    if (countdown) onTimer(countdown.control);
    return Promise.race([result, watchdog]).then(reply => {
        const expired = countdown ? countdown.expired() : Date.now() >= deadline;
        if (signal?.aborted || (timeout && (expired || !["answered", "closed"].includes(reply?.status)))) {
            if (local) closePrompt(game.user.id + ":" + id);
            else requestClose(userId, id);
            return {status: signal?.aborted ? "cancelled" : "expired"};
        }
        return reply;
    }).finally(() => {
        clearTimeout(timer);
        if (countdown) {
            countdown.stop();
            onTimer(null);
        }
        if (abort) signal.removeEventListener("abort", abort);
        pendingPlayers.delete(id);
    });
}

function requestClose(userId, id) {
    const enqueue = () => {
        reconnectClosures.set(id, userId);
        if (reconnectClosures.size > 256) reconnectClosures.delete(reconnectClosures.keys().next().value);
    };
    if (!game.users.get(userId)?.active) {
        enqueue();
        return;
    }
    Promise.resolve().then(() => notifyUser(userId, "closePrompt", id)).catch(enqueue);
}

function withFallbackButton(inputs = [], button) {
    const last = inputs.at(-1);
    if (last?.[0] !== "button") return [...inputs, ["button", [button], {displayAsRows: true}]];
    const [type, choices, options] = last;
    return [...inputs.slice(0, -1), [type, [...choices, button], options]];
}

export async function ask(session, spec, {
    notice = false, timeoutMultiplier = 1, fallbackButton, fallbackMessage, signal, onFallback, onTimer, spend
} = {}) {
    if (signal?.aborted || !session.valid()) return null;
    let recipient = game.users.get(session.userId);
    let reply;
    if (recipient?.active && !session.fallback) {
        reply = await sendPrompt(recipient.id, spec, recipient.isGM ? undefined : playerTimeout(timeoutMultiplier), signal, onTimer, spend);
        if (signal?.aborted) return null;
        if (reply?.status === "answered" || reply?.status === "closed" || recipient.isGM || notice) {
            if (spend) spend.proof = reply?.proof;
            return session.valid() ? reply?.response ?? null : null;
        }
    }
    if (notice || !session.valid()) return null;
    const gm = game.users.activeGM;
    if (!gm?.active) {
        ui.notifications.warn("Machinations needs an active GM to answer the timed-out prompt.");
        return null;
    }
    session.ownerName ??= recipient?.name ?? session.actorName;
    session.userId = gm.id;
    session.fallback = true;
    onFallback?.();
    const fallbackSpec = {...spec,
        title: "GM Fallback | " + spec.title,
        content: gmBanner(session.actorName, session.ownerName, fallbackMessage) + (spec.content ?? "")
    };
    if (fallbackButton) fallbackSpec.inputs = withFallbackButton(spec.inputs, fallbackButton);
    const result = await sendPrompt(gm.id, fallbackSpec, undefined, signal, undefined, spend);
    if (spend) spend.proof = result?.proof;
    return !signal?.aborted && session.valid() ? result?.response ?? null : null;
}

function buttonFields(choices) {
    return [["button", choices.map(([label, name, options]) => ({label, name, options})), {displayAsRows: true}]];
}

export async function buttons(session, title, content, choices, {presentation, ...options} = {}) {
    const result = await ask(session, {title, content, inputs: buttonFields(choices), presentation}, options);
    return result?.buttons;
}

Hooks.once("ready", () => {
    const mod = game.modules.get(moduleId);
    mod.api = {...mod.api, prompts: {promptSession, ask, buttons}};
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
    return displayPrompt({...payload, id: sender.id + ":" + payload.id, spec}, sender);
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
        for (const [id, recipient] of reconnectClosures) {
            if (recipient !== user.id) continue;
            reconnectClosures.delete(id);
            requestClose(recipient, id);
        }
        return;
    }
    for (let entry of openWindows.values()) if (entry.senderId === user.id) entry.cancel();
    for (const request of pendingPlayers.values()) {
        if (request.userId === user.id) request.abandon();
    }
});
