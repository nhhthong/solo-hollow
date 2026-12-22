# Ant Knight

Small knight. Giant bugs. Carry what you beat.

A 2D boss-fighting game for the browser. You are an ant with a needle spear and a leaf shield, and everything else in the ruins is bigger than you. Block at the last moment and your next stab does triple damage. Beat a boss and you carry a piece of it into the next fight, the way an ant would. Built with [Phaser 3](https://phaser.io) and plain ES modules, with no build step.

**[Play the demo](https://nhhthong.github.io/solo-hollow/)** on a computer or a phone, in English or Vietnamese.

![The knight slashing at the Horsefly Butcher in the Drowned Marsh](docs/images/fight.jpg)

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | `←` `→` or `A` `D` | stick left or right |
| Jump | `↑`, `W` or `Space` | stick up, or the arrow button |
| Stab | `J`, three in a row for a flurry | spear button |
| Block | hold `K` | hold the leaf button |
| Perfect block | raise the shield just before a hit lands | the same |

The first fight, a straw dummy, teaches all of these. Turn the phone sideways to play full screen.

![Touch controls on a phone](docs/images/phone.jpg)

## Bosses and trophies

Each boss has four phases, its own trick and a trophy. You carry one trophy at a time; choose it under **Bosses**.

| Boss | What to watch for | Trophy | Art |
|---|---|---|---|
| Straw Dummy | Nothing: it is there to train on | none | greybox |
| Beetle Warlord | Its charge gets the horn stuck in the wall | Horn Guard: blocking costs half the guard | sprites |
| Horsefly Butcher | Its lance makes you bleed, its mud slows you | Blood Needle: a riposte heals 8 | sprites, own arena |
| Frog Ronin | The dash comes 300 ms after the blade glints | Ronin's Patience: the first stab after a pause does double | greybox |
| Wasp Shinobi | Only the real one casts a shadow | Paper Wings: jump again in the air | greybox |
| Firefly Matriarch | The arena goes dark; read the lamp's flashes | Last Lamp: survive one killing blow a fight | greybox |

A greybox boss is fully playable and drawn as simple shapes until its art is made.

The game keeps your best time and rank for each boss and difficulty in the browser. **Reduce flashes** dims the hit lights and replaces the firefly's flashes with steady light and symbols.

## Run it locally

You need Node.js 18 or newer.

```bash
npm install
npm run serve    # http://127.0.0.1:4173
```

Phaser itself comes from a CDN (a second one if the first fails), so the page needs a connection.

## Test

```bash
npm test                           # unit tests: rules, bosses, sprite sheets (Vitest)
npx playwright install chromium    # once
npm run test:e2e                   # the real game in Chromium (Playwright)
```

Set `CHROMIUM_PATH` to use a Chromium you already have.

## Find your way in the code

| Path | Holds |
|---|---|
| `src/logic.js`, `src/swing.js`, `src/hpbar.js` | the knight's rules and all tuning numbers, no Phaser |
| `src/trophies.js`, `src/progress.js`, `src/lang.js` | trophies, the player's save, every text in both languages, no Phaser |
| `src/boss/` | the boss simulation: loop, `mechanics/`, one file per boss in `defs/` |
| `src/boss/view/`, `src/boss/art/` | how a fight is drawn |
| `src/scene.js` | wires the knight, input, HUD and backdrop together |
| `src/juice.js`, `src/fx.js`, `src/sound.js` | what a moment feels like: lights, freezes, sound |
| `src/menu.js`, `src/pad.js`, `src/style.css` | the HTML around the canvas: menu, touch controls |
| `src/tutorial.js` | the first fight |
| `tests/` | `unit/` and `e2e/` |
| `tools/` | Python scripts that turn raw art into sprite sheets |

More detail:

- [Gameplay and tuning](docs/gameplay.md): combat rules, health bar, dev keys, adding a boss
- [Art pipeline](docs/art.md): sprite sheets, parallax layers, how to rebuild them
- [Boss designs](documents/bosses/README.md) (Vietnamese)
- [Architecture decisions](docs/adr/) and the [glossary](GLOSSARY.md)

## Deploy

Every push to `main` runs the unit tests, then publishes the game through `.github/workflows/pages.yml`. The repository's **Settings → Pages → Source** must be set to **GitHub Actions** once.

## Credits

The slash and hit lights are made from [Kenney's Particle Pack](https://kenney.nl/assets/particle-pack) (CC0).

The menu fonts are [Alegreya SC](https://github.com/huertatipografica/Alegreya) and [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans) by Huerta Tipográfica, under the SIL Open Font License ([copy](assets/fonts/OFL.txt)).

`.claude/skills/` holds a copy of the Claude Code skills from [nhhthong/skills](https://github.com/nhhthong/skills); see [SOURCE.md](.claude/skills/SOURCE.md) for the commit and how to update.
