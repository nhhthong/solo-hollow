# Ant Knight

**Small knight. Giant bugs. Carry what you beat.**

A 2D boss-fighting game for the browser, on a computer or a phone, in English or Vietnamese. Nothing to install.

### ▶ [Play now](https://nhhthong.github.io/solo-hollow/)

[![The ant knight's golden riposte lands on the Horsefly Butcher](docs/images/fight.jpg)](https://nhhthong.github.io/solo-hollow/)

| Touch controls | Bosses, records and trophies |
|---|---|
| ![A slash lands on the Beetle Warlord, with the touch controls on screen](docs/images/phone.jpg) | ![The menu: six fights, three difficulties, the trophy you carry](docs/images/menu.jpg) |

## How to play

| Action | Keyboard | Touch |
|---|---|---|
| Move | `←` `→` or `A` `D` | stick left or right |
| Jump | `↑`, `W` or `Space` | stick up or arrow button |
| Stab | `J` | spear button |
| Block | hold `K` | hold the leaf button |

- **Flurry:** the third stab in a row becomes five.
- **Perfect block:** raise the shield just before a hit lands. You take no damage, and your next stab does triple.
- **Trophies:** each boss you beat leaves you a power. You carry one at a time.

The first fight teaches the moves.

## Bosses

| Boss | Watch for | Trophy |
|---|---|---|
| Beetle Warlord | a charge that gets its horn stuck in the wall | blocking costs half the guard |
| Horsefly Butcher | a lance that makes you bleed, mud that slows you | a riposte heals 8 HP |
| Frog Ronin | a dash 300 ms after the blade glints | the first stab after a pause does double |
| Firefly Matriarch | darkness, and a lamp that flashes the next attack | survive one killing blow a fight |

A fifth boss, the Wasp Shinobi, stays hidden until its art is done. With `?dev=1` in the address, key `O` starts it.

If flashing lights bother you, turn on **Reduce flashes** in the menu.

## Development

Built with [Phaser 3](https://phaser.io) and plain ES modules, with no build step. You need Node.js 18 or newer.

```bash
npm install
npm run serve      # http://127.0.0.1:4173
npm test           # unit tests
npm run test:e2e   # the game in Chromium; first run: npx playwright install chromium
```

Every push to `main` runs the unit tests and publishes the game to GitHub Pages.

| Read | For |
|---|---|
| [Gameplay and tuning](docs/gameplay.md) | combat rules, dev keys, adding a boss |
| [Code layout](CLAUDE.md#5-architecture--code-quality) | what each file and folder holds |
| [Art pipeline](docs/art.md) | rebuilding the sprite sheets |
| [Boss designs](documents/bosses/README.md), [decisions](docs/adr/), [glossary](GLOSSARY.md) | the full rules and reasons, in Vietnamese |

## Credits

- Slash and hit lights: [Kenney's Particle Pack](https://kenney.nl/assets/particle-pack), CC0
- Sound effects: [earshot](https://github.com/Leonxlnx/earshot) by Leon Lin, MIT ([notice](assets/AUDIO-LICENSES.md))
- Boss music: [Epic Boss Battle](https://opengameart.org/content/boss-battle-music) by Juhani Junkala (SubspaceAudio), CC0
- Menu fonts: [Alegreya](https://github.com/huertatipografica/Alegreya) by Huerta Tipográfica, [SIL OFL](assets/fonts/OFL.txt)
- Claude Code skills in `.claude/skills/`: [nhhthong/skills](https://github.com/nhhthong/skills), see [SOURCE.md](.claude/skills/SOURCE.md)
