export let wildModule = "motos-meticulous-machinations";

export let wildIds = {
    surge: "wildMagicSurge",
    tides: "tidesOfChaos",
    bend: "bendLuck",
    controlled: "controlledChaos",
    tamed: "tamedSurge"
};

export let wildActivities = {
    check: "mmmWildCheck0001",
    roll: "mmmWildTable0001",
    resolve: "mmmWildEntry0001",
    teleport: "mmmWildStep00001",
    ignite: "mmmWildFire00001",
    agility: "mmmWildCat000001",
    sneeze: "mmmWildSneeze001",
    tides: "utilityTiOCclass",
    bend: "utilityBeLuclass",
    tamed: "utilityTaSuclNe0"
};

export let surgeRows = [
    "Surge Cascade", "Unexpected Visitor", "Renewing Magic", "Spellcasting Overload",
    "Chaotic Transformation", "Rapid Spellcasting", "Astral Exile", "Maximized Spell",
    "Prismatic Resistance", "Potted Plant", "Blink Step", "Vanishing Party",
    "Spectral Shield", "Extra Action", "Random Spell", "Fiery Touch", "Reincarnation",
    "Sudden Terror", "Long Blink", "Random Poisoning", "Blinding Radiance", "Life Drain",
    "Chain of Lightning", "Piercing Vulnerability", "Restorative Surge",
    "Tabaxi Transformation", "Bunny Embarrassment", "Vanishing Ears"
].map((name, index) => ({name, start: index * 4 + 1, end: (index + 1) * 4}));

export let chaoticForms = [
    "Private Music", "Growing Larger", "Feather Beard", "Shouting", "Illusory Butterflies",
    "Third Eye", "Pink Bubbles", "Blue Skin"
];

export let surgeMonsters = ["Modron Duodrone", "Flumph", "Modron Monodrone", "Unicorn"];

export let surgeSpells = [
    "Confusion", "Fireball", "Fog Cloud", "Fly", "Grease", "Levitate", "Magic Missile",
    "Mirror Image", "Polymorph", "See Invisibility"
];

export let wildImpact = "jb2a.impact.009.purple";
export let bendAnimation = "jb2a.energy_strands.range.standard.purple.04";
