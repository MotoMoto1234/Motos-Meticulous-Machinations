export function localMediaPath(path, extensions) {
    if (typeof path !== "string" || path.length > 1024) return;
    try {
        let decoded = decodeURIComponent(path);
        if (!/^[\p{L}\p{N} _./()'-]+$/u.test(decoded) || decoded.startsWith("/") ||
            decoded.split("/").some(part => !part || part === "." || part === "..")) return;
        if (extensions.includes(decoded.split(".").pop().toLowerCase()))
            return decoded.split("/").map(part => encodeURIComponent(part).replaceAll("'", "%27")).join("/");
    } catch {return;}
}
