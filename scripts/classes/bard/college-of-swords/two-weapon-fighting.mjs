Hooks.on("dnd5e.preRollDamage", config => {
    if (!["offhand", "thrown-offhand"].includes(config.attackMode)) return;
    let activity = config.subject;
    if (activity?.item?.type !== "weapon" || activity.attack?.type?.classification !== "weapon") return;
    let base = config.rolls.find(roll => roll.base);
    if (!(base?.data.mod > 0) || !activity.actor?.items.some(item =>
        item.flags["motos-meticulous-machinations"]?.twoWeaponFighting)) return;
    let ability = activity.ability;
    if (base.parts.some(part => /@mod\b/.test(part) ||
        (ability && String(part).includes("@abilities." + ability + ".mod")))) return;
    base.parts.push("@mod");
});
