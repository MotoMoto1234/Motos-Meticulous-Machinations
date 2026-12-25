import {animate, choose, gear} from "../shared/adventuring-gear.mjs?mmm=4f20b322f76d35425579";
import {selectSquare} from "../shared/gear-hazards.mjs?mmm=4f20b322f76d35425579";
import {pickLight} from "../shared/gear-lights.mjs?mmm=4f20b322f76d35425579";

gear("Tinderbox", "fire", async w => {
    if (w.key === "fire") return animate(w);
    if (w.key === "douse") return pickLight(w, "douse");
    let choice = await choose(w, "What should catch the spark?", [
        ["Candle, lamp, lantern or torch", "light"], ["Oil on the ground", "oil"], ["Other exposed fuel", "other"]
    ]);
    if (choice === "light") return pickLight(w, "light");
    if (choice === "oil") return selectSquare(w, "oil");
    if (choice === "other") animate(w);
});
