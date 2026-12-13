# Items and ammunition

[Wiki home](Home.md) · [Catalog](Catalog.md) · [FAQ](../FAQ.md)

Find the exact item in [Machinations Items](Catalog.md#machinations-items). Several items have separate entries for rarity or ammunition type. Apply the matching Medkit to the item your character already owns, then check **Configuration** before using it.

## Cast a spell from an item

1. Open the granting item and inspect the D&D 5e **Cast** activity. Enable **Display in Spellbook** on each relevant activity.
2. Return to the character sheet. Under **Spells → Additional Spells**, cast the linked spell.
3. If it is missing, check the granting item’s Cast activity, including on temporary items. For an older automation, back up any edits and reapply the current Medkit.

**Machinations Granted Items** contains templates that other automations use during play. For instance, Unknown Elixir uses **Stored Elixir Spell** to grant a one-use spell. Leave the template available to MMM. If the spell source is missing, check the master spell compendium ID in the elixir configuration and confirm the selected pack contains spells.

## Robe of Useful Items

Start with **Prepare Patches** so the GM can stock this robe. Equip it on the wearer, place their token on the active scene, then use **Detach a Patch**. Choose a remaining patch and complete any placement prompts. A robe remembers its own remaining stock. Once the last patch is gone, it becomes an ordinary robe.

If a patch needs a document that Foundry cannot find, check the CPR compendium named in the warning. For example, a gemstone patch needs a matching 100 gp gemstone in CPR’s configured item source.

## Special ammunition

Choose the ammunition on the weapon attack. Check the target’s result in Midi, especially if the attack hits but deals no damage.

| Ammunition | What MMM checks |
| --- | --- |
| Walloping | Midi’s confirmed hit |
| Dispelling, Goading, Paralyzing, Treant, Ice-Trapping | Midi’s calculated damage for that target |

With **No + damage card**, the GM can apply damage from the card afterward. You do not need to wait for manual HP changes to see these ammunition checks. For example, Paralyzing Ammunition can request its save during the attack workflow.

## Combat Ammunition Reminder

The GM can turn on this world setting before combat. When combat moves from round zero into play, **Check Your Quiver** shows the participating characters you own who carry a weapon with the ammunition property, even if it is unequipped. **Ammunition Muster** gives the GM an overview of all participating player characters.

The report marks an empty stack **EMPTY**, one to five remaining **LOW**, and more than five **READY**. It shows starting inventory and consumes nothing. It does not choose ammunition for an attack.

## Consumables with extra setup

- **Meditative Trance.** For the equipped-potion reminder at a short rest, enable **Auto trigger self targeted activities** under Midi-QOL’s **Activation Cost Automation**.
- **Severed Reaction.** Drinking it adds a boon that tracks the second Reaction. Check [reaction enforcement, HP cost, and reset timing](../FAQ.md#how-does-severed-reaction-track-the-extra-reaction).
