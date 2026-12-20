import {gear} from "../shared/adventuring-gear.mjs?mmm=c2c558221e75cd487e16";
import {place, selectSquare} from "../shared/gear-hazards.mjs?mmm=c2c558221e75cd487e16";

gear("Caltrops", "trap", w => {
    if (w.key === "spread") return place(w, 20);
    if (w.key === "recover") return selectSquare(w, "caltrops");
});
