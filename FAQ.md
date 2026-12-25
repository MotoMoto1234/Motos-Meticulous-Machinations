# Moto’s Meticulous Machinations FAQ

[V13 wiki](wiki/Home.md) · [Find an automation](wiki/Catalog.md) · [First session walkthrough](wiki/Getting-Started.md)

## What do I need to install?

Enable **Moto’s Meticulous Machinations**, **Cauldron of Plentiful Resources (CPR)**, **Midi-QOL**, **Dynamic Active Effects (DAE)**, **Times Up**, **SocketLib**, and **libWrapper** in your D&D 5e world. Keep **Enable Times Up** checked in the Times Up settings so timed effects expire. Keep an active GM connected during play so automations can update actors that players do not own.

The 1.0.5 development versions are Foundry **13.351**, D&D 5e **5.2.5**, Midi-QOL **13.0.74**, CPR **1.5.55**, DAE **13.0.34**, and Times Up **13.1.9**. See [compatibility](README.md#compatibility) for the minimum versions.

I’m not testing D&D 5e **5.3.3** myself. If you run into a compatibility issue, please [report it](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues) with steps to reproduce it. I expect most fixes to be straightforward.

## How do I get the automations into my game?

1. When a GM opens the world, MMM registers **Machinations Items**, **Machinations Spells**, **Machinations Class & Subclass Features**, **Machinations Species Traits**, and **Machinations Feats** in CPR. Newly registered packs follow existing sources. MMM leaves **Machinations Companions**, **Monster Bits**, and **Machinations Granted Items** alone.
2. To put the five automation packs first, enable **Configure Settings → Moto’s Meticulous Machinations → Prefer MMM before all others**. This world setting starts off. CPR searches lower numbers first, so you may see zero or negative priorities. Turning the setting off restores the previous priorities. To disable a pack, uncheck it under **Cauldron of Plentiful Resources → Compendium Options → Additional Compendiums**. It stays unchecked on reload.
3. Open an existing item, spell, or feature on an actor’s sheet. Click its **CPR Medkit**, choose the Machinations entry under **Selected Automation**, and click **Apply**. Use the Medkit’s update button when it reports a newer automation.

Monster Bits entries include their item descriptions. The other packs ship with blank descriptions. Applying automation through the Medkit keeps the existing item’s description and replaces its activities and effects, so save a copy first if you want to keep your changes to those fields.

If the Medkit cannot find a match, check the item’s name, document type, and **2014/2024** rules in its source details. The Medkit can also report a match under the other rules version. If the source is visible but the player cannot apply it, have the GM apply it or check CPR’s **Medkit Apply Automation Permissions** and **Medkit Update Automation Permissions**.

## Why does Touch of Death have no update button?

CPR checks the saved name and pack. MMM’s Dark Gift is now **Touched by Vecna** in **Machinations Feats**. Rename only the existing gift on the actor, then [apply Medkit 1.3](wiki/Getting-Started.md#touched-by-vecna). Leave the class feature named **Touch of Death** alone.

## How do distances work on metric scenes?

MMM uses D&D 5e’s conversion of **5 ft to 1.5 m**. A 30 ft effect reaches 9 m, or six squares on a 1.5 m grid. Use the unit shown in the prompt. Some metric placement tools show the maximum range and check the destination when you place it, without a live color change.

## I found descriptions in MMM. Where did they come from?

I create the features in **Monster Bits** and write their descriptions. Some use rules from the D&D System Reference Document 5.2. I share my original material under [MMM’s MIT license](LICENSE). See the [SRD 5.2 attribution and CC BY 4.0 license](NOTICE.md) for the adapted material.

Some automations also write short instructions and reminders during play. **Acidlight** explains how to target the temporary **Snuff Out** action, **Maelfa’s Quickened Class** shows when a lesson expires, and **Shielding Word** shows how many temporary hit points the ward granted and when they expire. These messages explain what to do in Foundry or show the outcome of an automation. I write them in my own words based on the underlying rules.

If you spot wording that appears to reproduce published text, please open an issue with the item name, the passage, and where it comes from so I can review it.

## Which Midi-QOL settings should I use?

Start with **Enable roll automation support** in Midi-QOL’s main settings. It is a client setting, so check it on the GM client and each player’s client. The rest are in **Workflow Settings**.

For spells granted by items, MMM also requires **Display in Spellbook** on the granting item’s D&D 5e **Cast** activity. Use the resulting entry under **Spells → Additional Spells**.

| Tab | Setting | Suggested value |
| --- | --- | --- |
| Misc | **Add item on use macro to sheet** and **Add actor on use macro to sheet** | Enable both for macro execution. |
| Player and GM | **Auto roll attack** | Enable it in both tabs. |
| Player and GM | **Auto roll damage** | Set both to **Damage Roll Needed** so Midi rolls damage when the workflow calls for it. |
| Workflow | **Require targets to be selected** | **Required.** Select **Always** for targeted activities both in and out of combat. |
| Workflow | **Auto check if attack hits target** | **Required.** Pick a **Check** option. Choose who sees the result to suit your table. |
| Workflow | **Auto check Saves** | Pick an enabled **Save** option so automations can distinguish failed and successful saves. You can still prompt players to roll their saves. |
| Workflow | **Auto apply damage to target** | **Required.** Use **Yes + damage card** for automatic application or **No + damage card** to apply damage and healing from Midi’s card yourself. For example, Paralyzing Ammunition requests its save during the weapon workflow in both modes. |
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

## How do I set up Mislead?

MMM’s **Cast Mislead (GM Only)** activity is for a GM-controlled caster. The GM prepares the switch privately while players see a decoy spell in chat.

1. Enable **Sequencer** to cover the token swap. Mislead applies **Inaudible** automatically if your world provides that status.
2. In the world’s **Actors** sidebar, create or import exactly one NPC named **Combat Dummy**. Check the spelling and capitalization. A compendium entry alone won’t work.
3. Place the caster’s token on the active scene. Apply the **Machinations Spells** Medkit to **Mislead** and cast it as GM.
4. Click **Choose Hidden Destination** and select where the real caster should appear. The double stays in the original space. MMM uses the NPC as a template and leaves the sidebar actor unchanged.

Use **Direct Double**, **View Through Double**, or **End Mislead** on the spell. The decoy spell shown to players grants no mechanical benefits.

## How do I switch to MMM Counterspell?

1. Open the **2024 Counterspell** spell on each caster’s sheet. Apply the **Machinations Spells** automation in its CPR Medkit.
2. If Gambit’s Premades is enabled, turn off its **Enable Counterspell** setting. MMM defers while Gambit’s Counterspell automation is enabled.
3. In Midi-QOL, enable **Auto check Saves** and set **Enforce Reactions** to track the characters and NPCs who can use Counterspell.

MMM offers Counterspell in active combat when a creature of opposing disposition visibly casts a spell within 60 feet. An accepted cast spends its Reaction and uses the selected spell slot, Pact Magic slot, or innate use. Counterspells can themselves be countered. The interrupted spell’s actual slot is refunded when it was cast with one.

**Counterspell (Manual Save)** rolls against the selected target. If you use it instead of the automatic prompt, adjudicate the interruption of the original action at the table.

Enable **Free Counterspell Against Spell Attacks** in MMM’s world settings to cover spell attacks from weapons and features. Free offers require opposing Friendly and Hostile tokens. The attempt skips spell-slot consumption and spends the Reaction when it stops the attack. Limited innate uses still apply. The setting starts off.

## How do I show pending Vex targets?

Open **Configure Settings → Moto’s Meticulous Machinations → Configure Weapon Masteries**. CPR’s weapon mastery automation must be enabled for the attacker.

- **Paired tinted icons** is the default. The attacker and target get matching reticles. The effect names show who has Vex against whom.
- **Private pulse and marker** requires Sequencer. The attacking player sees a short pulse over a visible target and a steady reticle while controlling the attacker’s token. A GM sees this visual for Vex attacks they make with GM-controlled creatures. If Sequencer is disabled, this mode uses paired icons.
- **CPR default** uses CPR’s usual display.

The setting applies to new Vexes. Leaving private mode hides existing private markers immediately. CPR continues to grant, spend, and expire the pending advantage.

## How do I configure optional weapon masteries?

Open **Configure Weapon Masteries**. Homebrew covers Attrition and Ethereal. Third-party covers Brutal and Scatter. Each group starts off with both choices checked. Turning a group off keeps its selections. Vex markers work independently.

**Disable the matching standalone world script before enabling a mastery in MMM.** Enable the group, keep the individual mastery checked and save. Open the weapon sheet and select the mastery. Existing weapons keep their data.

Attrition reduces maximum HP by half the HP and temporary HP damage calculated for each target, rounded down. The reduction happens at roll completion, even before a GM applies a manual damage card. Reductions stack until a long rest. Reaching zero maximum HP causes death. A long rest clears the reductions without removing Dead.

Brutal lowers the critical threshold by one, to a minimum of 2. On a critical hit it adds one weapon die. For example, if you normally score a critical hit on a 19 or 20, Brutal adds 18 to that range.

Ethereal deals cold damage to the first target when the attack misses every target. The damage equals twice the target’s Charisma modifier, with a minimum of 1. A glancing hit counts as a hit. With manual hit checking, choose **Miss** when prompted to create the damage card. Choosing **Hit** or closing the prompt skips it. A fumble already establishes a miss. Ice Shard has its own Ethereal activity that uses the attacker’s Charisma.

Scatter ignores the disadvantage Midi applies for a nearby enemy. Midi’s proximity settings still determine which enemies count. Long range and other sources of disadvantage still apply. Selecting another mastery in the attack dialog restores the nearby-enemy penalty for that roll.

CPR’s **Weapon Mastery Automation** controls which attackers use CPR masteries. For Tactical Master, choose **Player Only** or **Player & NPC (Homebrew)**. You keep Brutal when it made the attack a critical hit. You keep Scatter when it improved the roll from disadvantage to normal or from normal to advantage. If another penalty still imposed disadvantage, Tactical Master remains available on an eligible hit. Choosing a replacement skips Attrition or Brutal’s extra die.

## How does Severed Reaction track the extra Reaction?

Drinking the potion adds **Boon: Severed Reaction** to the recipient’s sheet. In **Midi-QOL → Workflow Settings → Reactions**, set **Enforce Reactions** to an option that tracks the affected actors. **Record Attacks of Opportunity** also needs to track them if weapon attacks made off-turn should count as Reactions. Times Up resets the allowance at the start of the next combat round. On the second recorded use, MMM subtracts half the actor’s level, rounded down, from current HP. A legacy **Boon: Severed Reaction** that sets the same Midi allowance works with the HP automation.

## Should I turn off Midi-QOL’s automatic 0 HP status?

Only if you enable **Manage Bleeding Out**. It defaults to off. Noble Sacrifice can still trigger when a creature drops to 0 HP or reaches three death-save failures.

1. In **Midi-QOL → Workflow Settings → Mechanics**, set the rightmost **Add effect when HP = 0** dropdown to **Do Not Update**.
2. In **Configure Settings → Moto’s Meticulous Machinations**, enable **Manage Bleeding Out** and reload.

Machinations applies Bleeding Out and Prone when a creature drops to 0 HP. The owner or GM rolls death saves at the start of the creature’s turn. If a roll leaves the counters and HP unchanged, the GM gets a warning and the turn stays open for manual resolution.

Use **Yes + damage card** to count damage-caused failures automatically. With **No + damage card**, adjudicate those failures at the table. If Midi’s automatic status is active or another module has registered the same Bleeding Out status, Machinations warns the GM and leaves its rule off.

## How do I change the Bleeding Out icon?

Open **Configure Settings → Moto’s Meticulous Machinations → Bleeding Out Image** and select an image with the file picker. Save and reload. The icon appears on newly applied Machinations Bleeding Out effects. Leave the field blank to use Foundry’s blood icon.

With **Active Token Effects** enabled, check **Use Bleeding Out Image as Token Art** to use that same image as the token’s texture. Newly applied Bleeding Out effects set both texture scales to 1.6 and release the overrides when the effect ends.

## What happens if a player leaves an automation dialog open?

The spell browser has no time limit. Players can browse until they select a spell or close the window. This applies to Spell Scrolls, Spellwrought Tattoos, the Robe of Useful Items scroll patch, and both Apocalypse Sorcery features that create scrolls. If a player disconnects during a remote inscription request, the active GM can still take over.

Supported prompts such as Weavebend, Corrupting Ichor, Marrow Transplant, Guardian Coil, and Hex Slinger’s **Just Select** picker use Midi-QOL’s **Reaction check timeout** for player decisions. MMM uses 30 seconds if that setting is zero or unset. If a player times out or disconnects, MMM closes their prompt and sends the decision to the active GM. **GM Fallback** identifies who was asked first. GM prompts wait for a response. For Weavebend, the remaining decisions stay with the GM after a handoff.

## How do I set up a permanent companion?

Import the matching actor from **Machinations Companions** into the world’s **Actors** sidebar. Use **Bind Permanent Drake**, **Bind Permanent Defender**, **Bind Permanent Steed**, or **Bind Permanent Spirit** on the character’s automated feature, then select the imported actor. Place linked tokens from that same sidebar actor in each scene where you need the companion. Use **Refresh Bond** for manual synchronization. Enable **Rideable** for supported mount and dismount activities.

See [Permanent companions](wiki/Companions.md) for the matching character features and the Primal Spirit’s commands, revival, and replacement.

## How do I stop seeing Metamagic on every cast?

Open the character’s **Metamagic Settings**, uncheck **Prompt when casting**, and click **Save settings**. Use **Use on next spell** to request the chooser once. To skip just one opening prompt, hold **B** by default when starting the cast. Seeking and Empowered Spell have their own switches. See [Metamagic](wiki/Metamagic.md) for the timing of each option.
