export async function animate(item, source, target, mode = "impact", viewers) {
    if ((!source && !target) || source?.document.hidden || target?.document.hidden ||
        !globalThis.Sequence || !game.modules.get("sequencer")?.active) return;
    let {itemUtils} = chrisPremades.utils;
    if (!itemUtils.getConfig(item,"playAnimation")) return;
    let file = String(itemUtils.getConfig(item,"animation") ?? "").trim();
    if (!file || (file.startsWith("jb2a.") && !globalThis.Sequencer?.Database?.entryExists(file))) return;
    try {
        let sequence = new Sequence();
        let effect = sequence.effect().file(file).atLocation((mode === "beam" ? source : target) ?? source);
        if (mode === "beam" && target && target !== source) effect.stretchTo(target);
        if (viewers?.length) effect.forUsers(viewers);
        await sequence.play();
    } catch (error) {
        console.warn("Machinations necromancy animation could not play", error);
    }
}
