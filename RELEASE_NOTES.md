# Moto’s Meticulous Machinations 1.0.1 for Foundry V13

This update adds seven Gunslinger and Trick Shot automations. The [catalog](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.1/wiki/Catalog.md) now has 861 entries across eight packs, counting variants separately.

## Highlights

- **Dire Gambit and Overkill** restore spent Risk Dice and handle ranged weapon damage without adding the ability modifier twice.
- **Ricochet and Grazing Shot** share one Midi-QOL choice on eligible misses. Using either closes off the other for that attack.
- **Deft Deflection** lets you protect an ally. Filter prompts by the ally’s health, your chance of success and how many Risk Dice you want to keep.
- **Creative Trajectory, Fancy Gunplay and Pinball Shot** handle partial cover, free maneuvers and a chain of up to five attacks.
- **Mislead** no longer warns when the world has no Inaudible status.
- **Elixir of Life Protection** catches more ways an effect can reduce maximum HP.

## Updating from 1.0.0

Back up your world and save any custom activities and effects before applying a Medkit. Update MMM, restart the world and reload all clients. Update existing copies of the following automations through the CPR Medkit where you use them.

| Machinations pack | Updated Medkits |
| --- | --- |
| Class & Subclass Features | Risk **1.2** |
| Spells | Mislead **1.6** |
| Items | Elixir of Life Protection **1.1**, Culling Sickle **1.2** |
| Feats | Touched by Vecna **1.3** |

**Dark Gift owners** should rename the existing **Touch of Death** gift with the **Death Touch** activity to **Touched by Vecna** before applying the update from Machinations Feats. Leave the class feature called Touch of Death alone. [Follow the upgrade steps](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.1/wiki/Getting-Started.md#touched-by-vecna) to keep the existing copy.

## Gunslinger and Trick Shot

Apply **Risk 1.2** and each feature your character has from **Machinations Class & Subclass Features → Gunslinger**. The subclass maneuvers use the same Risk pool. The class identifier is `gunslinger` and the Risk Dice scale is `gunslinger.risk`.

- **Dire Gambit** returns one spent Risk Die when you roll initiative or score a critical hit.
- **Overkill** adds the missing ability modifier on a ranged weapon hit. If the damage formula already includes it, you get 1d8 of the same damage type instead.
- **Creative Trajectory** ignores half and three-quarters cover on ranged weapon attacks. Total cover still applies.
- **Ricochet [Maneuver]** spends a Bonus Action and a Risk Die to reroll a missed attack and add the die. Midi checks for a single-target miss before later cover and reaction adjustments. A hit turned into a miss at that later stage may still qualify for Grazing Shot alone.
- **Fancy Gunplay** offers Gun Spinning once per turn on eligible Performance or Sleight of Hand checks without spending Risk. Free Speed Loader uses an equipped weapon’s Reload activity or lets you handle the reload manually.
- **Deft Deflection [Maneuver]** spends a Reaction and a Risk Die to raise a nearby ally’s AC against one attack. It skips critical hits and, by default, hits the die cannot prevent. The Medkit can limit prompts to characters, allies below half or one-quarter HP, a minimum success chance or a minimum reserve of Risk Dice. Enable **Deft Deflection Reaction Requests** to let the ally ask for help first. By default, eligible Gunslingers get the prompt directly.
- **Pinball Shot** follows a hit with attacks against different targets within 30 feet of the last hit. The chain ends on a miss, when you stop or after five attacks including the first. It recharges on a short or long rest. You can also spend two Risk Dice to restore it.

## Other fixes and improvements

- **Risk** shares the AC check and reaction handling for Skin of Your Teeth and Deft Deflection.
- **Mislead** still applies and removes Inaudible when available. The GM message now reflects whether that status was applied.
- **Elixir of Life Protection** protects against new or increased maximum HP penalties while preserving reductions already in place.
- **Culling Sickle** now uses the D&D 5e identifier `culling-sickle` in place of `new-spell`.
- Unrelated actor updates trigger less work for Primal Spirit, Skinrider’s Trance, Wild Magic, Touched by Vecna, Cinematic Hero Points, Simulacrum Elixir, hostile titan summons and Keys to the Sandcastle.
- The [V13 guides](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.1/wiki/Home.md) cover more combat, Metamagic and GM settings, with a new [Wild Magic guide](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.1/wiki/Wild-Magic.md).

## Install on Foundry V13

Use the [V13 manifest](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/releases/download/latest-v13/module.json) in Foundry Setup to receive V13 updates. This build targets Foundry **13.351** and D&D 5e **5.2.5**. See [setup and dependencies](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/blob/v1.0.1/README.md#compatibility) or [report an issue](https://github.com/MotoMoto1234/Motos-Meticulous-Machinations/issues).
