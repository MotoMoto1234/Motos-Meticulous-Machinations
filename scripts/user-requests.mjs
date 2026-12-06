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

export function requestUser(userId, name, data, destination) {
    let user = game.users.get(userId);
    if (!user?.active) return Promise.reject(new Error("Recipient is offline"));
    if (userId === game.user.id && (!destination || destination === clientId))
        return Promise.resolve(handlers.get(name)(game.user, data));
    let id = foundry.utils.randomID();
    return new Promise((resolve, reject) => {
        let timer = setTimeout(() => {
            pending.delete(id);
            reject(new Error("Recipient did not answer the MMM connection request"));
        }, 10000);
        pending.set(id, {userId, name, data, resolve, reject, timer});
        try {send(userId, {id, name, connect: true, destination});}
        catch (error) {clearTimeout(timer); pending.delete(id); reject(error);}
    });
}

Hooks.once("ready", () => {
    clientId = foundry.utils.randomID();
    game.socket.on(channel, async (message, senderId) => {
        let packet = message?.mmmRequest;
        let sender = game.users.get(senderId);
        if (!packet || !sender || typeof packet.id !== "string" || packet.id.length > 64) return;
        if (packet.notice) {
            notifications.get(packet.notice)?.(sender, packet.data);
            return;
        }
        if (packet.connect === true) {
            if ((!packet.destination || packet.destination === clientId) && handlers.has(packet.name))
                send(senderId, {id: packet.id, ready: clientId});
            return;
        }
        if (typeof packet.ready === "string") {
            let entry = pending.get(packet.id);
            if (entry?.userId !== senderId || entry.clientId) return;
            entry.clientId = packet.ready;
            clearTimeout(entry.timer);
            send(senderId, {id: packet.id, name: entry.name, data: entry.data, clientId: entry.clientId});
            return;
        }
        if (packet.reply === true) {
            let entry = pending.get(packet.id);
            if (entry?.userId !== senderId || !entry.clientId) return;
            pending.delete(packet.id);
            if (packet.failed) entry.reject(new Error("Remote MMM request failed"));
            else entry.resolve(packet.value);
            return;
        }
        let handler = handlers.get(packet.name);
        if (!handler || packet.clientId !== clientId) return;
        try {
            let value = await handler(sender, packet.data);
            send(senderId, {id: packet.id, reply: true, value});
        } catch (error) {
            console.warn("MMM request failed", packet.name, error);
            send(senderId, {id: packet.id, reply: true, failed: true});
        }
    });
    game.socket.on("disconnect", () => {
        for (let entry of pending.values()) {
            clearTimeout(entry.timer);
            entry.reject(new Error("Lost connection to Foundry"));
        }
        pending.clear();
    });
});

Hooks.on("userConnected", (user, active) => {
    if (active) return;
    for (let [id, entry] of pending) {
        if (entry.userId !== user.id) continue;
        clearTimeout(entry.timer);
        pending.delete(id);
        entry.reject(new Error("Recipient disconnected"));
    }
});
