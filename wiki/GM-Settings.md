# GM settings

[Wiki home](Home.md) · [Catalog](Catalog.md) · [FAQ](../FAQ.md)

Open **Configure Settings → Moto’s Meticulous Machinations**. Expand any section to see its controls. Searching opens matching sections, and clearing the search restores the sections you had open. **Save Changes** includes edits in collapsed sections. Use the individual item’s **Medkit → Configuration** for its own options.

| Section | What you’ll find |
| --- | --- |
| [Encounters & Combat Tracker](#encounters--combat-tracker) | Encounter setup, tracker behavior, Dead turns and ammunition reminders |
| Dialogs, Chat & Sound | Enhanced Dialogs, spell previews, chat card titles and pending dialog sound |
| Reactions | [Reaction icons and HUD controls](#reaction-used-on-the-token-hud), requests for help and free Counterspell |
| Health & Conditions | Bleeding Out and its artwork, Concentration review, spell curses and special conditions |
| Rules & Weapon Masteries | Weapon masteries, hero points and point-blank cones |
| CPR, Compendiums & Summons | MMM pack priority, [custom Medkit colors](#custom-medkit-colors), [Medkit shortcuts](#medkit-shortcuts) and CPR summon art |

## Encounters & Combat Tracker

Each of these seven world settings starts off. If you used the standalone encounter script, disable it and reload connected clients before enabling the MMM options. The old script replaces the tracker’s grouping method until the page reloads.

| Setting | What happens when enabled |
| --- | --- |
| Exclude 0 HP Tokens Before Combat | When a GM adds combatants before round one, tokens at exactly 0 HP stay out, including unconscious PCs. Once combat starts, they can join. |
| Link Combat to the Viewed Scene | Starting combat links it to the scene the GM is viewing. With no viewed scene or a combatant from another scene, the GM gets a warning and combat starts with its existing link. |
| Deselect Tokens on Encounter Creation | Clear each GM’s token selection shortly after a new encounter is created. |
| Open Combat Tracker Automatically | Open the floating tracker for everyone on encounter creation, before round one. |
| Close Combat Tracker Automatically | Close the floating tracker for everyone when any encounter is deleted, even if other encounters remain. |
| Skip Dead Combatants | When advancing, the active GM’s client waits half a second after a Dead creature’s turn begins, then advances if it is still Dead and still has the turn. Rewinding leaves the turn open. |
| Show Combatants Individually | Show individual rows in the sidebar and floating tracker. Shared initiative and turn order stay intact. |

**Skip Dead Combatants** checks the Dead status. Unconsciousness and 0 HP alone still allow a turn. Start-of-turn effects can run before MMM advances. Foundry’s **Skip Defeated** operates separately and may bypass a turn entirely. MMM stops advancing if no living combatant can take a turn.

## First session checklist

| Setting | Starting behavior | Why change it |
| --- | --- | --- |
| Prefer MMM before all others | Off | Give enabled MMM sources first priority when CPR finds more than one match. |
| Custom Medkit Colors | Off | Identify applied MMM automations, configurable custom items and available updates by their Medkit icons. |
| Medkit Shortcuts | Off | Give GMs direct access to Embedded Macros, Dev Tools and Generic Features from an item sheet. |
| Combat Ammunition Reminder | Off | Show players their ammunition and give the GM a [starting inventory report](Items-and-Ammunition.md#combat-ammunition-reminder). |
| Countercharm Reaction Requests | Off | Let a creature that failed a save against charm or fear request a Bard’s help. |
| Flash of Genius Reaction Requests | Off | Let a player [ask an artificer for help](Combat-and-Reactions.md#flash-of-genius) when a bonus could rescue a failed save with a known DC. |
| Deft Deflection Reaction Requests | Off | Let the ally who was hit request help first. By default eligible Gunslingers get the prompt directly. Set HP limits, minimum success chance, character restrictions and reserved Risk Dice in the feature's Medkit. |
| Free Counterspell Against Spell Attacks | Off | Offer [2024 Counterspell against spell attacks from weapons and features](../FAQ.md#how-do-i-switch-to-mmm-counterspell). The attempt costs no slot and spends the Reaction only if it stops the attack. Limited innate uses still apply. |
| Pending Dialog Sound | Silent | Play a sound once for everyone when a waiting notice appears in chat. Choose a local audio file or enter an audio URL. Clear the field to silence it. |
| Configure Special Conditions | Default effect names | [Match your world’s Active Effect names](#special-conditions) for madness, Mummy Rot, and drains. |
| Enhanced Dialogs | Off | Give reaction menus, optional bonuses, activity choices, and roll dialogs a common appearance while keeping controls and shortcuts. |
| Cast Activity Spell Tooltips | Off | Preview a spell by hovering over its Cast option in the activity picker. Works independently of Enhanced Dialogs. |
| Activity-Only Chat Card Titles | Off | Show just the activity name and its icon on new chat cards when Midi-QOL’s Display Activity Name is checked. |
| Review Concentration Loss | Off | Ask the GM before ending Concentration for selected events. |
| Manage Bleeding Out | Off | Use MMM’s 0 HP handling and turn-start death saves. |
| Configure Hero Points | Reminders off | Send private reminders to eligible players who have points left. |
| [Configure Reaction Icons](#reaction-used-on-the-token-hud) | Off | Show remaining Reactions on tokens, the combat tracker, the actor’s Effects tab and Visual Active Effects. Correct the count from the token HUD. |
| Configure Weapon Masteries | Paired Vex icons, both optional groups off | Choose Vex markers and configure homebrew and third-party masteries. |
| CPR Summon Token Art | Bundled art | Keep CPR’s defaults or use installed JB2A animations for supported summons. |

## Custom Medkit Colors

Under **CPR, Compendiums & Summons**, enable **Custom Medkit Colors** for the whole world. If you used the standalone Configurable Custom Medkit script, disable it and reload connected clients first. Its forced colors can override MMM.

| Medkit icon | Meaning |
| --- | --- |
| Turquoise | The item uses an up-to-date MMM automation. |
| Turquoise with a blue dot | The MMM automation also has configuration options. |
| Blue | Another custom automation has configuration options. CPR also uses blue for its own configurable automations. |
| Orange | CPR found an update for an MMM automation or another configurable custom automation. |

The colors appear in the item Medkit, the D&D 5e item sheet’s header menu and the Tidy5e Classic and Quadrone item headers. MMM checks the applied source, so having an MMM option available in the menu alone won’t turn the icon turquoise. CPR keeps its own colors for its automations and unverified versions. Changing this setting only affects the display.

## Medkit Shortcuts

Enable **CPR, Compendiums & Summons → Medkit Shortcuts** and save changes. This world setting starts off and affects only GMs. If you already use the standalone Medkit shortcut world script, disable it and reload each GM’s client first to avoid handling clicks twice.

Open an item sheet and use its **Medkit** entry in the header menu or the Medkit button on a Tidy5e sheet.

| Mouse action | What opens |
| --- | --- |
| Left-click | The usual CPR Medkit. |
| Right-click | The item’s **Embedded Macros** editor. |
| Shift + left-click | **Dev Tools** for this Medkit window only. CPR’s Dev Tools setting stays unchanged. |
| Shift + right-click | **Generic Features** for an NPC-owned item. For other items, the Medkit opens normally and MMM explains why the tab is unavailable. |

The shortcuts work independently of Custom Medkit Colors. Actor, activity and Active Effect Medkits keep their usual controls.

## Concentration

Leave D&D 5e’s Concentration tracking active. In **Midi-QOL → Workflow Settings → Concentration**, choose **Roll Concentration Item**. Enable **Review Concentration Loss** in MMM. For each cause you want to review, turn off its automatic removal in Midi.

- For a failed save, uncheck **Remove concentration on failed concentration save**.
- For incapacitation, uncheck **Remove concentration when incapacitated status applied**.

Leave a cause checked to keep Midi’s automatic handling for it. When the GM gets a prompt, **End Concentration** removes it and **Keep Concentrating** preserves it. Closing the prompt also preserves it. Midi’s separate cleanup when effects are removed still applies.

## Bleeding Out

Make the change between encounters. Set the rightmost **Add effect when HP = 0** selector in Midi’s **Workflow Settings → Mechanics** to **Do Not Update**. Avoid a second status with the same name. Enable **Manage Bleeding Out** and reload.

At 0 HP, MMM applies Bleeding Out and Prone. The owner or GM rolls a death save at the start of the turn. If the counters and HP do not change after the roll, the turn stays open and the GM receives a warning. With **Yes + damage card**, damage can count failures automatically. With **No + damage card**, adjudicate those failures manually.

If you already have a 0 HP workflow you like, leave this option off. [Status conflicts](../FAQ.md#should-i-turn-off-midi-qols-automatic-0-hp-status) · [Custom icon and optional token art](../FAQ.md#how-do-i-change-the-bleeding-out-icon)

## Reaction icons and Vex

### Reaction Used on the token HUD

In MMM’s world settings, open **Reactions → Configure Reaction Icons**, check **Enable multi-reaction icons** and click **Save**. This starts off. In **Midi-QOL → Workflow Settings → Reactions**, make sure **Enforce Reactions** tracks the actors you want to adjust.

GMs and actor owners can right-click a token, open its status effects and use the **same Reaction Used icon** to correct the count.

- **Left-click** to mark one Reaction spent. Click again to spend another, up to the creature’s maximum.
- **Right-click** to restore one Reaction. Keep going to clear the marker when all Reactions are available again.
- **Hover** over the active icon to see the exact number spent and remaining.

For a creature with three Reactions, the default lightning icon changes with each click.

| Reactions spent | Reactions left | Token marker |
| --- | --- | --- |
| 0 | 3 | None |
| 1 | 2 | Blue · Icon 3 |
| 2 | 1 | Purple · Icon 2 |
| 3 | 0 | Red · Icon 1 |

Marked one too many? Right-click the red icon once to go back to purple and restore one Reaction. A creature with **Boon: Severed Reaction** starts with two Reactions, so it goes straight to purple on the first spend. A creature with one goes straight to red. Blue covers **two or more left** after a spend.

**Manual corrections change Midi-QOL’s count** without charging or refunding HP or Focus. Use the feature itself during normal play so its costs apply. Changing the icons never grants extra Reactions.

To customize each icon, choose a Foundry image path or HTTP(S) URL and a tint. Clear a path to use the lightning icon. Clear a tint to restore its default color while keeping the image. **Reset icons** restores all three paths and tints when you save. Turning the setting off restores the original artwork and Foundry’s usual status controls.

### Vex and optional masteries

**Configure Weapon Masteries** changes the way CPR’s pending Vex is displayed. Paired icons share a color across attacker and target. The private marker mode uses Sequencer and falls back to paired icons without it. Select **CPR default** to use CPR’s own display. Changes affect new Vexes. Leaving private mode hides existing private markers immediately. [Vex details](../FAQ.md#how-do-i-show-pending-vex-targets)

Homebrew covers Attrition and Ethereal. Third-party covers Brutal and Scatter. Each group remembers its selections while disabled. Disable the matching standalone world script before enabling a mastery in MMM. [Optional masteries and Tactical Master](../FAQ.md#how-do-i-configure-optional-weapon-masteries)

## Spell curses

Each supported spell has an **Apply Cursed** checkbox under **Mechanics** in its CPR Medkit. It starts unchecked. **Force Cursed on Supported Spells** under **Health & Conditions** also starts off. Enabling it overrides all nine checkboxes for new effects. Switching it off restores the individual choices. Existing effects keep the choice in force when applied.

The supported spells are Angrboda’s Fury, Weave Detonation, Vile Necrosis, Grievous Wounds, Ray of Enfeeblement (failed save only), Siphon Time (Time Stolen only), Bone-Chilling Smite, Wilting Smite and Contagion.

Cast **Remove Curse** on a creature or toggle Cursed off on that creature to end its marked spell effects. Curing Contagion this way skips its poison recovery save. Normal ways of treating Poisoned still use the save.

## Special conditions

Open **Configure Special Conditions** if your table uses different Active Effect names. For example, if your short-term madness effect is named **Fleeting Madness**, enter that name so Chi-Balancing Tea can recognize it. Matching ignores capitalization. Leave a field blank to use its default.

| Condition | Default effect name |
| --- | --- |
| Short-term madness | Lesser Madness |
| Long-term madness | Greater Madness |
| Mummy Rot | Mummy Rot |
| Max HP drain | HP Drained |
| Ability drain | Ability Drained |

## Table rules and visuals

- **Cinematic Hero Points.** Choose a tracker and reminder events. Players and the GM still award and spend points manually. [Tracker setup](../README.md#optional-cinematic-hero-points)
- **Point-Blank Volumetric Cones.** This option starts off and appears with Levels – Volumetric Templates active. On gridless scenes it checks nearby tokens crossed by both edges of a caster-anchored cone, including elevation and collision checks. It does not run in active 3D preview.
- **CPR Summon Token Art.** Custom token art takes priority over placeholder replacements. [Art modes](../README.md#cpr-summon-token-art) · [Creature-by-creature defaults](../defaultTokens.md)
- **Enhanced Dialogs.** When the roll offers a thrown attack, an amber panel draws attention to the Attack Mode selector. [Affected controls](../README.md#enhanced-dialogs)
