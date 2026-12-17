export let smiteModule = "motos-meticulous-machinations";
export let smiteOptionPrefix = "flags.midi-qol.optional.mmmSmite";
export let smiteFeature = "paladinsSmite";
export let castSmiteId = "mmmSmiteCast0001";
export let smiteSaveId = "mmmSmiteSave0001";
export let freeSmiteId = "qnTOuHWRDEd8TJch";
export let divineSmiteId = "vT69V9ZVVmAAsX0t";
export let divineSmiteUuid = `Compendium.${smiteModule}.machinations-spells.Item.${divineSmiteId}`;
export let defaultImpact = "jb2a.impact.009.purple";
export let ballisticTypes = ["acid", "cold", "fire", "lightning", "poison", "thunder"];
export let smiteRules = {
    divineSmite: {name: "Divine Smite", level: 1, type: "radiant", dice: 2, faces: 8, upcast: true},
    searingSmite: {name: "Searing Smite", level: 1, type: "fire", dice: 1, faces: 6, upcast: true},
    thunderousSmite: {name: "Thunderous Smite", level: 1, type: "thunder", dice: 2, faces: 6, upcast: true, save: "str"},
    wrathfulSmite: {name: "Wrathful Smite", level: 1, type: "necrotic", dice: 1, faces: 6, upcast: true, save: "wis"},
    ballisticSmite: {name: "Ballistic Smite", level: 1, type: "thunder", dice: 2, faces: 6, upcast: true, ranged: true},
    shiningSmite: {name: "Shining Smite", level: 2, type: "radiant", dice: 2, faces: 6, upcast: true},
    brandingSmite: {name: "Branding Smite", level: 2, type: "radiant", dice: 2, faces: 6, upcast: true, anyWeapon: true},
    wiltingSmite: {name: "Wilting Smite", level: 2, type: "necrotic", hitDice: 2},
    blindingSmite: {name: "Blinding Smite", level: 3, type: "radiant", dice: 3, faces: 8, upcast: true},
    boneChillingSmite: {name: "Bone-Chilling Smite", level: 3, type: "necrotic", dice: 3, faces: 8, upcast: true, save: "con"},
    staggeringSmite: {name: "Staggering Smite", level: 4, type: "psychic", dice: 4, faces: 6, upcast: true, save: "wis"},
    supernalSmite: {name: "Supernal Smite", level: 4, type: "force", dice: 4, faces: 6, meleeWeaponOnly: true},
    banishingSmite: {name: "Banishing Smite", level: 5, type: "force", dice: 5, faces: 10, save: "cha"},
    splatteringSmite: {name: "Splattering Smite", level: 5, type: "healing", hitDice: 5, reaction: true, weaponOnly: true}
};

export let hitSpellRules = {
    ...smiteRules,
    serpentSting: {name: "Serpent Sting", level: 3, type: "poison", dice: 4, faces: 6, anyWeapon: true}
};
