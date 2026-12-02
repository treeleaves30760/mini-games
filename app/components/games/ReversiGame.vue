<script setup>
/* 黑白棋 Reversi (Othello) — 8×8; black starts.
   Legal-move dots, flip animations, positional heuristic AI (1-ply). */

// ---- pure game logic (unit-tested in app/games/reversi.ts) ----
import {
  BLACK, WHITE,
  initBoard, getLegal, applyMove, countDiscs, aiMove,
} from "~/games/reversi";

const accent = "#57cc99";
const SAVE_KEY = "playground.reversi.stats";

const props = defineProps({
  seed:  { type: [String, Number], default: null },
  daily: { type: Boolean, default: false },
});
const emit = defineEmits(["solved"]);

// ---- reactive state ----
const mode       = ref("ai");
const board      = ref(initBoard());  // flat 64
const turn       = ref(BLACK);
const legalMoves = computed(() => getLegal(board.value, turn.value));
const passed     = ref(null);
const animating  = ref(false);
const flipCells  = ref(new Set());
const gameOver   = ref(false);
const humanTurn  = computed(() => !animating.value && !gameOver.value && (mode.value === "local" || turn.value === BLACK));
const overlay    = reactive({ open: false, title: "", sub: "" });
const stats      = reactive({ wins: 0, losses: 0, draws: 0 });

// ---- rng (used for tie-break in AI; board start position is fixed) ----
let rng = makeRng(props.seed);
let timer = null; // either the flip animation or the pending AI move

// ---- game flow ----
function playerPlace(pos) {
  if (humanTurn.value && legalMoves.value.includes(pos)) doPlace(pos);
}

function doPlace(pos) {
  const player = turn.value;
  const { board: nb, flips } = applyMove(board.value, pos, player);
  passed.value = null;
  animating.value = true;
  flipCells.value = new Set([pos, ...flips]);
  board.value = nb;
  timer = setTimeout(() => {
    flipCells.value = new Set();
    animating.value = false;
    advanceTurn(player);
  }, 280);
}

function advanceTurn(player) {
  const other = player === BLACK ? WHITE : BLACK;
  turn.value = other;
  if (!legalMoves.value.length) {
    turn.value = player;
    if (!legalMoves.value.length) { endGame(); return; }
    passed.value = other;
  }
  if (mode.value === "ai" && turn.value === WHITE) {
    timer = setTimeout(() => {
      if (mode.value !== "ai" || turn.value !== WHITE || gameOver.value) return;
      doPlace(aiMove(board.value, rng));
    }, 480);
  }
}

function endGame() {
  gameOver.value = true;
  const { black, white } = countDiscs(board.value);
  overlay.title = black > white ? "黑方獲勝" : white > black ? "白方獲勝" : "平局";
  overlay.sub = `黑 ${black} — 白 ${white}。`;
  overlay.open = true;
  if (mode.value === "ai") {
    if (black > white) { stats.wins++; emit("solved", { black, white }); }
    else if (white > black) stats.losses++;
    else stats.draws++;
    saveStats();
  }
}

function setMode(next) {
  if (next === mode.value) return;
  mode.value = next;
  restart();
}

function restart() {
  clearTimeout(timer);
  board.value = initBoard();
  turn.value = BLACK;
  gameOver.value = false;
  passed.value = null;
  flipCells.value = new Set();
  animating.value = false;
  overlay.open = false;
}

// ---- persistence ----
function saveStats() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify(stats)); } catch(_) {}
}
onMounted(() => {
  try {
    const s = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    if (s.wins != null) { stats.wins = s.wins; stats.losses = s.losses; stats.draws = s.draws; }
  } catch(_) {}
});

watch(() => props.seed, () => {
  rng = makeRng(props.seed);
  restart();
});
onBeforeUnmount(() => clearTimeout(timer));

// ---- derived display ----
const discCounts = computed(() => countDiscs(board.value));
const turnLabel = computed(() => {
  if (gameOver.value) return "結束";
  if (mode.value === "local") return turn.value === BLACK ? "黑方" : "白方";
  return turn.value === BLACK ? "你(黑)" : "AI(白)";
});
</script>

<template>
  <div class="game-page" :style="{ '--accent': accent }">
    <GameTopbar title="黑白棋" title-en="Reversi">
      <template #actions>
        <button class="btn btn--accent" @click="restart">重新開始</button>
      </template>
    </GameTopbar>

    <div class="stage">
      <div class="stage__main">
        <BoardModeSwitch v-if="!daily" :model-value="mode" @update:model-value="setMode" />
        <div class="hud">
          <div class="chip">
            <span class="chip__label">黑</span>
            <span class="chip__value" :class="{ 'is-accent': turn === 1 && !gameOver }">
              {{ discCounts.black }}
            </span>
          </div>
          <div class="chip">
            <span class="chip__label">回合</span>
            <span role="status" class="chip__value">{{ turnLabel }}</span>
          </div>
          <div class="chip">
            <span class="chip__label">白</span>
            <span class="chip__value">{{ discCounts.white }}</span>
          </div>
        </div>

        <p v-if="passed" role="status" class="hint">{{ passed === BLACK ? '黑方' : '白方' }}無合法落點，跳過一回合。</p>
        <div class="board-wrap">
          <div class="reversi-board" role="grid" aria-label="黑白棋盤面">
            <button
              v-for="(val, i) in board"
              :key="i"
              class="reversi-cell"
              :class="{
                'is-legal': humanTurn && legalMoves.includes(i),
                'is-flip': flipCells.has(i),
              }"
              :aria-label="`第${Math.floor(i/8)+1}行第${i%8+1}列：${val===1?'黑':val===2?'白':'空'}`"
              :disabled="!humanTurn || !legalMoves.includes(i)"
              @click="playerPlace(i)"
            >
              <span
                v-if="val !== 0"
                class="disc"
                :class="val === 1 ? 'disc--black' : 'disc--white'"
              />
              <span
                v-else-if="humanTurn && legalMoves.includes(i)"
                class="legal-dot"
                aria-hidden="true"
              />
            </button>
          </div>

          <div class="overlay" :class="{ 'is-open': overlay.open }">
            <div class="overlay__card">
              <h2 class="overlay__title">{{ overlay.title }}</h2>
              <p class="overlay__sub">{{ overlay.sub }}</p>
              <div class="overlay__actions" v-if="!daily">
                <button class="btn btn--accent" @click="restart">再來一局</button>
              </div>
              <div class="overlay__actions" v-else>
                <button class="btn" @click="overlay.open = false">完成</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <aside class="panel">
        <div v-if="mode === 'ai'" class="panel__group">
          <span class="panel__legend">戰績</span>
          <div class="stats-row">
            <div class="stat-item">
              <span class="stat-val" style="color: var(--accent)">{{ stats.wins }}</span>
              <span class="stat-lbl">勝</span>
            </div>
            <div class="stat-item">
              <span class="stat-val">{{ stats.draws }}</span>
              <span class="stat-lbl">平</span>
            </div>
            <div class="stat-item">
              <span class="stat-val" style="color:#f87171">{{ stats.losses }}</span>
              <span class="stat-lbl">敗</span>
            </div>
          </div>
        </div>

        <div class="panel__group">
          <span class="panel__legend">玩法</span>
          <p class="hint">
            {{ mode === 'ai' ? '你執黑棋先手' : '雙方輪流落子，黑方先手' }}。點擊標有綠點的格子落子，將夾住的對方棋子全數翻轉。<br/>
            若無合法落點則自動跳過。雙方都無法落子時計算棋數，多者獲勝。
          </p>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.reversi-board {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  /* Explicit equal rows — prevents content-driven row height and eliminates
     layout shift when discs or legal-move dots appear/disappear. */
  grid-template-rows: repeat(8, 1fr);
  width: min(86vw, 60vh, 540px);
  height: min(86vw, 60vh, 540px);
  border-radius: var(--r-lg);
  background: #1a4731;
  border: 1px solid var(--line);
  box-shadow: var(--shadow-2), 0 0 40px rgba(87, 204, 153, 0.08);
  overflow: hidden;
  gap: 1px;
  padding: 1px;
}

.reversi-cell {
  display: flex;
  align-items: center;
  justify-content: center;
  /* min-height:0 prevents cells from growing beyond the grid row.
     overflow:hidden clips any accidentally over-sized disc. */
  min-height: 0;
  overflow: hidden;
  background: #1e5438;
  border-radius: 0;
  transition: background var(--dur-fast) var(--ease);
  cursor: default;
  position: relative;
}
.reversi-cell.is-legal {
  cursor: pointer;
  background: #235e41;
}
.reversi-cell.is-legal:hover {
  background: #2a7050;
}
/* :focus-visible ring uses box-shadow (inset) so it never shifts neighbours */
.reversi-cell:focus-visible {
  outline: none;
  box-shadow: inset 0 0 0 2px var(--accent);
}

.disc {
  width: 76%;
  height: 76%;
  border-radius: 50%;
  display: block;
  transition: transform 0.25s var(--ease);
}
.disc--black {
  background: radial-gradient(circle at 35% 30%, #444, #111 70%);
  box-shadow: 0 2px 8px rgba(0,0,0,0.6), inset 0 1px 3px rgba(255,255,255,0.12);
}
.disc--white {
  background: radial-gradient(circle at 35% 30%, #fff, #ccc 70%);
  box-shadow: 0 2px 8px rgba(0,0,0,0.4), inset 0 1px 3px rgba(255,255,255,0.8);
}

.reversi-cell.is-flip .disc {
  animation: flipDisc 0.26s ease-in-out;
}
@keyframes flipDisc {
  0%   { transform: scaleX(1); }
  50%  { transform: scaleX(0); }
  100% { transform: scaleX(1); }
}
@media (prefers-reduced-motion: reduce) {
  .reversi-cell.is-flip .disc { animation: none; }
}

.legal-dot {
  width: 28%;
  height: 28%;
  border-radius: 50%;
  background: rgba(87, 204, 153, 0.55);
  display: block;
  pointer-events: none;
  animation: dotPulse 1.8s ease-in-out infinite;
}
@keyframes dotPulse {
  0%, 100% { opacity: 0.5; transform: scale(0.9); }
  50%       { opacity: 1;   transform: scale(1.1); }
}
@media (prefers-reduced-motion: reduce) {
  .legal-dot { animation: none; opacity: 0.7; }
}

.stats-row {
  display: flex;
  gap: 1rem;
}
.stat-item {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 0.1rem;
}
.stat-val {
  font-family: var(--font-mono);
  font-size: 1.4rem;
  font-weight: 700;
  font-variant-numeric: tabular-nums;
  min-width: 2ch;
  text-align: center;
}
.stat-lbl {
  font-family: var(--font-mono);
  font-size: 0.65rem;
  letter-spacing: 0.1em;
  text-transform: uppercase;
  color: var(--text-faint);
}

.board-wrap .overlay {
  border-radius: var(--r-lg);
}
</style>
