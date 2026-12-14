let noticeModule = "motos-meticulous-machinations";
let soundSetting = "pendingDialogSound";

function noticeSoundPath(path) {
    if (typeof path !== "string" || !path) return null;
    try {
        let remote = /^(?:https?:)?\/\//i.test(path);
        let url = remote ? new URL(path, document.baseURI) : null;
        let extension = /\.(\w+)$/.exec(url?.pathname ?? path)?.[1].toLowerCase();
        if (!extension || !Object.hasOwn(CONST.AUDIO_FILE_EXTENSIONS, extension)) return null;
        if (url) return url.hash && !url.search ? null : url.href;
        if (path.length > 1024) return null;
        let parts = path.split("/").map(decodeURIComponent);
        if (parts.some(part => !part || part === "." || part === ".." || /[\\/:%?#\x00-\x1f\x7f]/.test(part))) return null;
        return parts.map(encodeURIComponent).join("/");
    } catch {
        return null;
    }
}

Hooks.once("init", () => {
    game.settings.register(noticeModule, soundSetting, {
        name: "Pending Dialog Sound",
        hint: "Play a sound once for everyone when a pending decision appears in chat. Choose a local audio file or enter an audio URL. Leave blank for silence.",
        scope: "world", config: true, default: "",
        type: new foundry.data.fields.FilePathField({
            categories: ["AUDIO"], required: true, nullable: false, blank: true, initial: "",
            validate: path => Boolean(noticeSoundPath(path)),
            validationError: "Choose a Foundry audio file or a supported audio URL."
        })
    });
});

function noticeContent(user) {
    let name = foundry.utils.escapeHTML(user.name).replaceAll("[", "&#91;").replaceAll("@", "&#64;");
    return `<p>Waiting for a response from <strong>${name}</strong>.</p>`;
}

export function pendingDecision() {
    let messageId;
    let recipient;
    let closed = false;
    let operations = Promise.resolve();

    function enqueue(change) {
        operations = operations.then(change).catch(error => console.warn("Machinations pending chat notice", error));
    }

    return {
        show(user) {
            if (closed || recipient === user.id) return;
            recipient = user.id;
            enqueue(async () => {
                if (closed || recipient !== user.id) return;
                let content = noticeContent(user);
                if (messageId) return game.messages.get(messageId)?.update({content, sound: null});
                let message = await ChatMessage.create({
                    content,
                    sound: noticeSoundPath(game.settings.get(noticeModule, soundSetting)),
                    speaker: {alias: "Machinations"},
                    flags: {[noticeModule]: {pendingDecision: true}}
                });
                messageId = message?.id;
            });
        },
        close() {
            if (closed) return;
            closed = true;
            enqueue(() => messageId && game.messages.get(messageId)?.delete());
        }
    };
}

function clearDisconnectedNotices(userId) {
    if (game.user.id !== game.users.activeGM?.id) return;
    let stale = game.messages.filter(message => message.getFlag(noticeModule, "pendingDecision") === true &&
        (userId ? message.author?.id === userId : !message.author?.active));
    if (stale.length) ChatMessage.deleteDocuments(stale.map(message => message.id))
        .catch(error => console.warn("Machinations could not clear disconnected prompt notices", error));
}

Hooks.once("ready", () => clearDisconnectedNotices());
Hooks.on("userConnected", (user, active) => { if (!active) clearDisconnectedNotices(user.id); });
