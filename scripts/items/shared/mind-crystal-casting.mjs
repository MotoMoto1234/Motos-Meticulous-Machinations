import {buttons, promptSession} from "../../lib/utilities/prompts.mjs?mmm=4f20b322f76d35425579";

let resolving = new Set();

export async function castWithCrystal(workflow, route, changeActivity) {
    if (workflow.aborted) return;
    let crystal = workflow.actor.items.get(workflow.item.id);
    if (!crystal || crystal.system.quantity < 1) return;
    let {actorUtils, dialogUtils} = chrisPremades.utils;
    let eligible = spell => spell.system.activities.filter(a => a.activation.type === "action" && Number(a.activation.value ?? 1) === 1 && !a.midiProperties?.automationOnly);
    let spells = actorUtils.getCastableSpells(workflow.actor).filter(spell => eligible(spell).length);
    if (!spells.length) { ui.notifications.warn("No castable one-action spell is available."); return; }
    let spell = await dialogUtils.selectDocumentDialog(crystal.name,
        "Choose a one-action spell. Use one crystal and no Metamagic on this casting.", spells,
        {showSpellLevel: true, sortAlphabetical: true, addNoneDocument: true});
    if (!spell) return;
    let options = eligible(spell);
    let id = options.length === 1 ? options[0].id : await buttons(promptSession(workflow.actor), crystal.name, "Choose the spell activity.", options.map(a => [a.name, a.id]));
    if (!options.some(a => a.id === id)) return;
    let copy = spell.clone({}, {keepId: true});
    let existing = copy.flags["chris-premades"]?.macros?.midi?.item ?? [];
    copy.updateSource({"flags.chris-premades.macros.midi.item": [...new Set([...existing, route])],
        "flags.motos-meticulous-machinations.mindCrystal": {id: crystal.id, route}, ...changeActivity(id)});
    await MidiQOL.completeActivityUse(copy.system.activities.get(id), {
        consume: {resources: true, spellSlot: true}, consumeUsage: true,
        midiOptions: {targetUuids: [...game.user.targets].map(token => token.document.uuid), configureDialog: true}
    }, {configure: true});
}

export async function exchangeCrystal(workflow) {
    if (workflow.aborted || workflow.mmmMindCrystalSpent) return;
    let crystal = workflow.actor.items.get(workflow.item.flags["motos-meticulous-machinations"]?.mindCrystal?.id);
    if (!crystal || resolving.has(crystal.uuid) || crystal.system.quantity < 1) {
        workflow.aborted = true;
        ui.notifications.warn("The selected mind crystal is unavailable. Check any spell resources already spent.");
        return;
    }
    resolving.add(crystal.uuid);
    try {
        let {genericUtils, itemUtils} = chrisPremades.utils;
        let [gem] = await itemUtils.createItems(workflow.actor, [{name: "Nonmagical Gem", type: "loot", img: crystal.img,
            system: {type: {value: "gem"}, quantity: 1, price: {value: 50, denomination: "gp"}}}]);
        if (!gem) { workflow.aborted = true; return; }
        try {
            if (crystal.system.quantity > 1) await genericUtils.update(crystal, {"system.quantity": crystal.system.quantity - 1});
            else await genericUtils.remove(crystal);
            workflow.mmmMindCrystalSpent = true;
        } catch (error) {
            await genericUtils.remove(gem);
            workflow.aborted = true;
            throw error;
        }
    } finally { resolving.delete(crystal.uuid); }
}
