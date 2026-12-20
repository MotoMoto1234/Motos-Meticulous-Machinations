import {animate, choose, gear} from "../shared/adventuring-gear.mjs?mmm=c2c558221e75cd487e16";
import {selectSquare} from "../shared/gear-hazards.mjs?mmm=c2c558221e75cd487e16";
import {pickLight} from "../shared/gear-lights.mjs?mmm=c2c558221e75cd487e16";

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
