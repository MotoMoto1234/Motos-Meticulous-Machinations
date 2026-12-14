import {moduleId} from "../../../lib/utilities/item.mjs?mmm=24370fded662eafe645f";

export let data = effect => effect?.flags?.[moduleId]?.meal;

export function mealValue(plan, uncommon, rare, legendary) {
    if (plan?.rare) return rare;
    return plan?.uncommon ? uncommon : legendary;
}

export let recipes = {
    abolethRamenLegendary: {flesh: "psychic"},
    dumpleyengsLegendary: {
        pick: ["blood", "heart"],
        senses: "Detect Magic 180 ft; sense matching hearts within one mile",
        spell: "Daydream"
    },
    jelloShotLegendary: {blood: "ooze", fatReduction: "Jello Shot"},
    magnetiteCurryLegendary: {flesh: "piercing", pick: ["liver", "spice"]},
    mushroomMelangeLegendary: {
        fatReduction: "Mushroom Mélange",
        senses: "Sense corpses within one mile; Speak with Plants"
    },
    rakoyakiLegendary: {pick: ["blood"], brain: "fiend"},
    skrapyardSosigLegendary: {flesh: "lightning", pick: ["egg"]},
    suneaterSteakAndEggsLegendary: {flesh: "radiant", pick: ["blood", "egg"]},
    tarRasqueMarrowBrothLegendary: {pick: ["heart", "liver", "spice"]},
    tongueTwisterTartLegendary: {flesh: "thunder", pick: ["brain"]}
};
