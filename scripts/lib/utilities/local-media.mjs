let audioExtensions = new Set(["mp3", "wav", "ogg", "opus", "webm", "flac", "m4a", "aac"]);
let imageExtensions = new Set(["png", "webp", "jpg", "jpeg", "gif", "svg", "avif"]);

function localMediaPath(path, acceptsExtension) {
    if (typeof path !== "string" || !path || path.length > 1024) return;
    let parts;
    try {
        parts = path.split("/").map(decodeURIComponent);
    } catch {
        return;
    }
    if (parts.some(part => part === "." || part === ".." || !/^[\p{L}\p{N} _.()'-]+$/u.test(part))) return;
    let file = parts.at(-1);
    let dot = file.lastIndexOf(".");
    if (dot < 1 || !acceptsExtension(file.slice(dot + 1).toLowerCase())) return;
    return parts.map(part => encodeURIComponent(part).replaceAll("'", "%27")).join("/");
}

function mediaSource(value, acceptsExtension) {
    if (typeof value !== "string") return;
    let path = value.trim();
    if (!/^(?:https?:)?\/\//i.test(path)) return localMediaPath(path, acceptsExtension);
    try {
        let url = new URL(path, globalThis.document?.baseURI);
        if (!["http:", "https:"].includes(url.protocol)) return;
        return url.href;
    } catch {
        return;
    }
}

export function audioSource(path) {
    return mediaSource(path, ext => audioExtensions.has(ext));
}

export function imageSource(path) {
    return mediaSource(path, ext => imageExtensions.has(ext));
}

export function localImagePath(path) {
    return localMediaPath(path, ext => imageExtensions.has(ext));
}

export function animationSource(value) {
    if (typeof value !== "string") return;
    let path = value.trim();
    if (!path) return;
    if (/^[\p{L}\p{N}_() -]+(?:\.[\p{L}\p{N}_() -]+)*(?:\[\d+\])?$/u.test(path)) {
        let key = path.replace(/\[\d+\]$/, "");
        let entry = globalThis.Sequencer?.Database?.entryExists(key);
        if (entry === true || entry === key || (entry && entry.startsWith(key + "."))) return path;
    }
    return mediaSource(path, ext =>
        Object.hasOwn(CONST.IMAGE_FILE_EXTENSIONS, ext) || Object.hasOwn(CONST.VIDEO_FILE_EXTENSIONS, ext));
}
