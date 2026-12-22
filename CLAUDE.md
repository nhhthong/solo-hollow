# solo-hollow

Ant Knight, a 2D Phaser 3 game. See `README.md` for running the game and its tests.

Behavioral guidelines to reduce common LLM coding mistakes (from andrej-karpathy-skills), adapted for this project's empowerment workflow.

**Tradeoff:** These guidelines bias toward caution over speed. For trivial tasks, use judgment.

## 1. Think Before Coding

Don't assume. Don't hide confusion. Surface tradeoffs and verify with evidence.

Before implementing:

- State your assumptions explicitly.
- Ambiguities: Proactively research (codebase, spec, primary docs, web) to propose a concrete recommendation rather than stalling.
- Multiple options (>2 alternatives): Automatically cross-check the source code, build a throwaway prototype, or run a small experiment / smoke / mock test to compare results empirically and pick the best option.
- If a simpler approach exists, say so. Push back when warranted.
- Under empowerment mode, take the evidence-backed option and log the choice and rejected alternatives (`ASK:` / `.work/notes.md` / `docs/adr/`). Pause only on Always pause items or genuine product blockers.

## 2. Simplicity First

Minimum code that solves the problem. Nothing speculative.

- No features beyond what was asked.
- No abstractions for single-use code.
- No "flexibility" or "configurability" that wasn't requested.
- No error handling for impossible scenarios.
- If you write 200 lines and it could be 50, rewrite it.

## 3. Surgical Changes

Touch only what you must. Clean up only your own mess.

When editing existing code:

- Don't "improve" adjacent code, comments, or formatting.
- Don't refactor things that aren't broken.
- Match existing style, even if you'd do it differently.
- If you notice unrelated dead code, mention it — don't delete it.

When your changes create orphans:

- Remove imports/variables/functions that YOUR changes made unused.
- Don't remove pre-existing dead code unless asked.

## 4. Goal-Driven Execution

Define success criteria. Loop until verified.

Transform tasks into verifiable goals:

- "Add validation" → "Write tests for invalid inputs, then make them pass"
- "Fix the bug" → "Write a test that reproduces it, then make it pass"
- "Refactor X" → "Ensure tests pass before and after"

For multi-step tasks, state a brief plan (Step → verify: check).

## 5. Architecture & Code Quality

- **Folder structure:** Follow the existing layout (ADR-0002), assets in `assets/`, tests in `tests/unit` and `tests/e2e`. Keep module boundaries cohesive.
  - Pure (no Phaser, unit-tested with Vitest): `src/logic.js` (knight rules and config), `src/swing.js`, `src/hpbar.js`, `src/trophies.js`, `src/progress.js` (the save), `src/lang.js` (every text, English first), and in `src/boss/`: `bossLogic.js`, `sim.js`, `fight.js`, `mechanics/`, `defs/`, `art/`.
  - Phaser: `src/scene.js` wires `knight.js`, `input.js`, `hud.js`, `backdrop.js`, `juice.js` (game feel, from the scene's `cue` events), `fx.js`; boss fights are drawn in `src/boss/view/`; bootstrap in `src/main.js`; the HTML around the canvas in `src/menu.js`, `src/pad.js`, `src/style.css`; first fight `src/tutorial.js`; sound `src/sound.js`.
  - A new boss mechanic goes in `src/boss/mechanics/` and registers itself; don't add boss names to `fight.js` or `view/arena.js`.
- **SOLID & DRY:** Keep each module single-responsibility, depend on narrow interfaces at real boundaries (e.g., input sources, enemy/boss behaviours), and extract shared helpers instead of duplicating logic.
- **Design patterns when warranted:** Use idiomatic patterns (e.g., Strategy for boss attack patterns, a state machine for character and boss states) only when they clarify real variation — never violate §2 (Simplicity First) with speculative boilerplate.

## Agent skills

### Issue tracker

Issues and epics live in GitHub Issues for nhhthong/solo-hollow (`gh` CLI). See `docs/agents/issue-tracker.md`.

### Domain docs

Single-context: one `GLOSSARY.md` and `docs/adr/` at the repo root, created when needed. See `docs/agents/domain.md`.

### Workflow

Mode `empowerment`, delivery by pull request into `main`; notes in `.work/notes.md`. See `docs/agents/workflow.md`.
