<script setup>
/* 關燈 Lights Out — guaranteed-solvable board via random-press generation.
   Click a cell to toggle it and its 4 orthogonal neighbors. Win = all off. */

// Pure game logic (framework-free, unit-tested in app/games/lights-out.ts)
// Aliased to avoid name collisions with local functions of the same name.
import {
  chaseSolution,
  applyPress as _applyPress,
  generateBoardFromSeed as _generateBoardFromSeed,
  isWon as _isWon,
} from "~/games/lights-out";

const accent = "#ffd45e";

const props = defineProps({
  seed: { type: [String, Number], default: null },
  daily: { type: Boolean, default: false },
});
const emit = defineEmits(["solved"]);

const SIZES = [3, 5, 7];
const sizeIdx = ref(1); // default 5×5
const size = computed(() => SIZES[sizeIdx.value]);

// Board state: array of 0/1 (off/on)
const board = ref([]);
const moves = ref(0);
const hint = ref(null);
function revealHint() {
  hint.value = chaseSolution(board.value, size.value)?.[0] ?? null;
}
const gameState = ref("playing"); // playing | won
const scrambleMoves = ref(0); // how many presses used in scramble

const startTime = ref(0);
const elapsed = ref(0);
let timerHandle = null;

function startTimer() {
  stopTimer();
  startTime.value = Date.now();
  timerHandle = setInterval(() => {
    elapsed.value = Math.floor((Date.now() - startTime.value) / 1000);
  }, 250);
}
function stopTimer() {
  if (timerHandle) { clearInterval(timerHandle); timerHandle = null; }
}

function generateBoard() {
  const N = size.value;
  const { board: b, solution } = _generateBoardFromSeed(N, props.seed);
  scrambleMoves.value = solution.length;
  return b;
}

function initGame() {
  stopTimer();
  hint.value = null;
  board.value = generateBoard();
  moves.value = 0;
  gameState.value = "playing";
  elapsed.value = 0;
  startTimer();
}

function pressCell(r, c) {
  if (gameState.value !== "playing") return;
  const N = size.value;
  const b = [...board.value];
  _applyPress(b, r, c, N);
  board.value = b;
  hint.value = null;
  moves.value++;
  checkWin();
}

function checkWin() {
  if (_isWon(board.value)) {
    stopTimer();
    gameState.value = "won";
    emit("solved", { moves: moves.value });
  }
}

function onCellClick(r, c) {
  pressCell(r, c);
}

function setSize(i) {
  sizeIdx.value = i;
  initGame();
}

watch(() => props.seed, () => { initGame(); });

onMounted(() => { initGame(); });
onBeforeUnmount(() => { stopTimer(); });
</script>

<template>
  <div class="game-page" :style="{ '--accent': accent }">
    <GameTopbar title="關燈" title-en="Lights Out">
      <template #actions>
        <button class="btn btn--accent" @click="initGame">{{ daily ? "重來" : "重新打亂" }}</button>
      </template>
      <template v-if="!daily && gameState === 'playing'" #guide>
        <div class="panel__group">
          <button class="btn" @click="revealHint">提示目前盤面的下一步</button>
          <p v-if="hint" class="hint" role="status">試按第 {{ hint[0] + 1 }} 排、左起第 {{ hint[1] + 1 }} 格。關閉說明就能看到標記。</p>
        </div>
      </template>
    </GameTopbar>

    <div class="stage">
      <div class="stage__main">
        <div class="hud">
          <div class="chip">
            <span class="chip__label">步數</span>
            <span class="chip__value is-accent">{{ moves }}</span>
          </div>
          <div class="chip">
            <span class="chip__label">時間</span>
            <span class="chip__value">{{ elapsed }}s</span>
          </div>
          <div class="chip">
            <span class="chip__label">參考步數</span>
            <span class="chip__value">{{ scrambleMoves }}</span>
          </div>
        </div>

        <div class="board-wrap">
          <div
            class="lo-board"
            :style="{ '--n': size }"
            aria-label="關燈盤面"
            role="grid"
          >
            <button
              v-for="(val, i) in board"
              :key="i"
              class="lo-cell"
              :class="{ 'is-on': val === 1, 'is-off': val === 0 }"
              :aria-label="`行${Math.floor(i / size) + 1}列${(i % size) + 1} ${val ? '亮' : '暗'}`"
              :aria-pressed="val === 1"
              @click="onCellClick(Math.floor(i / size), i % size)"
            >
              <span class="lo-inner"></span>
              <span v-if="hint && i === hint[0] * size + hint[1]" class="lo-hint" aria-hidden="true">◎</span>
            </button>
          </div>

          <div class="overlay" :class="{ 'is-open': gameState === 'won' }">
            <div class="overlay__card">
              <h2 class="overlay__title">{{ daily ? '完成' : '全滅' }}</h2>
              <p class="overlay__sub">
                <template v-if="daily">
                  今日關燈完成，共 {{ moves }} 步，{{ elapsed }} 秒。
                </template>
                <template v-else>
                  共 {{ moves }} 步。
                </template>
              </p>
              <div class="overlay__actions">
                <button v-if="!daily" class="btn btn--accent" @click="initGame">再玩一次</button>
                <button v-else class="btn btn--accent" @click="() => {}">完成</button>
              </div>
            </div>
          </div>
        </div>

        <div v-if="!daily" class="diff-bar">
          <div class="seg">
            <button
              v-for="(s, i) in SIZES"
              :key="i"
              :class="{ 'is-active': sizeIdx === i }"
              :aria-pressed="sizeIdx === i"
              @click="setSize(i)"
            >{{ s }}×{{ s }}</button>
          </div>
        </div>
      </div>

      <aside class="panel">
        <div class="panel__group">
          <span class="panel__legend">玩法</span>
          <p class="hint">
            點擊任一格，該格及其上下左右相鄰格的燈會切換亮暗。<br />
            目標是把所有燈都關掉。
          </p>
        </div>
        <div v-if="!daily" class="panel__group">
          <span class="panel__legend">喜歡關燈？接著試試</span>
          <NuxtLink class="btn" to="/games/cross-flip">交叉翻燈 · 整排一起翻</NuxtLink>
          <NuxtLink class="btn" to="/games/quarter-turn">四格旋盤 · 一次轉四格</NuxtLink>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.lo-board {
  display: grid;
  grid-template-columns: repeat(var(--n), 1fr);
  grid-template-rows: repeat(var(--n), 1fr);
  gap: 8px;
  width: min(86vw, 60vh, 480px);
  aspect-ratio: 1;
  border-radius: var(--r-lg);
  background: var(--ink-900);
  border: 1px solid var(--line);
  box-shadow: var(--shadow-2);
  padding: 16px;
  touch-action: none;
}

.lo-cell {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  border-radius: var(--r-md);
  border: 1px solid var(--line);
  cursor: pointer;
  transition:
    background var(--dur-fast) var(--ease),
    box-shadow var(--dur-fast) var(--ease),
    border-color var(--dur-fast) var(--ease),
    transform var(--dur-fast) var(--ease);
  overflow: hidden;
}

.lo-cell:active {
  transform: scale(0.92);
}

.lo-inner {
  position: absolute;
  inset: 0;
  border-radius: inherit;
  transition: opacity var(--dur-fast) var(--ease);
}

.lo-hint { position: relative; font-weight: bold; font-size: 1.3rem; }
.lo-cell.is-on .lo-hint { color: var(--accent-ink); }

/* OFF state */
.lo-cell.is-off {
  background: var(--ink-800);
  border-color: var(--line);
  box-shadow: none;
}
.lo-cell.is-off:hover {
  background: var(--ink-700);
  border-color: var(--line-strong);
}
.lo-cell.is-off .lo-inner {
  opacity: 0;
}

/* ON state — glowing yellow lamp */
.lo-cell.is-on {
  background: color-mix(in oklab, var(--accent) 90%, white 10%);
  border-color: var(--accent);
  box-shadow:
    0 0 12px color-mix(in oklab, var(--accent) 70%, transparent),
    0 0 30px color-mix(in oklab, var(--accent) 35%, transparent),
    inset 0 1px 0 rgba(255, 255, 255, 0.35);
}
.lo-cell.is-on .lo-inner {
  opacity: 1;
  background: radial-gradient(
    50% 50% at 35% 30%,
    rgba(255, 255, 255, 0.55) 0%,
    rgba(255, 255, 255, 0) 100%
  );
}

@media (prefers-reduced-motion: no-preference) {
  .lo-cell.is-on {
    animation: lampPulse 2.4s ease-in-out infinite;
  }
}

@keyframes lampPulse {
  0%, 100% {
    box-shadow:
      0 0 12px color-mix(in oklab, var(--accent) 70%, transparent),
      0 0 30px color-mix(in oklab, var(--accent) 35%, transparent),
      inset 0 1px 0 rgba(255, 255, 255, 0.35);
  }
  50% {
    box-shadow:
      0 0 20px color-mix(in oklab, var(--accent) 85%, transparent),
      0 0 50px color-mix(in oklab, var(--accent) 50%, transparent),
      0 0 80px color-mix(in oklab, var(--accent) 20%, transparent),
      inset 0 1px 0 rgba(255, 255, 255, 0.35);
  }
}

.diff-bar {
  width: min(86vw, 60vh, 480px);
}

.board-wrap .overlay {
  border-radius: var(--r-lg);
}
</style>
