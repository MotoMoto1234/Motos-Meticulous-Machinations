import {imageSource} from "../lib/utilities/local-media.mjs?mmm=4f20b322f76d35425579";

let moduleId = "motos-meticulous-machinations";
let setting = "activityOnlyChatCardTitles";

function updateHeader(activity, message) {
    if (!activity.midiProperties?.displayActivityName || !activity.name?.trim() || !game.settings.get(moduleId, setting)) return;
    let data = message.data;
    if (!data?.content) return;

    let template = document.createElement("template");
    template.innerHTML = data.content;
    let card = template.content.firstElementChild;
    if (!card?.matches(".chat-card.activation-card")) return;
    let header = card.querySelector(":scope > .card-header > header.summary");
    let title = header?.querySelector(":scope > .name-stacked > span.title");
    if (!title) return;

    title.textContent = activity.name;
    let image = header.querySelector(":scope > img.gold-icon");
    if (image) {
        image.alt = activity.name;
        let icon = activity.img !== activity.metadata?.img && imageSource(activity.img);
        if (icon) {
            image.setAttribute("src", icon);
            if (image.hasAttribute("data-src")) image.dataset.src = icon;
        }
    }
    data.content = template.innerHTML;
}

Hooks.once("init", () => {
    game.settings.register(moduleId, setting, {
        name: "MMM.ActivityChatCardTitles.Name",
        hint: "MMM.ActivityChatCardTitles.Hint",
        scope: "world", config: true, type: Boolean, default: false
    });
    Hooks.on("dnd5e.preCreateUsageMessage", updateHeader);
});
