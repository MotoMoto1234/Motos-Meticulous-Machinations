const moduleId = "motos-meticulous-machinations";
const setting = "cprSummonArt";
const cprSummonUuid = /^Compendium\.(chris-premades\.CPRSummons(?:2024)?)\.Actor\.([^.]+)$/;
const placeholder = "icons/svg/mystery-man.svg";

const systemArt = new Map(Object.entries({
    "Aberrant Spirit": "aberration/Mindwitness.webp",
    "Animated Object": "construct/AnimatedArmor.webp",
    "Bestial Spirit": "beast/Wolf.webp",
    "Celestial Spirit": "celestial/Deva.webp",
    "Construct Spirit": "construct/StoneGolem.webp",
    "Dancing Item": "construct/FlyingSword.webp",
    "Dancing Sword": "construct/FlyingSword.webp",
    "Draconic Spirit": "dragon/YoungGoldDragon.webp",
    "Drake Companion": "dragon/Pseudodragon.webp",
    "Dust Devil": "elemental/DustMephit.webp",
    "Eldritch Cannon": "construct/SteelSpider.webp",
    "Elemental Spirit": "elemental/WindElemental.webp",
    "Fey Spirit": "fey/Sprite.webp",
    "Feywild Spirit": "fey/Dryad.webp",
    "Fiendish Spirit": "fiend/HornedDevil.webp",
    "Flaming Sphere": "elemental/Magmin.webp",
    "Forest Guard": "plant/Treant.webp",
    "Guardian of Faith": "celestial/Planetar.webp",
    "Healing Spirit": "celestial/Unicorn.webp",
    "Homunculus Servant": "construct/Homonculus.webp",
    "Intangible Spirit": "undead/WilloWisp.webp",
    "Primal Companion": "beast/Wolf.webp",
    "Reaper Spirit": "undead/Wraith.webp",
    "Shadow Spirit": "undead/Shadow.webp",
    "Spectral Animals": "beast/SwarmRavens.webp",
    "Spirit Totem": "beast/BrownBear.webp",
    "Spiritual Weapon": "construct/FlyingSword.webp",
    "Steel Defender": "construct/SteelSpider.webp",
    "Undead Spirit": "undead/Ghost.webp",
    "Wildfire Spirit": "elemental/FireElemental.webp"
}));

const formArt = new Map(Object.entries({
    "Bestial Spirit": {air: "beast/GiantEagle.webp", land: "beast/Wolf.webp", water: "beast/Octopus.webp"},
    "Celestial Spirit": {avenger: "celestial/SolarBow.webp", defender: "celestial/Deva.webp"},
    "Construct Spirit": {clay: "construct/ClayGolem.webp", metal: "construct/IronGolem.webp", stone: "construct/StoneGolem.webp"},
    "Elemental Spirit": {
        air: "elemental/WindElemental.webp", earth: "elemental/EarthElemental.webp",
        fire: "elemental/FireElemental.webp", water: "elemental/WaterElemental.webp"
    },
    "Fey Spirit": {fuming: "fey/Sprite.webp", mirthful: "fey/Satyr.webp", tricksy: "fey/BlinkDog.webp"},
    "Fiendish Spirit": {demon: "fiend/Vrock.webp", devil: "fiend/HornedDevil.webp", yugoloth: "fiend/Rakshasa.webp"},
    "Primal Companion": {land: "beast/Wolf.webp", sea: "beast/Octopus.webp", sky: "beast/GiantEagle.webp"},
    "Spirit Totem": {bear: "beast/BrownBear.webp", hawk: "beast/HawkPerched.webp", unicorn: "celestial/Unicorn.webp"},
    "Undead Spirit": {ghostly: "undead/Ghost.webp", putrid: "undead/Zombie.webp", skeletal: "undead/Skeleton.webp"}
}));

const premiumArt = new Map(Object.entries({
    "Bigby's Hand": "jb2a.arcane_hand.blue",
    "Dust Devil": "jb2a.whirlwind.bluewhite",
    "Earthen Hand": "jb2a.arcane_hand.rock",
    "Flaming Sphere": "jb2a.flaming_sphere.400px.orange.02",
    "Force Sculpture": "jb2a.spiritual_weapon.mace.spectral.blue",
    "Mage Hand": "jb2a.arcane_hand.blue",
    "Manifest Mind": "jb2a.moonbeam.01.loop.blue",
    "Spectral Tentacle": "modules/jb2a_patreon/Library/Generic/Nature/VineVoidLoop01_01_Dark_PinkPurple_300x300.webm",
    "Spiritual Weapon": "jb2a.spiritual_weapon.mace.spectral.blue"
}));

function hasArt(src) {
    return Boolean(src && src !== placeholder);
}

function templateName(actor) {
    const source = cprSummonUuid.exec(actor?.flags?.core?.sourceId ?? "");
    if (!source) return;
    const name = game.packs.get(source[1])?.index.get(source[2])?.name;
    if (name?.startsWith("CPR - ")) return name.slice("CPR - ".length);
}

function bundledArt(template, tokenName, item) {
    const forms = formArt.get(template);
    if (forms && tokenName) {
        const prefix = template.replaceAll(" ", "");
        const settings = item?.flags?.["chris-premades"]?.config;
        for (const [form, art] of Object.entries(forms)) {
            const title = form[0].toUpperCase() + form.slice(1);
            const key = template === "Primal Companion" ? `BeastOfThe${title}` : `${prefix}${title}`;
            if (tokenName === settings?.[`${form}Name`] ||
                tokenName === game.i18n.localize(`CHRISPREMADES.Summons.CreatureNames.${key}`)) return art;
        }
    }
    return systemArt.get(template);
}

async function animatedArt(template) {
    const reference = premiumArt.get(template);
    if (!reference || !game.modules.get("jb2a_patreon")?.active) return;
    try {
        let src = reference;
        if (reference.startsWith("jb2a.")) {
            const entry = globalThis.Sequencer?.Database?.getEntry(reference, {softFail: true});
            src = entry?.getFile?.() ?? entry?.file;
        }
        if (typeof src === "string" && /\.webm(?:[?#]|$)/i.test(src) && await foundry.canvas.loadTexture(src)) return src;
    } catch (error) {
        console.warn(`${moduleId} | Could not load optional summon animation ${reference}`, error);
    }
}

async function prepareSummonArt(wrapped, ...args) {
    const result = await wrapped(...args);
    const mode = game.settings.get(moduleId, setting);
    const original = this._updates;
    if (mode === "off" || !Array.isArray(this.sourceActors) || !Array.isArray(original) || !original.length) return result;

    // CPR can share the first update across several actors. Read those defaults before replacing any of them.
    const updates = await Promise.all(this.sourceActors.map(async (actor, index) => {
        const update = original[index] ?? original[0];
        const prototype = actor?.prototypeToken;
        const tokenSrc = update?.token?.texture?.src ?? update?.token?.["texture.src"];
        const actorSrc = update?.actor?.prototypeToken?.texture?.src ?? update?.actor?.["prototypeToken.texture.src"];
        if (prototype?.randomImg || hasArt(tokenSrc) || hasArt(actorSrc)) return;

        const template = templateName(actor);
        if (!template) return;
        if (hasArt(prototype?.texture?.src)) {
            // Some CPR spells send an empty texture when their optional art is unavailable.
            if (tokenSrc !== undefined) {
                return foundry.utils.mergeObject(update, {token: {texture: {src: prototype.texture.src}}}, {inplace: false});
            }
            return;
        }
        if (template === "Invoke Duplicity") {
            const texture = this.summonerToken?.document?.texture;
            if (!hasArt(texture?.src)) return;
            const {src, scaleX, scaleY} = texture;
            return foundry.utils.mergeObject(update, {token: {texture: {src, scaleX: -scaleX, scaleY}}}, {inplace: false});
        }
        const asset = bundledArt(template, update?.token?.name, this.originItem);
        const animation = mode === "premium" ? await animatedArt(template) : undefined;
        const src = animation ?? (asset && `systems/dnd5e/tokens/${asset}`);
        if (src) return foundry.utils.mergeObject(update, {token: {texture: {src}}}, {inplace: false});
    }));
    // Both CPR's placement preview and its player/GM creation paths use these token updates.
    if (updates.some(Boolean)) this._updates = updates.map((update, index) => update ?? original[index] ?? original[0]);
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
