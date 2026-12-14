let channel = "module.motos-meticulous-machinations";
let handlers = new Map();
let notifications = new Map();
let pending = new Map();
let clientId;

export function registerRequest(name, handler) {
    handlers.set(name, handler);
}

export function registerNotice(name, handler) {
    notifications.set(name, handler);
}

export function notifyUser(userId, name, data) {
    if (!game.users.get(userId)?.active) throw new Error("Recipient is offline");
    send(userId, {id: foundry.utils.randomID(), notice: name, data});
}

export function currentClientId() {
    return clientId;
}

function send(userId, packet) {
    game.socket.emit(channel, {mmmRequest: packet}, {recipients: [userId]});
}

function finish(id, result) {
    let entry = pending.get(id);
    if (!entry) return;
    pending.delete(id);
    clearTimeout(entry.timer);
    if ("error" in result) entry.reject(result.error);
    else entry.resolve(result.value);
}

function sendPending(userId, packet) {
    try {
        if (game.socket.connected === false) throw new Error("Lost connection to Foundry");
        send(userId, packet);
    } catch (error) {
        finish(packet.id, {error});
    }
}

function respond(userId, packet) {
    try {
        send(userId, packet);
    } catch (error) {
        console.warn("MMM could not send a request response", error);
    }
}

export async function requestUser(userId, name, data, destination) {
    if (!game.users.get(userId)?.active) throw new Error("Recipient is offline");
    if (userId === game.user.id && (!destination || destination === clientId)) {
        let handler = handlers.get(name);
        if (!handler) throw new Error("Unknown MMM request: " + name);
        return handler(game.user, data);
    }
    let id = foundry.utils.randomID();
    return new Promise((resolve, reject) => {
        let timer = setTimeout(() => {
            finish(id, {error: new Error("Recipient did not answer the MMM connection request")});
        }, 10000);
        pending.set(id, {userId, name, data, destination, resolve, reject, timer});
        sendPending(userId, {id, name, connect: true, destination});
    });
}

Hooks.once("ready", () => {
    clientId = foundry.utils.randomID();
    game.socket.on(channel, async (message, senderId) => {
        let packet = message?.mmmRequest;
        let sender = game.users.get(senderId);
        if (!packet || !sender || typeof packet.id !== "string" || !packet.id || packet.id.length > 64) return;
        if (packet.notice) {
            notifications.get(packet.notice)?.(sender, packet.data);
            return;
        }
        if (packet.connect === true) {
            if ((!packet.destination || packet.destination === clientId) && handlers.has(packet.name))
                respond(senderId, {id: packet.id, ready: clientId});
            return;
        }
        if (typeof packet.ready === "string") {
            let entry = pending.get(packet.id);
            if (!entry || entry.userId !== senderId || entry.clientId || !packet.ready || packet.ready.length > 64) return;
            if (entry.destination && entry.destination !== packet.ready) return;
            entry.clientId = packet.ready;
            clearTimeout(entry.timer);
            sendPending(senderId, {id: packet.id, name: entry.name, data: entry.data, clientId: entry.clientId});
            return;
        }
        if (packet.reply === true) {
            let entry = pending.get(packet.id);
            if (!entry || entry.userId !== senderId || !entry.clientId || entry.clientId !== packet.clientId) return;
            finish(packet.id, packet.failed ? {error: new Error("Remote MMM request failed")} : {value: packet.value});
            return;
        }
        let handler = handlers.get(packet.name);
        if (!handler || packet.clientId !== clientId) return;
        try {
            let value = await handler(sender, packet.data);
            send(senderId, {id: packet.id, reply: true, clientId, value});
        } catch (error) {
            console.warn("MMM request failed", packet.name, error);
            respond(senderId, {id: packet.id, reply: true, clientId, failed: true});
        }
    });
    game.socket.on("disconnect", () => {
        for (let id of pending.keys()) finish(id, {error: new Error("Lost connection to Foundry")});
    });
});

Hooks.on("userConnected", (user, active) => {
    if (active) return;
    for (let [id, entry] of pending) {
        if (entry.userId === user.id) finish(id, {error: new Error("Recipient disconnected")});
    }
});
