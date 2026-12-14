let moduleId = "motos-meticulous-machinations";
let setting = "cprSummonArt";
let cprSummonUuid = /^Compendium\.(chris-premades\.CPRSummons(?:2024)?)\.Actor\.([^.]+)$/;
let placeholder = "icons/svg/mystery-man.svg";

let artwork = new Map([
    ["Aberrant Spirit", {token: "aberration/Mindwitness.webp"}],
    ["Animated Object", {token: "construct/AnimatedArmor.webp"}],
    ["Bestial Spirit", {
        defaultForm: "land",
        forms: {air: "beast/GiantEagle.webp", land: "beast/Wolf.webp", water: "beast/Octopus.webp"}
    }],
    ["Bigby's Hand", {
        icon: "icons/magic/lightning/fist-unarmed-strike-blue.webp",
        animation: "jb2a.arcane_hand.blue"
    }],
    ["Celestial Spirit", {
        defaultForm: "defender",
        forms: {avenger: "celestial/SolarBow.webp", defender: "celestial/Deva.webp"}
    }],
    ["Construct Spirit", {
        defaultForm: "stone",
        forms: {clay: "construct/ClayGolem.webp", metal: "construct/IronGolem.webp", stone: "construct/StoneGolem.webp"}
    }],
    ["Dancing Item", {token: "construct/FlyingSword.webp"}],
    ["Dancing Sword", {token: "construct/FlyingSword.webp"}],
    ["Draconic Spirit", {token: "dragon/YoungGoldDragon.webp"}],
    ["Drake Companion", {token: "dragon/Pseudodragon.webp"}],
    ["Dust Devil", {
        token: "elemental/DustMephit.webp",
        animation: "jb2a.whirlwind.bluewhite",
        alternate: "jb2a.whirlwind.bluegrey"
    }],
    ["Earthen Hand", {
        icon: "icons/magic/earth/strike-fist-stone.webp",
        animation: "jb2a.arcane_hand.rock",
        alternate: "jb2a.arcane_hand.green"
    }],
    ["Eldritch Cannon", {token: "construct/SteelSpider.webp"}],
    ["Elemental Spirit", {
        defaultForm: "air",
        forms: {air: "elemental/WindElemental.webp", earth: "elemental/EarthElemental.webp", fire: "elemental/FireElemental.webp", water: "elemental/WaterElemental.webp"}
    }],
    ["Fey Spirit", {
        defaultForm: "fuming",
        forms: {fuming: "fey/Sprite.webp", mirthful: "fey/Satyr.webp", tricksy: "fey/BlinkDog.webp"}
    }],
    ["Feywild Spirit", {token: "fey/Dryad.webp"}],
    ["Fiendish Spirit", {
        defaultForm: "devil",
        forms: {demon: "fiend/Vrock.webp", devil: "fiend/HornedDevil.webp", yugoloth: "fiend/Rakshasa.webp"}
    }],
    ["Flaming Sphere", {
        token: "elemental/Magmin.webp",
        animation: "jb2a.flaming_sphere.400px.orange.02"
    }],
    ["Force Sculpture", {
        icon: "icons/weapons/maces/mace-round-ornate-purple.webp",
        animation: "jb2a.spiritual_weapon.mace.spectral.blue"
    }],
    ["Forest Guard", {token: "plant/Treant.webp"}],
    ["Guardian of Faith", {token: "celestial/Planetar.webp"}],
    ["Healing Spirit", {token: "celestial/Unicorn.webp"}],
    ["Homunculus Servant", {token: "construct/Homonculus.webp"}],
    ["Intangible Spirit", {token: "undead/WilloWisp.webp"}],
    ["Mage Hand", {
        icon: "icons/magic/light/hand-sparks-smoke-teal.webp",
        animation: "jb2a.arcane_hand.blue"
    }],
    ["Manifest Mind", {
        icon: "icons/sundries/books/book-symbol-spiral-silver-blue.webp",
        animation: "jb2a.moonbeam.01.loop.blue"
    }],
    ["Primal Companion", {
        defaultForm: "land",
        forms: {land: "beast/Wolf.webp", sea: "beast/Octopus.webp", sky: "beast/GiantEagle.webp"}
    }],
    ["Reaper Spirit", {token: "undead/Wraith.webp"}],
    ["Shadow Spirit", {token: "undead/Shadow.webp"}],
    ["Spectral Animals", {token: "beast/SwarmRavens.webp"}],
    ["Spectral Tentacle", {
        icon: "icons/creatures/tentacles/tentacles-octopus-black-pink.webp",
        animation: "modules/jb2a_patreon/Library/Generic/Nature/VineVoidLoop01_01_Dark_PinkPurple_300x300.webm",
        alternate: "jb2a.vine.loop.nature.single.01.green"
    }],
    ["Spirit Totem", {
        defaultForm: "bear",
        forms: {bear: "beast/BrownBear.webp", hawk: "beast/HawkPerched.webp", unicorn: "celestial/Unicorn.webp"}
    }],
    ["Spiritual Weapon", {
        token: "construct/FlyingSword.webp",
        animation: "jb2a.spiritual_weapon.mace.spectral.blue"
    }],
    ["Steel Defender", {token: "construct/SteelSpider.webp"}],
    ["Undead Spirit", {
        defaultForm: "ghostly",
        forms: {ghostly: "undead/Ghost.webp", putrid: "undead/Zombie.webp", skeletal: "undead/Skeleton.webp"}
    }],
    ["Wildfire Spirit", {token: "elemental/FireElemental.webp"}]
]);

function hasArt(src) {
    return Boolean(src && src !== placeholder);
}

function templateName(actor) {
    let source = cprSummonUuid.exec(actor?.flags?.core?.sourceId ?? "");
    if (!source) return;
    let name = game.packs.get(source[1])?.index.get(source[2])?.name;
    if (name?.startsWith("CPR - ")) return name.slice("CPR - ".length);
}

function bundledArt(template, art, tokenName, item) {
    if (art.icon) return art.icon;
    let token = art.token;
    if (art.forms) {
        let config = item?.flags?.["chris-premades"]?.config;
        let forms = Object.keys(art.forms);
        let prefix = template === "Primal Companion" ? "BeastOfThe" : template.replaceAll(" ", "");
        let form = tokenName && (forms.find(key => config?.[`${key}Name`] === tokenName) ??
            forms.find(key => game.i18n.localize(`CHRISPREMADES.Summons.CreatureNames.${prefix}${key[0].toUpperCase()}${key.slice(1)}`) === tokenName));
        token = art.forms[form || art.defaultForm];
    }
    return "systems/dnd5e/tokens/" + token;
}

async function loadAnimation(reference) {
    try {
        let src = reference;
        if (reference.startsWith("jb2a.")) {
            let entry = globalThis.Sequencer?.Database?.getEntry(reference, {softFail: true});
            src = entry?.getFile?.() ?? entry?.file;
        }
        if (typeof src === "string" && /\.webm(?:[?#]|$)/i.test(src) && await foundry.canvas.loadTexture(src)) return src;
    } catch (error) {
        console.warn(`${moduleId} | Could not load optional summon animation ${reference}`, error);
    }
}

function animationResolver() {
    let edition;
    let cache = new Map();
    function resolve(reference) {
        if (!cache.has(reference)) cache.set(reference, loadAnimation(reference));
        return cache.get(reference);
    }
    return async ({animation, alternate}) => {
        if (!animation) return;
        if (edition === undefined) {
            try {
                edition = chrisPremades.utils.animationUtils.jb2aCheck();
            } catch (error) {
                edition = false;
                console.warn(`${moduleId} | Using bundled summon art`, error);
            }
        }
        if (!edition) return;
        if (edition === "free") return resolve(alternate ?? animation);
        return await resolve(animation) ?? (alternate && resolve(alternate));
    };
}

async function summonTexture(summon, actor, update, animate) {
    let prototype = actor?.prototypeToken;
    let tokenSrc = update.token?.texture?.src ?? update.token?.["texture.src"];
    let actorSrc = update.actor?.prototypeToken?.texture?.src ?? update.actor?.["prototypeToken.texture.src"];
    if (prototype?.randomImg || hasArt(tokenSrc) || hasArt(actorSrc)) return;
    let template = templateName(actor);
    if (!template) return;
    if (hasArt(prototype?.texture?.src)) {
        if (tokenSrc !== undefined) return {src: prototype.texture.src};
        return;
    }
    if (template === "Invoke Duplicity") {
        let texture = summon.summonerToken?.document?.texture;
        if (!hasArt(texture?.src)) return;
        let {src, scaleX, scaleY} = texture;
        return {src, scaleX: -scaleX, scaleY};
    }
    let art = artwork.get(template);
    if (!art) return;
    let src = await animate?.(art) ?? bundledArt(template, art, update.token?.name, summon.originItem);
    return {src};
}

async function applySummonArt() {
    let mode = game.settings.get(moduleId, setting);
    let original = this._updates;
    if (mode === "off" || !Array.isArray(this.sourceActors) || !Array.isArray(original) || !original.length) return;

    let animate = mode === "premium" ? animationResolver() : undefined;
    let changed = false;
    // CPR reuses the first update for any summon without its own entry.
    let updates = await Promise.all(this.sourceActors.map(async (actor, index) => {
        let update = original[index] ?? original[0];
        try {
            let texture = await summonTexture(this, actor, update, animate);
            if (texture) {
                let copy = foundry.utils.mergeObject(update, {token: {texture}}, {inplace: false});
                delete copy.token["texture.src"];
                changed = true;
                return copy;
            }
        } catch (error) {
            console.warn(`${moduleId} | Keeping CPR token art for summon ${index + 1}`, error);
        }
        return update;
    }));
    if (changed) this._updates = updates;
}

async function prepareSummonArt(wrapped, ...args) {
    let result = await wrapped(...args);
    try {
        await applySummonArt.call(this);
    } catch (error) {
        console.warn(`${moduleId} | Keeping CPR summon art`, error);
    }
    return result;
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "MMM.SummonArt.Name",
        hint: "MMM.SummonArt.Hint",
        scope: "world",
        config: true,
        type: String,
        choices: {off: "MMM.SummonArt.Off", system: "MMM.SummonArt.System", premium: "MMM.SummonArt.Premium"},
        default: "system"
    });
});

Hooks.once("cprReady", () => {
    if (typeof globalThis.chrisPremades?.Summons?.prototype.prepareAllData !== "function") return;
    libWrapper.register(moduleId, "chrisPremades.Summons.prototype.prepareAllData", prepareSummonArt, "WRAPPER");
});
