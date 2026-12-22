# Ant Knight

A 2D boss-fighting game for the browser. You are a small ant with a needle spear and a leaf shield, and everything else in the ruins is bigger than you. Built with [Phaser 3](https://phaser.io) and plain ES modules, with no build step.

**[Play the demo](https://nhhthong.github.io/solo-hollow/)** on a computer or a phone. The game's text is in Vietnamese.

![The knight facing the Horsefly Butcher in the Drowned Marsh](docs/images/fight.jpg)

## Controls

| Action | Keyboard | Touch |
|---|---|---|
| Move | `←` `→` or `A` `D` | stick left or right |
| Jump | `↑`, `W` or `Space` | stick up, or the arrow button |
| Attack | `J` | spear button |
| Block | hold `K` | hold the leaf button |

Turn the phone sideways to play full screen.

![Touch controls on a phone](docs/images/phone.jpg)

## Bosses

Open **Boss** (top right), choose a difficulty and pick a fight. Each boss has four phases and its own trick:

| Boss | What to watch for | Art |
|---|---|---|
| Hình nộm rơm | Nothing: a straw dummy to train on | greybox |
| Độc Giác Đại Tướng (beetle) | Its charge gets the horn stuck in the wall | sprites |
| Mòng Đồ Tể (horsefly) | Its lance makes you bleed, its mud slows you | sprites, own arena |
| Vũ Kiếm Lãng Khách (frog) | The dash comes 300 ms after the blade glints | greybox |
| Ảnh Châm Nhẫn Giả (wasp) | Only the real one casts a shadow | greybox |
| Huỳnh Mẫu Đèn Tàn (firefly) | The arena goes dark; read the lamp's flashes | greybox |

A greybox boss is fully playable and drawn as simple shapes until its art is made. The menu's **Giảm nhấp nháy** switch replaces the flashes with steady light and symbols.

## Run it locally

You need Node.js 18 or newer.

```bash
npm install
npm run serve    # http://127.0.0.1:4173
```

Phaser itself comes from a CDN, so the page needs a connection.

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
| `src/boss/` | the boss simulation: loop, `mechanics/`, one file per boss in `defs/` |
| `src/boss/view/`, `src/boss/art/` | how a fight is drawn |
| `src/scene.js` | wires the knight, input, HUD and backdrop together |
| `src/menu.js`, `src/pad.js`, `src/style.css` | the HTML around the canvas: menu, touch controls |
| `tests/` | `unit/` and `e2e/` |
| `tools/` | Python scripts that turn raw art into sprite sheets |

More detail:

- [Gameplay and tuning](docs/gameplay.md): combat rules, health bar, dev keys, adding a boss
- [Art pipeline](docs/art.md): sprite sheets, parallax layers, how to rebuild them
- [Boss designs](documents/bosses/README.md) (Vietnamese)
- [Architecture decisions](docs/adr/) and the [glossary](GLOSSARY.md)

## Deploy

Every push to `main` publishes the game through `.github/workflows/pages.yml`. The repository's **Settings → Pages → Source** must be set to **GitHub Actions** once.

## Credits

The menu fonts are [Alegreya SC](https://github.com/huertatipografica/Alegreya) and [Alegreya Sans](https://github.com/huertatipografica/Alegreya-Sans) by Huerta Tipográfica, under the SIL Open Font License ([copy](assets/fonts/OFL.txt)).

`.claude/skills/` holds a copy of the Claude Code skills from [nhhthong/skills](https://github.com/nhhthong/skills); see [SOURCE.md](.claude/skills/SOURCE.md) for the commit and how to update.
