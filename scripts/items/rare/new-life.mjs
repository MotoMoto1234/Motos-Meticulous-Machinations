import {registerItemMacros} from "../shared/register-item-macros.mjs?mmm=2fbf96c57a942fd1079a";
import {requireRecipient, takeRecipient} from "../../lib/utilities/recipient.mjs?mmm=2fbf96c57a942fd1079a";

let mod = "motos-meticulous-machinations";

async function drink({workflow}) {
    let actor = takeRecipient(workflow);
    if (!actor) return;
    let {effectUtils, itemUtils} = chrisPremades.utils;
    let path = String(itemUtils.getConfig(workflow.item, "disguiseImage") || "").trim();
    let template = workflow.item.effects.contents[0].toObject();
    delete template._id;
    template.origin = workflow.item.uuid;
    template.flags[mod] = {newLifeImage: path};
    await effectUtils.createEffect(actor, template);
}

function disguise(token) {
    return token.actor?.appliedEffects.filter(effect => effect.active && effect.flags[mod]?.newLifeImage).at(-1)?.flags[mod].newLifeImage;
}

Hooks.once("ready", () => libWrapper.register(mod, "CONFIG.Token.documentClass.prototype.prepareDerivedData", function(wrapped, ...args) {
    let result = wrapped(...args);
    if (!game.ready || !this.actorId) return result;
    let image = disguise(this);
    if (image) {
        this.texture.src = image;
        if (this.ring?.enabled) this.ring.subject.texture = image;
    }
    return result;
}, "WRAPPER"));

function redraw(effect) {
    if (!Object.hasOwn(effect.flags[mod] ?? {}, "newLifeImage")) return;
    for (let token of effect.parent?.getActiveTokens?.() ?? []) {
        token.document.reset();
        token.renderFlags.set({redraw: true});
    }
}
for (let event of ["createActiveEffect","updateActiveEffect","deleteActiveEffect"]) Hooks.on(event, redraw);
Hooks.on("canvasReady", () => {
    for (let token of canvas.tokens.placeables) if (disguise(token.document)) {
        token.document.reset();
        token.renderFlags.set({redraw: true});
    }
});

registerItemMacros({identifier:"mmmRareNewLife", name:"New Life", midi:{item:[
    {pass:"preItemRoll",priority:50,macro:requireRecipient}, {pass:"rollFinished",priority:50,macro:drink}
]}});
