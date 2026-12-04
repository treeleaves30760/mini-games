# 遊樂場 Playground — web mini-games

A collection of browser mini-games in Traditional Chinese, built with **Vue 3 + Nuxt 4**, statically generated and deployed to **GitHub Pages**. No accounts, no install.

Live: https://treeleaves30760.github.io/mini-games/

**57 games** plus a **Daily Challenge**, grouped on the home page:

| Group | Games |
| --- | --- |
| 邏輯 Logic | Domino Districts (骨牌分區), Futoshiki (不等號方陣), Kuromasu (黑白視界), Floor Plan Studio (格局設計師), Region Queens (分區皇后), Sudoku, Minesweeper, Nonogram, Lights Out, Cross Flip (交叉翻燈), Quarter Turn (四格旋盤), Flood It, Binario, One Line, Shikaku, Arrow Out, Pipes, Hashi, Light Up, Tents, Flow, Rush Hour, Water Sort, Skyscrapers, Rullo, Untangle |
| 棋類 Board (local two-player or vs computer) | Gomoku (with Renju forbidden moves), Reversi, Chess, Shogi, Tic-Tac-Toe, Dots & Boxes |
| 數學 Math | 2048, 15 Puzzle, Make 24, Mastermind, KenKen, Equation Maze, Fraction Balance, Prime Hunter, Countdown Numbers, Function Runner |
| 文字 Word | Word Guess (5–8 letters, with meanings), Japanese Word Guess (hiragana, with meanings, examples and speech), Word Search |
| 記憶 Memory | Memory, Simon |
| 街機 Arcade | Snake, Tetris, Breakout, Match 3, Whack-a-Mole |
| 經典 Classic | Klotski, Tower of Hanoi, Sokoban, Maze, 3D Maze (Three.js) |

### Puzzle guides and shared-device play

- [格局設計師 · Floor Plan Studio](https://treeleaves30760.github.io/mini-games/games/floor-plan/) lets you draw a home to a client's brief. Choose one of five original commissions or switch to **隨機委託** for a fresh client and footprint. The generator partitions a grid, then derives achievable requirements from the rooms. Choose a room and drag across its 1 m² squares; one undo reverts the entire stroke. Open **委託需求** for the live checklist. Its area, connectivity, windows, fixed features and shared walls are checked against the brief, not against a picture of one possible answer.
- [分區皇后 · Region Queens](https://treeleaves30760.github.io/mini-games/games/queens/) is a solo deduction puzzle with procedurally grown regions across four sizes (5×5 to 8×8). New rounds no longer cycle through a fixed catalog. Place one queen per row, column and region, with no touching (including diagonally). Distant queens on a diagonal are legal. Tap a cell to cycle empty → × → queen → empty. Drag from an empty cell to mark ×, or from × to erase crosses without touching queens. The puzzle tests check that the answer is unique.
- Three more solo games generate levels locally: [骨牌分區](https://treeleaves30760.github.io/mini-games/games/norinori/) builds connected districts around separated dominoes and accepts any valid layout; [不等號方陣](https://treeleaves30760.github.io/mini-games/games/futoshiki/) generates Latin squares and checks that the remaining inequalities and digits have a unique solution; [黑白視界](https://treeleaves30760.github.io/mini-games/games/kuromasu/) builds connected white cells and removes sight clues only when the board can still be solved by forced moves. **下一題** advances the series; **重玩本題** clears moves without changing the clues. Add `?seed=weekend` to a game URL to replay the same series at the same size.
- Like 關燈? The two links beside its board lead to **交叉翻燈** (flip a whole row and column) and **四格旋盤** (rotate four number tiles together). Both puzzles start from a solved board scrambled by legal, reversible moves. Tests replay solutions through the actual move rules, rather than assuming a random arrangement is reachable. A solution need not be unique.
- Open **說明** at the upper right of any game for its rules and a spoiler-free starting strategy. In regular Lights Out you can also request the next press for the **current** board: the solver tries the first row and chases remaining lights downward. Daily play keeps the strategy but does not reveal this move.
- All six games under **棋類** have a **同機雙人** setting: share one phone or computer and follow the side-to-move indicator. Switching modes starts a new match. Computer play remains available; local results do not count toward AI records. Competitive and score games do not have a fixed puzzle solution.

### Daily Challenge

`/daily` picks one game per day from a fixed rotation and seeds it with the date, so **everyone gets the same puzzle on the same day**. Solving it extends a streak kept in `localStorage`; the top bar shows the date, streak and a share button.

The pieces:

- `app/utils/rng.ts` — seeded RNG (`makeRng(seed)`, `todaySeed()`, `dayIndex()`).
- `app/composables/useDaily.ts` — the rotation list, today's pick, streak read/write.
- `app/pages/daily.vue` — renders today's game component with `seed` / `daily` props and provides the status to `GameTopbar`.

Any game can join the rotation by generating its puzzle with `makeRng(props.seed)`, hiding its difficulty controls when `daily` is true, and emitting `solved` on a win.

### Board-game AI

Chess and Shogi share one search design (`app/games/chess.ts`, `app/games/shogi.ts`): negamax with alpha-beta, iterative deepening, a transposition table, killer/history move ordering, and a capture-only quiescence search on the top two levels.

| Level | Depth | Quiescence | Typical reply |
| --- | --- | --- | --- |
| 輕量 | 1 ply | — | instant |
| 標準 | 2 ply | — | instant |
| 強化 | 3 ply | — | instant |
| 專家 | 4 ply | 4 ply | well under a second |
| 大師 | 5 ply | 6 ply | up to a few seconds in dense positions |

A node budget and a wall clock bound every search; whichever runs out first stops it and the deepest completed iteration is played. The search runs in a **Web Worker** (`app/workers/`) so the board stays responsive; `useBoardAI` falls back to the main thread where workers are unavailable.

Chess searches its own 0x88 board (verified against `chess.js` and published perft counts in `tests/games/chess.test.ts`) because generating moves through `chess.js` is too slow for deep search. Shogi keeps `tsshogi` as the rules authority.

### Function Runner

座標射擊 is a Graphwar-style shooter: you type `f(x)` and the curve `y = f(x) − f(0)` is fired from the origin, destroying every target it passes and stopping at the first obstacle, where it blasts a small crater. `app/utils/expression.ts` parses the input with a small recursive-descent parser (implicit multiplication, `^`, `sin`/`cos`/`tan`/`abs`/`sqrt`/`exp`/`ln`/`log`/`floor`, `pi`/`e`, capped at 400 characters) — no `eval`. Puzzles are generated from hidden solution curves (lines, parabolas, sine waves, V shapes with friendly coefficients) and obstacles are kept clear of them, so every round is solvable within its shot budget; the tests fire the hidden curves through the real simulation for hundreds of seeds and three years of Daily dates. 雙人 is a hot-seat mode on one device: each side has three units, turns alternate, and `+x` always points at the opponent.

## Design

- **Dark, warm-neutral chrome; colour comes from the games.** Each game has one accent colour, used for its icon, its selected states and its primary button. Nothing else on the page is coloured.
- **Two typefaces.** Huninn (粉圓) for the site name, headings and game names; Noto Sans TC for everything functional, with tabular numerals for scores and timers.
- **Home page = the games.** A one-line lead, the daily strip, then every game as a tile (icon, name, one short line) grouped by category. No hero, no feature cards.
- **Game page = the board.** Shared top bar (back, title, actions), HUD chips, the board, and a side panel limited to controls, rules and keys.
- Motion only in response to actions; `prefers-reduced-motion` respected; keyboard, mouse and touch input everywhere.

## Tech stack

| Item | Choice |
| --- | --- |
| Framework | Vue 3 (`<script setup>`) + Nuxt 4 |
| Rendering | Static site generation (`nuxt generate`) |
| 3D | Three.js, imported on the client only |
| Styling | Plain CSS with design tokens (CSS variables), no UI library |
| Fonts | Huninn, Noto Sans TC (Google Fonts) |
| Tests | Vitest, covering the game logic in `app/games` and `app/utils` |
| Deployment | GitHub Pages via GitHub Actions |

## Local development

Requires Node.js 20+ and [pnpm](https://pnpm.io/).

```bash
pnpm install       # install dependencies
pnpm dev           # dev server (http://localhost:3000)
pnpm test          # run the logic tests
pnpm generate      # build the static site into .output/public
pnpm preview       # preview the production build
```

## Project structure

```
.
├── nuxt.config.ts                 # baseURL, github_pages preset, global CSS, fonts
├── app/
│   ├── app.vue                    # root: layout + page
│   ├── assets/css/                # tokens / base / ui (game shell) / home
│   ├── layouts/default.vue        # home layout (header / footer)
│   ├── components/
│   │   ├── GameCard.vue           # home-page game tile
│   │   ├── GameTopbar.vue         # shared game top bar (back / title / actions / daily status)
│   │   └── games/                 # one component per game (SnakeGame.vue, SudokuGame.vue, …)
│   ├── composables/
│   │   ├── useGames.ts            # game registry + home groups (single source of truth)
│   │   ├── useDaily.ts            # daily rotation, today's pick, streak storage
│   │   └── useBoardAI.ts          # worker bridge for the chess / shogi search
│   ├── games/                     # pure game logic per game (tested)
│   ├── pages/
│   │   ├── index.vue              # home
│   │   ├── daily.vue              # Daily Challenge
│   │   └── games/                 # one route per game
│   ├── utils/                     # rng.ts (seeded RNG), sudoku.ts (generator / solver), expression.ts (f(x) parser)
│   └── workers/                   # chess-ai.ts / shogi-ai.ts
├── tests/                         # Vitest suites for app/games and app/utils
├── public/favicon.svg
└── .github/workflows/deploy.yml   # GitHub Pages deployment
```

Components are registered without a directory prefix (`components: [{ path: '~/components', pathPrefix: false }]`), so `components/games/SnakeGame.vue` is used as `<SnakeGame/>`.

## Adding a game

1. Put the game logic in `app/games/<name>.ts` and a test in `tests/games/<name>.test.ts`.
2. Add a component under `app/components/games/`, e.g. `MyGame.vue`:
   - Root node: `<div class="game-page" :style="{ '--accent': '#your-colour' }">`.
   - Use the shared shell: `<GameTopbar title="中文名" title-en="English">` with buttons in its `#actions` slot, then `.stage` → `.stage__main` (HUD `.hud` / `.chip`, the board in `.board-wrap` with an `.overlay`) and an `<aside class="panel">` with `.panel__group` blocks (`.panel__legend` + controls or a `.hint`).
   - Keep the panel to controls, rules and keys. No tips, trivia or tech notes.
3. Add a page under `app/pages/games/` with `definePageMeta({ layout: false })`, a `useHead` title, and the component.
4. Add one entry to `GAMES` in `app/composables/useGames.ts`: `id`, `title`, `titleEn`, a `desc` of at most about ten characters, `accent`, `category` (one of `CATEGORIES`), `to`, and an inline SVG `icon` that uses `var(--accent)`. The home page picks it up.
5. Add a short Traditional Chinese `rules` and `strategy` entry keyed by its registry id in `app/utils/gameGuides.ts`. `GameTopbar` uses the same guide on the game route and in the daily challenge.
6. To make it daily-ready: accept `seed` / `daily` props, build the puzzle with `makeRng(props.seed)`, regenerate in `watch(() => props.seed, …)`, emit `solved` on a win, hide difficulty controls when `daily` is true, then add its id to `DAILY_ROTATION` in `app/composables/useDaily.ts` and its component to `COMPONENTS` in `app/pages/daily.vue`.

For a Three.js game see `Maze3DGame.vue`: import Three inside `onMounted` (`await import('three')`) and release the renderer in `onBeforeUnmount`. For a packaged WebGL / pygbag build, drop it under `public/embeds/<game>/`, embed it with an `<iframe>` inside the game shell, and register it with `type: "iframe"`.

## Deploying to GitHub Pages

Pushing to `main` runs `.github/workflows/deploy.yml`: `pnpm install --frozen-lockfile` → `pnpm generate` → deploy. The base URL is derived from the repository name (`NUXT_APP_BASE_URL=/<repo>/`). First-time setup: **Settings → Pages → Source → GitHub Actions**. For a custom domain or a `<account>.github.io` repo, set `NUXT_APP_BASE_URL` to `/` in the workflow.

## License

MIT
