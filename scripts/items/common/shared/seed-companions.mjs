export function prepareSeedMount(r, config) {
    if (r.special === "seedMount") {
        config.actorUpdates["system.abilities.int.value"] = 14;
        config.actorUpdates["system.traits.languages.value"] = ["common"];
        config.actorUpdates["system.traits.languages.custom"] = "Umbral";
    }
}
