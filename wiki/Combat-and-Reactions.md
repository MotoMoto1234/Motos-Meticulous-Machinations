# Combat and reactions

[Wiki home](Home.md) · [Catalog](Catalog.md) · [FAQ](../FAQ.md)

## Bend Luck

Apply the [Wild Magic](Wild-Magic.md) features from **Machinations Class & Subclass Features → Sorcerer → Wild Magic**. Check that the sorcerer has an available Reaction and Sorcery Point. Place the tokens on the same scene and check their dispositions. For allied assistance both need the same Friendly or Hostile disposition.

| What happened | Who decides first | What the sorcerer can approve |
| --- | --- | --- |
| An ally fails an attack, save, or ability check that a d4 could rescue | The ally who rolled | Add 1d4 to the roll |
| An attack would hit an ally and a d4 could turn it into a miss | The defender | Subtract 1d4 from the attacker’s roll |
| The target number is unknown, as with initiative | Use the manual Bend Luck activity | Resolve the adjustment at the table |

The player asking for help chooses a sorcerer. For automatic offers the sorcerer must be able to see the creature rolling the d20. On an incoming attack, that means the attacker. The sorcerer decides whether to spend the Reaction and one Sorcery Point. The adjustment can still fall short. A request by itself spends nothing.

## Flash of Genius

Use CPR’s **2024 Flash of Genius** on the artificer. The GM can enable **Flash of Genius Reaction Requests** in [MMM settings](GM-Settings.md#first-session-checklist). Leave it off to keep CPR’s usual prompts. There’s no separate MMM Medkit to apply.

For example, you roll a 13 against a DC 15 save. An eligible artificer with a +3 bonus can help. Choose the button with the artificer’s name or **Continue Without a Bonus**. The artificer can accept or decline. Accepting spends their Reaction and one use. Asking costs nothing. If you’re the artificer, **Use mine** lets you spend your own resources directly.

Only bonuses large enough to rescue the save appear. For a blind save, the GM handles the initial choice. If the prompt is missing, check that the active GM is viewing the scene and that the artificer can see the ally, is in range, and has a Reaction and a use left.

## Paladin smites

Apply the MMM automation to **Paladin’s Smite** and to each smite spell the character knows. Make the switch as a set if the actor already has CPR smite automations. A character without the class feature can use the menu through the individual spell automations.

After Midi confirms a qualifying hit, look in the **damage bonus menu**. The choices depend on the hit, remaining resources, and Medkit filters. If the original hit has finished, the spell’s cast activity can resolve a recent qualifying hit with a separate roll. See [smite configuration and exceptions](../README.md#paladin-smites).

## Counterspell

Use the **2024 Counterspell** Medkit from Machinations Spells. If Gambit’s Premades is handling Counterspell, MMM defers to it. To use MMM, disable Gambit’s **Enable Counterspell**, enable Midi’s **Auto check Saves**, and set **Enforce Reactions** to track the participating actors.

In active combat, check for a visible opposing caster within 60 feet. A responding caster can choose an available spell slot, Pact Magic slot, or innate use. Each Counterspell can itself be countered. A successfully interrupted spell gets its actual slot back if it used one.

**Counterspell (Manual Save)** rolls against your chosen target. The table still decides how to interrupt the original action. The optional [free attempt against spell attacks](../FAQ.md#how-do-i-switch-to-mmm-counterspell) is a separate world setting.

## Guardian Coil and Tentacle Lash

**Guardian Coil.** The damaged creature’s player can request help from an eligible warlock. A hidden warlock’s name and portrait stay out of another player’s list. For a blind roll, the GM handles the initial choice. The warlock decides whether to spend a Reaction.

**Tentacle Lash.** When the caster chooses to seize an item, the target’s owner confirms which items are held. The GM confirms for an NPC. If several qualify, the caster chooses one of the confirmed items. One copy transfers. If the inventory misses a held object, choose **Resolve Manually** and settle it with the GM.

## When a player steps away

Guardian Coil, Weavebend, Corrupting Ichor, Marrow Transplant, and Hex Slinger’s **Just Select** support a GM handoff. These prompts use Midi’s **Reaction check timeout**. A zero or unset timeout gives the player 30 seconds.

If the player times out or disconnects, their prompt closes. **GM Fallback** tells the active GM who received the first prompt. The GM can take the time needed to answer. For Weavebend, the remaining decisions stay with that GM.

## When a reaction is missing

1. Verify that the actor actually has the matching MMM automation, a connected owner or GM, and the required resources.
2. Check whether the roll has reached the relevant step. Smites need a confirmed hit. Automatic Bend Luck needs a result the d4 could change.
3. Check range, visibility, disposition, and combat state for the feature. Review [Midi-QOL’s reaction settings](../FAQ.md#which-midi-qol-settings-should-i-use) for built-in prompts.
4. If the character has an extra Reaction, check [Severed Reaction](../FAQ.md#how-does-severed-reaction-track-the-extra-reaction). With [multi-reaction icons enabled](GM-Settings.md#reaction-used-on-the-token-hud), hover over **Reaction Used** in the token’s status HUD to check the count. If it’s wrong, right-click to restore one Reaction or left-click to mark one spent.
