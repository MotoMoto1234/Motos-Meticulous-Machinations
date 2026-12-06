export async function restoreLights(lights, update) {
    for (let light of lights ?? []) {
        let token = await fromUuid(light.uuid);
        if (!token) continue;
        let restore = light.fields.filter((f) => token.light[f.key] === f.after);
        if (restore.length)
            await update(token, Object.fromEntries(restore.map((f) => ["light." + f.key, f.before])));
    }
}
