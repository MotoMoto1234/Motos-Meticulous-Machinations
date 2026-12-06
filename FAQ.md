# Moto’s Meticulous Machinations FAQ

## What do I need to install?

Enable **Moto’s Meticulous Machinations**, **Cauldron of Plentiful Resources (CPR)**, **Midi-QOL**, **Dynamic Active Effects (DAE)**, **Times Up**, **SocketLib**, and **libWrapper** in your D&D 5e world. Keep **Enable Times Up** checked in the Times Up settings so timed effects expire. Keep an active GM connected during play so automations can update actors that players do not own.

These instructions use the English labels from Foundry **13.351**, D&D 5e **5.2.5**, Midi-QOL **13.0.73**, CPR **1.5.51**, DAE **13.0.32**, and Times Up **13.1.9**.

## How do I get the automations into my game?

1. Open **Configure Settings → Cauldron of Plentiful Resources → Compendium Options**. Click **Configure** next to **Additional Compendiums** and check **Machinations Items**, **Machinations Spells**, **Machinations Class & Subclass Features**, **Machinations Feats**, and **Monster Bits** as needed.
2. Set the source priority you want. Lower numbers come first. Give a Machinations pack a lower number than competing sources if you want CPR to prefer it during bulk updates. You can still choose the source individually.
3. Open an existing item, spell, or feature on an actor’s sheet. Click its **CPR Medkit**, choose the Machinations entry under **Selected Automation**, and click **Apply**. Use the Medkit’s update button when it reports a newer automation.

Monster Bits entries include their item descriptions. The other packs ship with blank descriptions. Applying automation through the Medkit keeps the existing item’s description and replaces its activities and effects, so save a copy first if you want to keep your changes to those fields.

If the Medkit cannot find a match, check the item’s name, document type, and **2014/2024** rules in its source details. The Medkit can also report a match under the other rules version. If the source is visible but the player cannot apply it, have the GM apply it or check CPR’s **Medkit Apply Automation Permissions** and **Medkit Update Automation Permissions**.

## I found descriptions in MMM. Where did they come from?

I create the features in **Monster Bits** and write their descriptions. Some use rules from the D&D System Reference Document 5.2. I share my original material under [MMM’s MIT license](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/main/LICENSE). SRD material comes from [Wizards of the Coast’s SRD 5.2](https://www.dndbeyond.com/srd) and is available under [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/).

Some automations also write short instructions and reminders during play. **Acidlight** explains how to target the temporary **Snuff Out** action, **Maelfa’s Quickened Class** shows when a lesson expires, and **Shielding Word** shows how many temporary hit points the ward granted and when they expire. These messages explain what to do in Foundry or show the outcome of an automation. I write them in my own words based on the underlying rules.

If you spot wording that appears to reproduce published text, please open an issue with the item name, the passage, and where it comes from so I can review it.

## Which Midi-QOL settings should I use?

Start with **Enable roll automation support** in Midi-QOL’s main settings. It is a client setting, so check it on the GM client and each player’s client. The rest are in **Workflow Settings**.

| Tab | Setting | Suggested value |
| --- | --- | --- |
| Misc | **Add item on use macro to sheet** and **Add actor on use macro to sheet** | Enable both for macro execution. |
| Player and GM | **Auto roll attack** | Enable it in both tabs. |
| Player and GM | **Auto roll damage** | Set both to **Damage Roll Needed** so Midi rolls damage when the workflow calls for it. |
| Workflow | **Auto check if attack hits target** | Pick a **Check** option. Choose who sees the result to suit your table. |
| Workflow | **Auto check Saves** | Pick an enabled **Save** option so automations can distinguish failed and successful saves. You can still prompt players to roll their saves. |
| Workflow | **Auto apply damage to target** | Use **Yes + damage card** for automatic application or **No + damage card** to apply damage and healing from Midi’s card yourself. |
| Workflow | **Add damage buttons to chat message** | Set to **None** to suppress the extra damage application buttons on Midi roll messages. |
| Workflow | **Auto apply item effects** | Set to **Apply effects do not show button**. Midi applies the effects and hides the D&D 5e effect tray on its item cards. |
| Mechanics | **Wait for damage application** | Enable it so follow-up automation sees the applied HP changes. |
| Mechanics | **Activation Cost Automation** | Select **Auto trigger self targeted activities**. MMM requires this for Meditative Trance’s equipped-potion reminder. Midi reads the activations from the short-rest chat result. |
| Concentration | **Force a concentration save when damage taken** | **Roll Concentration Item** (required by MMM). |
| Misc | **Display Confirm Roll Button** and **Autocomplete workflow if required** | Use **No confirmation** and enable autocomplete for the workflow CPR expects. |

**Auto target on template draw** is a table preference. **Walls Block** works for ordinary templates when walls should block targeting. Avoid the **Ignore Incapacitated/Dead** variants for workflows that should include downed creatures, such as Resuscitation Bomb. Some activities also set their own targeting.

Keep D&D 5e’s concentration tracking active by leaving **Disable concentration tracking** unchecked. **Check PLAYER reactions** and **Check NPC/GM reactions** control Midi’s built-in reaction prompts. Machinations features with their own prompts, such as Noble Sacrifice, use their own trigger and prompt routing.

## Can the GM decide when to end Concentration?

Enable **Review Concentration Loss** in **Configure Settings → Moto’s Meticulous Machinations**. In Midi-QOL’s **Workflow Settings → Concentration**, use **Roll Concentration Item** and turn off **Remove concentration on failed concentration save**, **Remove concentration when incapacitated status applied**, or both. Each unchecked option lets MMM ask the active GM about that event. Leave an option checked to keep Midi’s automatic behavior for it.

The GM can choose **End Concentration** or **Keep Concentrating**. Closing the dialog keeps Concentration. These prompts stay open until the GM answers or closes them, and play can continue while they are open. Midi’s separate **Remove concentration when effects removed** setting still controls cleanup when a spell’s effects or templates are removed.

## Which other CPR settings matter?

- Keep **Condition Resistance and Vulnerability** enabled for effects that use CPR’s conditional keys, such as Hunter’s Zeal against cursed targets.
- **Enable Effect Interface** is needed for CPR’s Effects sidebar and its custom status definitions. The optional Machinations Bleeding Out system registers its own status.
- For animations, enable **Sequencer** and the JB2A pack that supplies the chosen effect. Open the item’s Medkit **Configuration** tab to check its animation toggle and asset path where available. **Enable CPR Animations** controls CPR’s own optional visuals.
- **Exploding Heals** is a CPR house rule for all healing rolls. Enable it if your table wants dice to explode, including the dice-based Heal variant.
- **Display Development Tools**, **Enable Embedded Macros Editing**, and **3rd Party Content** can stay at your usual settings. Selecting Machinations under **Additional Compendiums** makes its packs available to the Medkit.

## How do I switch to MMM Counterspell?

1. Open the **2024 Counterspell** spell on each caster’s sheet. Apply the **Machinations Spells** automation in its CPR Medkit.
2. If Gambit’s Premades is enabled, turn off its **Enable Counterspell** setting. MMM defers while Gambit’s Counterspell automation is enabled.
3. In Midi-QOL, enable **Auto check Saves** and set **Enforce Reactions** to track the characters and NPCs who can use Counterspell.

MMM offers Counterspell in active combat when a creature of opposing disposition visibly casts a spell within 60 feet. An accepted cast spends its Reaction and uses the selected spell slot, Pact Magic slot, or innate use. Counterspells can themselves be countered. The interrupted spell’s actual slot is refunded when it was cast with one.

**Counterspell (Manual Save)** rolls against the selected target. If you use it instead of the automatic prompt, adjudicate the interruption of the original action at the table.

Enable **Free Counterspell Against Spell Attacks** in MMM’s world settings to cover spell attacks from weapons and features. Free offers require opposing Friendly and Hostile tokens. The attempt skips spell-slot consumption and spends the Reaction when it stops the attack. Limited innate uses still apply. The setting starts off.

## Can numbered NPC recharges reset at the start of combat?

Enable **Refill NPC Recharges at Combat Start** in MMM’s world settings. Starting combat silently refills spent item and activity uses that have a numbered recharge, such as **Recharge 5–6**, on participating NPCs. Rest, daily, and other use recovery still follow their normal rules.

Enable **Automatically Roll PC Recharges** to give player characters the same turn-start recharge rolls as NPCs. This follows D&D 5e’s **Configure Combat → NPCs → Recharge Abilities** setting, including silent mode. Both MMM options default to off.

## How do I show pending Vex targets?

Open **Configure Settings → Moto’s Meticulous Machinations → Configure Weapon Masteries**. CPR’s weapon mastery automation must be enabled for the attacker.

- **Paired tinted icons** is the default. The attacker and target get matching reticles. The effect names show who has Vex against whom.
- **Private pulse and marker** requires Sequencer. The attacking player sees a short pulse over a visible target and a steady reticle while controlling the attacker’s token. A GM sees this visual for Vex attacks they make with GM-controlled creatures. If Sequencer is disabled, this mode uses paired icons.
- **CPR default** uses CPR’s usual display.

The setting applies to new Vexes. CPR continues to grant, spend, and expire the pending advantage.

## How does Severed Reaction track the extra Reaction?

Drinking the potion adds **Boon: Severed Reaction** to the recipient’s sheet. In **Midi-QOL → Workflow Settings → Reactions**, set **Enforce Reactions** to an option that tracks the affected actors. **Record Attacks of Opportunity** also needs to track them if weapon attacks made off-turn should count as Reactions. Times Up resets the allowance at the start of the next combat round. On the second recorded use, MMM subtracts half the actor’s level, rounded down, from current HP. A legacy **Boon: Severed Reaction** that sets the same Midi allowance works with the HP automation.

## Should I turn off Midi-QOL’s automatic 0 HP status?

Only if you want Machinations to run your Bleeding Out rules. **Manage Bleeding Out** defaults to off. With it off, keep your current Midi-QOL or CPR dying setup. Noble Sacrifice can still offer its reaction on a drop to 0 HP or a third recorded failure, and it defers to legacy hooks that already offer it.

To switch to the Machinations system:

1. If you registered a custom **Bleeding Out** in CPR, open the **Effects** sidebar, right-click its definition, and choose **Remove from Status Effects**.
2. In **Midi-QOL → Workflow Settings → Mechanics**, find **Add effect when HP = 0**. Set the rightmost dropdown to **Do Not Update**. The **Player Controlled** and **GM Controlled** dropdowns select status names.
3. In **Configure Settings → Moto’s Meticulous Machinations**, enable **Manage Bleeding Out** and reload. Make the switch between encounters so effects already applied by the old setup can finish under that setup.

Machinations applies Bleeding Out when a creature drops to 0 HP and prompts the owner or GM for turn-start death saves. Use **Yes + damage card** if you want Machinations to count damage-caused failures automatically. With **No + damage card**, adjudicate those failures at the table. If the legacy CPR status is still registered or Midi’s automatic status is still active, Machinations warns the GM and stays in compatibility mode.

## How do I change the Bleeding Out icon?

Open **Configure Settings → Moto’s Meticulous Machinations → Bleeding Out Image** and select an image with the file picker. Save and reload. The icon appears on newly applied Machinations Bleeding Out effects. Leave the field blank to use Foundry’s blood icon. If your world uses a custom CPR Bleeding Out status, edit its image in CPR’s Effects sidebar.

With **Active Token Effects** enabled, check **Use Bleeding Out Image as Token Art** to use that same image as the token’s texture. Newly applied Bleeding Out effects set both texture scales to 1.6 and release the overrides when the effect ends.

## What happens if a player leaves an automation dialog open?

Supported prompts such as Weavebend, Corrupting Ichor, Marrow Transplant, Guardian Coil, and Hex Slinger’s **Just Select** picker use Midi-QOL’s **Reaction check timeout** for player decisions. MMM uses 30 seconds if that setting is zero or unset. If a player times out or disconnects, MMM closes their prompt and sends the decision to the active GM. **GM Fallback** identifies who was asked first. GM prompts wait for a response. For Weavebend, the remaining decisions stay with the GM after a handoff.

## How do I set up a permanent companion?

Import the matching actor from **Machinations Companions** into the world’s **Actors** sidebar. Use **Bind Permanent Drake**, **Bind Permanent Defender**, or **Bind Permanent Steed** on the character’s automated feature, then select the imported actor. Place linked tokens from that same sidebar actor in each scene where you need the companion. Use **Refresh Bond** for manual synchronization. Enable **Rideable** for supported mount and dismount activities.
