import {registerItemMacros} from "../items/shared/register-item-macros.mjs?mmm=e2c636f045d744196ea5";
import {animationSource, audioSource} from "../lib/utilities/local-media.mjs?mmm=e2c636f045d744196ea5";

let played = new WeakSet();

async function shimmer(item, token) {
    let {itemUtils} = chrisPremades.utils;
    if (!token || !globalThis.Sequence || !itemUtils.getConfig(item, "playAnimation")) return;
    let opacity = Math.clamp(Number(itemUtils.getConfig(item, "cyclotranceOpacity")) / 100, 0, 1);
    if (!opacity) return;
    let file = animationSource(itemUtils.getConfig(item, "cyclotranceAnimation"));
    if (!file) return;
    await new Sequence().effect().file(file).atLocation(token).scaleToObject(1.35)
        .opacity(opacity).duration(1400).fadeIn(150).fadeOut(500).play();
}

async function playSound(item) {
    let {itemUtils} = chrisPremades.utils;
    if (!itemUtils.getConfig(item, "playSound")) return;
    let src = audioSource(itemUtils.getConfig(item, "cyclotranceSound"));
    let volume = Math.clamp(Number(itemUtils.getConfig(item, "cyclotranceVolume")) / 100, 0, 1);
    if (src && volume) await foundry.audio.AudioHelper.play({src, volume, loop: false}, true);
}

function enterCyclotrance({workflow}) {
    if (workflow.aborted || workflow.activity?.id !== "utilitySOSECrNe0" || played.has(workflow)) return;
    played.add(workflow);
    shimmer(workflow.item, workflow.token).catch(error => console.warn("MMM Cyclotrance animation failed", error));
    playSound(workflow.item).catch(error => console.warn("MMM Cyclotrance sound failed", error));
}

registerItemMacros({
    identifier: "mmmSavantOfSecrets",
    name: "Savant of Secrets",
    midi: {item: [{pass: "rollFinished", priority: 50, macro: enterCyclotrance}]}
});
