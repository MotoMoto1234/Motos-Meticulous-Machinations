# Moto’s Meticulous Machinations 1.0.0-pre.4

This prerelease is for testing MMM on Foundry V13 before the first stable release. Back up your world and use a copy for testing. Start with a spell, item, or feature already on a character sheet. You choose which automation to apply, and the item keeps its description.

## Changed since 1.0.0-pre.3

Reaction icons default to red (#ff4444) for the final Reaction spent, purple (#b366ff) for one left and blue (#4499ff) for two or more left. Existing world settings are preserved. To use these colors with custom icons, clear the three tint fields in **Configure Reaction Icons** and save. **Reset icons** also restores the lightning artwork.

## Playtest priorities

- With **Boon: Severed Reaction** active and the default colors selected, spend two reactions in a round. Check for purple after the first spend and red after the second on the token, actor sheet and Visual Active Effects.
- Test Guardian Coil with a hidden helper and a private roll. Check that the recipient sees only information they should know.
- Try Tentacle Lash against a creature carrying both equipped items and stowed gear. Have the owner decline once, then confirm a held item.
- Try a 30 ft reaction at 9 m and again at 10.5 m on a metric scene.
- Check that a second player hears Musician’s song and reprise. Reapply an updated Medkit and check its configuration and remaining uses.

## What you can try

- **Ask for help on a failed save.** With Bend Luck, the player asks a sorcerer for help and the sorcerer decides whether to spend a Reaction and a Sorcery Point.
- **Keep a companion between scenes.** Bind a Drake Companion, Steel Defender, Otherworldly Steed, or Primal Spirit to its own world actor.
- **Use magic items from the sheet.** Prepare patches on a Robe of Useful Items, choose who drinks a potion, or fire special ammunition with a matching attack.
- **Choose your table rules.** Configure reaction icons, concentration review, or optional weapon masteries in the GM settings.

The [catalog](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/main/wiki/Catalog.md) covers all eight packs, including variants, granted items, and companion templates.

## Install and configure

1. Once the prerelease is on GitHub, use [module.json](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/releases/download/v1.0.0-pre.4/module.json) in Foundry Setup under **Add-on Modules → Install Module**. For manual installation, extract **module.zip** into **Data/modules**.
2. Enable MMM, CPR, Midi-QOL, DAE, Times Up, SocketLib, and libWrapper. Keep **Enable Times Up** checked and an active GM connected.
3. Enable Midi-QOL’s **Enable roll automation support** for the GM and each player. Set **Require targets to be selected** to **Always**, choose a **Check** option for hits, and select **Yes + damage card** or **No + damage card** for damage. For Concentration, choose **Roll Concentration Item**.
4. Open an actor’s item and click the **CPR Medkit**. Under **Selected Automation**, choose the matching Machinations entry and click **Apply**. Save a copy of any custom activities or effects first. Applying a Medkit replaces them.

## Upgrading from a playtest

**Touch of Death moved to Machinations Feats.** On each existing copy from Class & Subclass Features, manually select **Machinations Feats** in the Medkit and click **Apply**, even if no update appears. Reopen the Medkit to confirm version **1.2**.

The [playtest upgrade checklist](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/main/wiki/Getting-Started.md#upgrade-from-a-playtest-build) lists the other changes since **0.1.34-pre.9**, including **Orros Mark of Fate 1.5**, **Shielding Word 1.5**, **Durability 1.4**, and the metric updates. Reload all clients for script changes. Guardian Coil respects hidden helpers and private rolls. Tentacle Lash asks the target’s owner or the GM to confirm held items before a transfer.

Reapply the Medkits for **Astral Flood 1.2**, **Daydream 1.1**, **Dust of Deliciousness 1.1** and **Gristaline 1.1** to pick up the Midi-QOL roll changes. Enhanced Dialogs, Musician and Savant of Secrets now accept web URLs as well as local media paths.

## Compatibility and limitations

The development setup uses Foundry **13.351**, D&D 5e **5.2.5**, CPR **1.5.55**, Midi-QOL **13.0.74**, DAE **13.0.34**, and Times Up **13.1.9**. D&D 5e **5.3.3** is untested. This release targets Foundry V13.

- Match the item’s rules year to its automation. Most entries ship with blank descriptions. Monster Bits includes descriptions.
- On metric scenes, 5 ft equals 1.5 m. Some placement tools check the destination on confirmation without a live color change.
- Some features need extra modules. For example, automated Wall of Force placement requires Wall Height. See [optional integrations](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations#optional-integrations).

[Setup and troubleshooting](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/main/FAQ.md) · [Report an issue](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues)
