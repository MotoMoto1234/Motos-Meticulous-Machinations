import {gear} from "../shared/adventuring-gear.mjs?mmm=4f20b322f76d35425579";
import {place, selectSquare} from "../shared/gear-hazards.mjs?mmm=4f20b322f76d35425579";

gear("Caltrops", "trap", w => {
    if (w.key === "spread") return place(w, 20);
    if (w.key === "recover") return selectSquare(w, "caltrops");
});
