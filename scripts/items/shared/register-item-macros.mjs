let definitions = [];
let registered = false;
let identifiers = new Set();

export function registerItemMacros(definition) {
    if (identifiers.has(definition.identifier)) throw new Error("Duplicate MMM macro " + definition.identifier);
    identifiers.add(definition.identifier);
    for (let rules of ["legacy", "modern"]) definitions.push({...definition, rules});
}

export function hasRegisteredItemMacros(doc) {
    let flags = doc?.flags?.["chris-premades"]?.macros ?? {};
    return Object.values(flags).some(group => (Array.isArray(group) ? group : Object.values(group).flat())
        .some(identifier => identifiers.has(identifier)));
}

export function register() {
    let api = globalThis.chrisPremades?.utils?.macroUtils;
    if (registered || !api?.registerMacros) return;
    api.registerMacros(definitions);
    registered = true;
}

Hooks.once("cprReady", register);
Hooks.once("ready", register);

export function registerEffectEnd(identifier, name, end) {
    let ended = new WeakSet();
    async function deleted({trigger: {entity}}) {
        if (ended.has(entity)) return;
        ended.add(entity);
        await end(entity);
    }
    registerItemMacros({identifier, name, effect: [{pass: "deleted", priority: 50, macro: deleted}]});
    return {effect: [identifier]};
}
