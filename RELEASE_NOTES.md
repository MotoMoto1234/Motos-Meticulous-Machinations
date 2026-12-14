# Moto’s Meticulous Machinations 1.0.0

MMM 1.0.0 brings eight automation packs to Foundry V13 through the CPR Medkit. Open a spell, item or feature on a character sheet, choose a Machinations automation and apply it. The item keeps its description.

## Highlights

- **Reactions at the table.** A player who fails a save can request Bend Luck. The sorcerer decides whether to help. Guardian Coil respects hidden helpers and private rolls, and Tentacle Lash lets the target’s owner or the GM confirm held items.
- **Sorcerers and companions.** Choose from [all ten 2024 Metamagic options](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.0/wiki/Metamagic.md) or bind a Drake Companion, Steel Defender, Otherworldly Steed or Primal Spirit to a world actor across scenes.
- **Magic items.** The [catalog](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.0/wiki/Catalog.md) has grown from 610 to 854 entries since 0.1.33, counting variants separately. Prepare patches on a Robe of Useful Items, choose who drinks a potion or fire special ammunition with a matching attack.
- **Table settings.** Configure reaction icons, concentration review and optional weapon masteries. With reaction icons enabled, the default colors show red for the final reaction spent, purple for one left and blue for two or more left. Clear the tint fields and save to adopt the new colors while keeping your images.
- **Metric scenes and media.** Range checks use 1.5 m for every 5 ft. Enhanced Dialogs, Musician and Savant of Secrets accept web URLs and local media paths.

## Install and configure

1. In Foundry Setup, open **Add-on Modules → Install Module** and paste the [V13 manifest URL](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/releases/download/latest-v13/module.json) to receive V13 updates. For a manual install, extract the attached **module.zip** into **Data/modules**.
2. Enable MMM, CPR, Midi-QOL, DAE, Times Up, SocketLib, and libWrapper. Keep **Enable Times Up** checked and an active GM connected.
3. Enable Midi-QOL’s **Enable roll automation support** for the GM and each player. Set **Require targets to be selected** to **Always**, choose a **Check** option for hits, and select **Yes + damage card** or **No + damage card** for damage. For Concentration, choose **Roll Concentration Item**.
4. Open an actor’s item and click the **CPR Medkit**. Under **Selected Automation**, choose the matching Machinations entry and click **Apply**. Save a copy of any custom activities or effects first. Applying a Medkit replaces them.

## Upgrading

Back up your world, update MMM, restart the world and reload all clients. **Coming from 1.0.0-pre.4?** The automation code and compendium contents are unchanged. No Medkit reapplication is needed for this version change.

**Coming from an older build?** Review the [upgrade checklist](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.0/wiki/Getting-Started.md#upgrade-from-a-playtest-build) and check the Medkit for updates on items you use. Save custom activities and effects before applying any updates.

- **Touch of Death** moved to Machinations Feats. If a copy still points to Class & Subclass Features, select **Machinations Feats** in the CPR Medkit and click **Apply**. Reopen the Medkit to confirm version **1.2**.
- For the Midi-QOL roll updates, check **Astral Flood 1.2**, **Daydream 1.1**, **Dust of Deliciousness 1.1** and **Gristaline 1.1**.
- Since 0.1.33, the modern and legacy entries for **Sovereign Glue** and **Universal Solvent** have left the catalog.

## Compatibility and limitations

The development setup uses Foundry **13.351**, D&D 5e **5.2.5**, CPR **1.5.55**, Midi-QOL **13.0.74**, DAE **13.0.34**, and Times Up **13.1.9**. This release targets Foundry V13.

I’m not testing D&D 5e **5.3.3** myself. If you run into a compatibility issue, please [report it](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues) with steps to reproduce it. I expect most fixes to be straightforward.

- Match the item’s rules year to its automation. Most entries ship with blank descriptions. Monster Bits includes descriptions.
- On metric scenes, 5 ft equals 1.5 m. Some placement tools check the destination on confirmation without a live color change.
- Some features need extra modules. For example, automated Wall of Force placement requires Wall Height. See [optional integrations](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.0/README.md#optional-integrations).

[Setup and troubleshooting](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.0/FAQ.md) · [Report an issue](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues)
