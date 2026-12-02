<script setup>
/* 五子棋 Gomoku — black starts; white is either the AI or the second player. */

// ---- pure game logic (unit-tested in app/games/gomoku.ts) ----
import {
  SIZE,
  EMPTY,
  BLACK,
  WHITE,
  makeBoard,
  isBoardFull,
  findWin,
  analyzeBlack,
  computeForbiddenPoints,
  getAIMove,
} from "~/games/gomoku";

const accent = "#d89b6a";
const SAVE_KEY = "playground.gomoku";

const props = defineProps({
  seed: { type: [String, Number], default: null },
  daily: { type: Boolean, default: false },
});
const emit = defineEmits(["solved"]);

// ---- state ----
const mode = ref("ai");
const board = ref(makeBoard());
const history = ref([]);
const currentTurn = ref(BLACK);
const gameOver = ref(false);
const isDraw = ref(false);
const winStones = ref([]);
const winner = ref(EMPTY);
const aiThinking = ref(false);

// Renju forbidden-move rule (applies to BLACK / 先手 only): no 三三 / 四四 / 長連.
const renjuRule = ref(true);
const forbiddenFlash = ref(null); // {r,c} flashed red when a forbidden move is blocked
const forbiddenMsg = ref("");

const tally = reactive({ win: 0, draw: 0, loss: 0 });
const overlay = reactive({ open: false, title: "", sub: "" });

let rng = makeRng(props.seed);
let aiTimer = null;
let forbiddenTimer = null;

watch(() => props.seed, () => {
  rng = makeRng(props.seed);
  resetGame();
});

// ---- game flow ----
function resolveGame(b) {
  const win = findWin(b);
  if (win) {
    winStones.value = win.cells;
    winner.value = win.winner;
    gameOver.value = true;
    const blackWon = win.winner === BLACK;
    const side = blackWon ? "黑棋" : "白棋";
    if (mode.value === "ai") {
      if (blackWon) { tally.win++; emit("solved", {}); }
      else tally.loss++;
      saveTally();
      overlay.title = blackWon ? "你贏了" : "電腦贏了";
    } else {
      overlay.title = `${side}獲勝`;
    }
    overlay.sub = `${side}五子連線。`;
    overlay.open = true;
    return true;
  }
  if (isBoardFull(b)) {
    isDraw.value = true; gameOver.value = true;
    if (mode.value === "ai") { tally.draw++; saveTally(); }
    overlay.title = "平局"; overlay.sub = "棋盤填滿，不分勝負。";
    overlay.open = true;
    return true;
  }
  return false;
}

function placeStone(r, c) {
  if (gameOver.value || aiThinking.value) return;
  if (board.value[r][c] !== EMPTY) return;
  const color = currentTurn.value;
  if (mode.value === "ai" && color !== BLACK) return;
  const nb = board.value.map(row => [...row]);
  nb[r][c] = color;
  if (color === BLACK && renjuRule.value) {
    const verdict = analyzeBlack(nb, r, c);
    if (verdict.result === "forbidden") {
      flashForbidden(r, c, verdict.reason);
      return;
    }
  }

  history.value = [...history.value, { r, c, color }];
  board.value = nb;

  if (!resolveGame(nb)) {
    currentTurn.value = color === BLACK ? WHITE : BLACK;
    if (mode.value === "ai") triggerAI(nb);
  }
}

function triggerAI(b) {
  aiThinking.value = true;
  aiTimer = setTimeout(() => {
    if (mode.value !== "ai" || currentTurn.value !== WHITE || gameOver.value) return;
    const move = getAIMove(b, rng);
    if (!move) { aiThinking.value = false; return; }
    const nb = b.map(row => [...row]);
    nb[move.r][move.c] = WHITE;
    history.value = [...history.value, { r: move.r, c: move.c, color: WHITE }];
    board.value = nb;
    aiThinking.value = false;
    if (!resolveGame(nb)) {
      currentTurn.value = BLACK;
    }
  }, 250);
}

function undoMove() {
  if (aiThinking.value) return;
  if (history.value.length === 0) return;
  const hist = [...history.value];
  const nb = board.value.map(row => [...row]);
  // Local: restore the last mover. Against AI: rewind to the last human turn.
  let last;
  do {
    last = hist.pop();
    nb[last.r][last.c] = EMPTY;
  } while (mode.value === "ai" && last.color === WHITE && hist.length);
  history.value = hist;
  board.value = nb;
  currentTurn.value = last.color;
  gameOver.value = false;
  isDraw.value = false;
  winStones.value = [];
  winner.value = EMPTY;
  overlay.open = false;
}

function setMode(next) {
  if (next === mode.value) return;
  mode.value = next;
  resetGame();
}

function cancelTimers() {
  clearTimeout(aiTimer);
  clearTimeout(forbiddenTimer);
}
onBeforeUnmount(cancelTimers);

function resetGame() {
  cancelTimers();
  forbiddenFlash.value = null;
  forbiddenMsg.value = "";
  board.value = makeBoard();
  history.value = [];
  currentTurn.value = BLACK;
  gameOver.value = false;
  isDraw.value = false;
  winStones.value = [];
  winner.value = EMPTY;
  aiThinking.value = false;
  overlay.open = false;
}

function saveTally() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(tally)); } catch (_) {}
}

// ---- forbidden-point marking (black's turn) ----
const forbiddenPoints = computed(() => {
  if (!renjuRule.value || gameOver.value || aiThinking.value || currentTurn.value !== BLACK) {
    return new Set();
  }
  const grid = board.value.map((row) => [...row]);
  return computeForbiddenPoints(grid);
});

function isForbidden(r, c) {
  return forbiddenPoints.value.has(r + "," + c);
}

function toggleRenju() {
  renjuRule.value = !renjuRule.value;
}

function flashForbidden(r, c, reason) {
  forbiddenFlash.value = { r, c };
  forbiddenMsg.value = `禁手：黑棋不可下「${reason}」`;
  clearTimeout(forbiddenTimer);
  forbiddenTimer = setTimeout(() => {
    forbiddenFlash.value = null;
    forbiddenMsg.value = "";
  }, 1600);
}

onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    if (saved.win !== undefined) {
      tally.win = saved.win || 0;
      tally.draw = saved.draw || 0;
      tally.loss = saved.loss || 0;
    }
  } catch (_) {}
  rng = makeRng(props.seed);
});

// ---- display ----
const CELL_FRAC = 100 / (SIZE - 1);
// Flat array of all cells for v-for
const CELLS = Array.from({ length: SIZE * SIZE }, (_, i) => ({
  r: Math.floor(i / SIZE),
  c: i % SIZE,
}));

const STAR_POINTS = [[3,3],[3,11],[7,7],[11,3],[11,11]];

function cellState(r, c) {
  return board.value[r][c];
}

function isWinStone(r, c) {
  return winStones.value.some(s => s.r === r && s.c === c);
}

function isLastMove(r, c) {
  if (history.value.length === 0) return false;
  const last = history.value[history.value.length - 1];
  return last.r === r && last.c === c;
}

function cellAriaLabel(r, c) {
  const v = board.value[r][c];
  const stone = v === BLACK ? "黑" : v === WHITE ? "白" : "空";
  return `行${r+1}列${c+1}: ${stone}`;
}

const statusText = computed(() => {
  if (forbiddenMsg.value) return forbiddenMsg.value;
  if (gameOver.value) {
    if (isDraw.value) return "平局";
    return winner.value === BLACK ? "黑棋獲勝" : "白棋獲勝";
  }
  if (aiThinking.value) return "電腦思考中…";
  return currentTurn.value === BLACK ? "黑棋落子" : "白棋落子";
});
</script>

<template>
  <div class="game-page" :style="{ '--accent': accent }">
    <GameTopbar title="五子棋" title-en="Gomoku">
      <template #actions>
        <button
          class="btn"
          :disabled="history.length === 0 || aiThinking"
          @click="undoMove"
        >悔棋</button>
        <button class="btn btn--accent" @click="resetGame">重新開始</button>
      </template>
    </GameTopbar>

    <div class="stage">
      <div class="stage__main">
        <BoardModeSwitch v-if="!daily" :model-value="mode" @update:model-value="setMode" />
        <div v-if="mode === 'ai'" class="hud">
          <div class="chip">
            <span class="chip__label">勝</span>
            <span class="chip__value is-accent">{{ tally.win }}</span>
          </div>
          <div class="chip">
            <span class="chip__label">和</span>
            <span class="chip__value">{{ tally.draw }}</span>
          </div>
          <div class="chip">
            <span class="chip__label">負</span>
            <span class="chip__value">{{ tally.loss }}</span>
          </div>
        </div>

        <p role="status" class="status-text" :class="{ 'is-thinking': aiThinking }">{{ statusText }}</p>

        <!-- Board -->
        <div class="board-wrap">
          <div class="gomoku-board" aria-label="五子棋盤面">
            <!-- SVG grid -->
            <svg class="gomoku-grid" viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
              <line
                v-for="i in SIZE"
                :key="'v'+i"
                :x1="(i-1)*CELL_FRAC" y1="0"
                :x2="(i-1)*CELL_FRAC" y2="100"
                class="grid-line"
              />
              <line
                v-for="i in SIZE"
                :key="'h'+i"
                x1="0" :y1="(i-1)*CELL_FRAC"
                x2="100" :y2="(i-1)*CELL_FRAC"
                class="grid-line"
              />
              <circle
                v-for="sp in STAR_POINTS"
                :key="'sp'+sp[0]+'-'+sp[1]"
                :cx="sp[0]*CELL_FRAC"
                :cy="sp[1]*CELL_FRAC"
                r="0.9"
                class="star-point"
              />
            </svg>

            <!-- Intersection buttons -->
            <button
              v-for="cell in CELLS"
              :key="`c-${cell.r}-${cell.c}`"
              class="gomoku-cell"
              :class="{
                'has-black': cellState(cell.r, cell.c) === BLACK,
                'has-white': cellState(cell.r, cell.c) === WHITE,
                'is-win': isWinStone(cell.r, cell.c),
                'is-last': isLastMove(cell.r, cell.c),
                'is-hover': cellState(cell.r, cell.c) === EMPTY && !isForbidden(cell.r, cell.c),
                'is-forbidden': isForbidden(cell.r, cell.c),
                'is-forbidden-flash': forbiddenFlash && forbiddenFlash.r === cell.r && forbiddenFlash.c === cell.c,
              }"
              :style="{
                left: `${cell.c * 100 / SIZE}%`,
                top: `${cell.r * 100 / SIZE}%`,
              }"
              :aria-label="cellAriaLabel(cell.r, cell.c) + (isForbidden(cell.r, cell.c) ? '（禁手）' : '')"
              :disabled="cellState(cell.r, cell.c) !== EMPTY || gameOver || aiThinking || isForbidden(cell.r, cell.c)"
              @click="placeStone(cell.r, cell.c)"
            >
              <span v-if="isForbidden(cell.r, cell.c)" class="gomoku-x" aria-hidden="true">✕</span>
            </button>
          </div>

          <div class="overlay" :class="{ 'is-open': overlay.open }">
            <div class="overlay__card">
              <h2 class="overlay__title">{{ overlay.title }}</h2>
              <p class="overlay__sub">{{ overlay.sub }}</p>
              <div class="overlay__actions">
                <button class="btn" @click="overlay.open = false">繼續觀看</button>
                <button class="btn btn--accent" @click="resetGame">再玩一次</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <!-- Side Panel -->
      <aside class="panel">
        <div class="panel__group">
          <span class="panel__legend">玩法</span>
          <p class="hint">
            15×15 棋盤，{{ mode === 'ai' ? '你執黑，電腦執白' : '雙方輪流落子，黑棋先手' }}。<br />
            率先連成五子（橫、直、斜）者獲勝。<br />
            點擊交叉點落子。
          </p>
        </div>

        <div class="panel__group">
          <span class="panel__legend">禁手</span>
          <div class="toggle-row">
            <span>黑棋禁手</span>
            <button
              class="switch"
              role="switch"
              :aria-checked="renjuRule ? 'true' : 'false'"
              aria-label="黑棋禁手規則開關"
              @click="toggleRenju"
            ></button>
          </div>
          <p class="hint">
            開啟後，黑棋不得下三三、四四或長連。<br />
            盤面上的 <span style="color:#ff5d6c">✕</span> 是禁著點。
          </p>
        </div>

        <div v-if="mode === 'ai'" class="panel__group">
          <span class="panel__legend">戰績</span>
          <p class="hint">勝 {{ tally.win }} ／ 和 {{ tally.draw }} ／ 負 {{ tally.loss }}</p>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.status-text {
  font-family: var(--font-mono);
  font-size: 0.9rem;
  letter-spacing: 0.06em;
  color: var(--text-dim);
  min-height: 1.4em;
}
.status-text.is-thinking { color: var(--accent); }

.gomoku-board {
  position: relative;
  --board-size: min(calc(100vw - 2rem), 70vh, 560px);
  width: var(--board-size);
  height: var(--board-size);
  border-radius: var(--r-lg);
  background:
    radial-gradient(ellipse at 30% 20%, color-mix(in oklab, var(--accent) 14%, transparent) 0%, transparent 55%),
    linear-gradient(160deg, #2c2016 0%, #1d1510 50%, #130e0a 100%);
  border: 1px solid color-mix(in oklab, var(--accent) 30%, var(--line));
  box-shadow: var(--shadow-2), inset 0 0 50px rgba(0,0,0,0.4);
  touch-action: none;
  overflow: hidden;
  /* One full tap target per intersection, including the four corners. */
  --stone-size: calc(var(--board-size) / 15);
}

.gomoku-grid {
  position: absolute;
  inset: calc(50% / 15);
  width: calc(100% - 100% / 15);
  height: calc(100% - 100% / 15);
  pointer-events: none;
  overflow: visible;
}
.grid-line {
  stroke: color-mix(in oklab, var(--accent) 20%, rgba(200,150,80,0.25));
  stroke-width: 0.35;
  vector-effect: non-scaling-stroke;
}
.star-point {
  fill: color-mix(in oklab, var(--accent) 50%, rgba(255,200,100,0.4));
}

/* Each intersection is a positioned button */
.gomoku-cell {
  position: absolute;
  width: calc(100% / 15);
  height: calc(100% / 15);
  border-radius: 50%;
  background: transparent;
  border: none;
  display: grid;
  place-items: center;
  z-index: 2;
  cursor: pointer;
  transition: background var(--dur-fast) var(--ease);
}
.gomoku-cell:disabled {
  cursor: default;
}
/* Renju forbidden point: a red ✕ on an empty intersection black may not play. */
.gomoku-cell.is-forbidden {
  cursor: not-allowed;
}
.gomoku-x {
  font-family: var(--font-mono);
  font-size: calc(var(--stone-size) * 0.66);
  font-weight: 700;
  line-height: 1;
  color: #ff5d6c;
  opacity: 0.8;
  pointer-events: none;
}
.gomoku-cell.is-forbidden:hover .gomoku-x {
  opacity: 1;
}
.gomoku-cell.is-forbidden-flash {
  background: color-mix(in oklab, #ff5d6c 32%, transparent);
  border-radius: 50%;
}
.gomoku-cell.is-hover:not(:disabled):hover {
  background: color-mix(in oklab, var(--accent) 22%, transparent);
}
/* After pseudo-element = the stone */
.gomoku-cell.has-black::after,
.gomoku-cell.has-white::after {
  content: "";
  display: block;
  width: 88%;
  height: 88%;
  border-radius: 50%;
  animation: stonePlace 0.18s cubic-bezier(0.2, 0, 0.35, 1.4) both;
}
.gomoku-cell.has-black::after {
  background: radial-gradient(circle at 35% 30%, #606060, #0d0d0d);
  border: 1px solid rgba(255,255,255,0.18);
  box-shadow: 0 2px 7px rgba(0,0,0,0.75), inset 0 1px 2px rgba(255,255,255,0.14);
}
.gomoku-cell.has-white::after {
  background: radial-gradient(circle at 35% 30%, #ffffff, #d4d4d4);
  border: 1px solid rgba(0,0,0,0.18);
  box-shadow: 0 2px 7px rgba(0,0,0,0.5), inset 0 1px 3px rgba(255,255,255,0.8);
}
/* Last move dot */
.gomoku-cell.is-last::before {
  content: "";
  position: absolute;
  width: 28%;
  height: 28%;
  border-radius: 50%;
  background: color-mix(in oklab, var(--accent) 90%, transparent);
  z-index: 3;
  pointer-events: none;
}
/* Win highlight */
.gomoku-cell.is-win::after {
  box-shadow:
    0 0 0 2px var(--accent),
    0 0 16px 3px color-mix(in oklab, var(--accent) 65%, transparent) !important;
  animation: stonePlace 0.18s cubic-bezier(0.2, 0, 0.35, 1.4) both, winPulse 0.85s var(--ease) infinite 0.2s;
}

@keyframes stonePlace {
  from { transform: scale(0.25); opacity: 0.3; }
  to   { transform: scale(1); opacity: 1; }
}
@keyframes winPulse {
  0%, 100% { filter: brightness(1); }
  50%       { filter: brightness(1.55); }
}

/* focus-visible ring rendered as inset box-shadow on the button so it
   doesn't shift neighbours (absolute-positioned cells are already inert
   to normal flow, but this keeps the ring contained within the button). */
.gomoku-cell:focus-visible {
  outline: none;
  box-shadow: 0 0 0 2px var(--accent);
}

@media (prefers-reduced-motion: reduce) {
  .gomoku-cell.has-black::after,
  .gomoku-cell.has-white::after {
    animation: none;
  }
  .gomoku-cell.is-win::after {
    animation: none;
  }
}
</style>
