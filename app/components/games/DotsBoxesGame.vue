<script setup>
/* 點格棋 Dots and Boxes — 5×5 dots → 4×4 boxes.
   Click an undrawn edge to draw it; completing a box claims it + extra turn.
   AI: complete boxes first, else safe edge, else give away smallest chain. */

// ---- pure game logic (unit-tested in app/games/dots-boxes.ts) ----
import {
  hIdx,
  vIdx,
  applyMove,
  aiMove,
  scoreOf,
} from "~/games/dots-boxes";

const accent = "#ff8fa3";
const SAVE_KEY = "playground.dotsboxes.stats";

const props = defineProps({
  seed:  { type: [String, Number], default: null },
  daily: { type: Boolean, default: false },
});
const emit = defineEmits(["solved"]);

let rng = makeRng(props.seed);

// ---- state ----
const mode     = ref("ai");
const edges    = ref(new Set());
const owners   = ref(new Array(16).fill(0)); // 0=none, 1=pink, 2=blue
const turn     = ref(1);
const hovered  = ref(-1);
const bonusTurn = ref(false);
const gameOver = ref(false);
const overlay  = reactive({ open: false, title: "", sub: "" });
const stats    = reactive({ wins: 0, losses: 0, draws: 0 });

// ---- place edge ----
let aiTimer = null;

const humanTurn = computed(() => !gameOver.value && (mode.value === "local" || turn.value === 1));
const firstLabel = computed(() => mode.value === "ai" ? "你" : "粉方");
const secondLabel = computed(() => mode.value === "ai" ? "電腦" : "藍方");

function placeEdge(ei) {
  if (!humanTurn.value || edges.value.has(ei)) return;
  doPlace(ei, turn.value);
}

function doPlace(ei, player) {
  const result = applyMove(ei, player, edges.value, owners.value);

  edges.value = result.edges;
  owners.value = result.owners;

  hovered.value = -1;
  bonusTurn.value = result.keepTurn;

  if (result.gameOver) {
    endGame();
    return;
  }

  if (!result.keepTurn) turn.value = player === 1 ? 2 : 1;
  if (mode.value === "ai" && turn.value === 2) scheduleAI();
}

function scheduleAI() {
  clearTimeout(aiTimer);
  aiTimer = setTimeout(() => {
    if (gameOver.value || mode.value !== "ai" || turn.value !== 2) return;
    const m = aiMove(edges.value, owners.value, undefined, undefined, rng);
    if (m >= 0) doPlace(m, 2);
  }, 420);
}

function endGame() {
  gameOver.value = true;
  const first = firstScore.value, second = secondScore.value;
  const winner = first > second ? firstLabel.value : secondLabel.value;
  overlay.title = first === second ? "平局" : `${winner}贏了`;
  overlay.sub = `${firstLabel.value} ${first} — ${secondLabel.value} ${second}`;
  overlay.open = true;
  if (mode.value === "ai") {
    if (first > second) { stats.wins++; emit("solved", { playerScore: first, aiScore: second }); }
    else if (second > first) stats.losses++;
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
  clearTimeout(aiTimer);
  edges.value = new Set();
  owners.value = new Array(16).fill(0);
  turn.value = 1;
  hovered.value = -1;
  bonusTurn.value = false;
  gameOver.value = false;
  overlay.open = false;
}

// ---- persistence ----
function saveStats() {
  try { localStorage.setItem(SAVE_KEY, JSON.stringify({ wins: stats.wins, losses: stats.losses, draws: stats.draws })); } catch(_) {}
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
onBeforeUnmount(() => clearTimeout(aiTimer));

// ---- computed scores ----
const firstScore = computed(() => scoreOf(owners.value, 1));
const secondScore = computed(() => scoreOf(owners.value, 2));

// ---- SVG layout ----
// Dots at positions (c*80+40, r*80+40) in a 440×440 viewBox
const DOT_STEP = 80;
const PAD = 40;
const VBOX = 440;

const dots = computed(() => {
  const d = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 5; c++)
      d.push({ x: PAD + c * DOT_STEP, y: PAD + r * DOT_STEP, r, c });
  return d;
});

const hEdges = computed(() => {
  const h = [];
  for (let r = 0; r < 5; r++)
    for (let c = 0; c < 4; c++) {
      const ei = hIdx(r, c);
      h.push({
        ei, horizontal: true,
        label: `第 ${r + 1} 行第 ${c + 1} 列的橫邊`,
        x1: PAD + c * DOT_STEP,       y1: PAD + r * DOT_STEP,
        x2: PAD + (c+1) * DOT_STEP,   y2: PAD + r * DOT_STEP,
        drawn: edges.value.has(ei),
        hover: hovered.value === ei,
      });
    }
  return h;
});

const vEdges = computed(() => {
  const v = [];
  for (let r = 0; r < 4; r++)
    for (let c = 0; c < 5; c++) {
      const ei = vIdx(r, c);
      v.push({
        ei, horizontal: false,
        label: `第 ${r + 1} 行第 ${c + 1} 列的直邊`,
        x1: PAD + c * DOT_STEP,   y1: PAD + r * DOT_STEP,
        x2: PAD + c * DOT_STEP,   y2: PAD + (r+1) * DOT_STEP,
        drawn: edges.value.has(ei),
        hover: hovered.value === ei,
      });
    }
  return v;
});

const hitEdges = computed(() => [...hEdges.value, ...vEdges.value]);

const boxes = computed(() => {
  const b = [];
  for (let br = 0; br < 4; br++)
    for (let bc = 0; bc < 4; bc++) {
      const bi = br * 4 + bc;
      b.push({
        bi,
        x: PAD + bc * DOT_STEP,
        y: PAD + br * DOT_STEP,
        size: DOT_STEP,
        owner: owners.value[bi],
      });
    }
  return b;
});

function onEdgeEnter(ei) {
  if (!edges.value.has(ei) && humanTurn.value) hovered.value = ei;
}
function onEdgeLeave() { hovered.value = -1; }
</script>

<template>
  <div class="game-page" :style="{ '--accent': accent }">
    <GameTopbar title="點格棋" title-en="Dots &amp; Boxes">
      <template #actions>
        <button class="btn btn--accent" @click="restart">重新開始</button>
      </template>
    </GameTopbar>

    <div class="stage">
      <div class="stage__main">
        <BoardModeSwitch v-if="!daily" :model-value="mode" @update:model-value="setMode" />
        <div class="hud">
          <div class="chip">
            <span class="chip__label">{{ firstLabel }}</span>
            <span class="chip__value is-accent">{{ firstScore }}</span>
          </div>
          <div class="chip">
            <span class="chip__label">回合</span>
            <span role="status" class="chip__value">
              {{ gameOver ? '結束' : turn === 1 ? firstLabel : secondLabel }}{{ bonusTurn && !gameOver ? '續走' : '' }}
            </span>
          </div>
          <div class="chip">
            <span class="chip__label">{{ secondLabel }}</span>
            <span class="chip__value">{{ secondScore }}</span>
          </div>
        </div>

        <div class="board-wrap">
          <svg
            class="dots-board"
            :viewBox="`0 0 ${VBOX} ${VBOX}`"
            aria-label="點格棋盤面"
            role="group"
            style="touch-action: none;"
          >
            <!-- Box fills -->
            <rect
              v-for="box in boxes"
              :key="'b'+box.bi"
              :x="box.x + 1"
              :y="box.y + 1"
              :width="box.size - 2"
              :height="box.size - 2"
              :fill="box.owner === 1 ? 'rgba(255,143,163,0.32)' : box.owner === 2 ? 'rgba(120,160,255,0.28)' : 'none'"
              :class="{ 'box-anim': box.owner !== 0 }"
            />

            <!-- Keep each hit target mounted after a move so keyboard focus stays on the board. -->
            <rect
              v-for="e in hitEdges"
              :key="'hit'+e.ei"
              :x="e.x1 + (e.horizontal ? 6 : -16)"
              :y="e.y1 + (e.horizontal ? -16 : 6)"
              :width="e.horizontal ? DOT_STEP - 12 : 32"
              :height="e.horizontal ? 32 : DOT_STEP - 12"
              fill="transparent"
              class="edge-hit"
              role="button"
              :aria-label="e.label + (e.drawn ? '，已畫線' : '，未畫線')"
              :aria-disabled="e.drawn || !humanTurn"
              :tabindex="!e.drawn && humanTurn ? 0 : -1"
              @click="placeEdge(e.ei)"
              @keydown.enter.prevent="placeEdge(e.ei)"
              @keydown.space.prevent="placeEdge(e.ei)"
              @mouseenter="onEdgeEnter(e.ei)"
              @mouseleave="onEdgeLeave"
            />

            <!-- Horizontal edges (lines) -->
            <line
              v-for="e in hEdges"
              :key="'hl'+e.ei"
              :x1="e.x1 + 10" :y1="e.y1"
              :x2="e.x2 - 10" :y2="e.y2"
              class="edge-line"
              :class="{ 'edge-drawn': e.drawn, 'edge-hover': e.hover && !e.drawn }"
              style="pointer-events: none;"
            />
            <!-- Vertical edges (lines) -->
            <line
              v-for="e in vEdges"
              :key="'vl'+e.ei"
              :x1="e.x1" :y1="e.y1 + 10"
              :x2="e.x2" :y2="e.y2 - 10"
              class="edge-line"
              :class="{ 'edge-drawn': e.drawn, 'edge-hover': e.hover && !e.drawn }"
              style="pointer-events: none;"
            />

            <!-- Dots -->
            <circle
              v-for="d in dots"
              :key="`d${d.r}${d.c}`"
              :cx="d.x" :cy="d.y"
              r="6"
              class="dot"
              style="pointer-events: none;"
            />
          </svg>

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
              <span class="stat-val" style="color: #7aa4ff">{{ stats.losses }}</span>
              <span class="stat-lbl">敗</span>
            </div>
          </div>
        </div>

        <div class="panel__group">
          <span class="panel__legend">玩法</span>
          <p class="hint">
            點擊未畫線的邊，或用 Tab 選邊後按 Enter 或空白鍵畫線。<br/>
            畫滿方格四邊即拿下，並可再走一步。<br/>
            邊全部畫完，格子多的一方獲勝。
          </p>
        </div>

        <div class="panel__group">
          <span class="panel__legend">圖例</span>
          <div class="color-legend">
            <div class="color-swatch" style="background: rgba(255,143,163,0.4); border:1px solid rgba(255,143,163,0.7)"></div>
            <span class="hint">{{ firstLabel }}的格子（粉）</span>
          </div>
          <div class="color-legend">
            <div class="color-swatch" style="background: rgba(120,160,255,0.35); border:1px solid rgba(120,160,255,0.7)"></div>
            <span class="hint">{{ secondLabel }}的格子（藍）</span>
          </div>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.dots-board {
  display: block;
  width: min(86vw, 60vh, 500px);
  height: min(86vw, 60vh, 500px);
  border-radius: var(--r-lg);
  background: radial-gradient(130% 120% at 50% 0%, var(--ink-800), var(--ink-900));
  border: 1px solid var(--line);
  box-shadow: var(--shadow-2);
  touch-action: none;
}

.edge-hit[aria-disabled="false"] { cursor: pointer; }
.edge-hit:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}

.edge-line {
  stroke: var(--ink-600);
  stroke-width: 3;
  stroke-linecap: round;
  transition: stroke var(--dur-fast) var(--ease), stroke-width var(--dur-fast) var(--ease), opacity var(--dur-fast) var(--ease);
  opacity: 0.35;
}
.edge-drawn {
  stroke: var(--text-dim);
  stroke-width: 4;
  opacity: 1;
}
.edge-hover {
  stroke: var(--accent);
  stroke-width: 5;
  opacity: 0.85;
  filter: drop-shadow(0 0 4px color-mix(in oklab, var(--accent) 70%, transparent));
}

.dot {
  fill: var(--text);
  opacity: 0.9;
}

.box-anim {
  animation: boxPop 0.32s var(--ease-out);
}
@keyframes boxPop {
  0%   { opacity: 0; transform-origin: center; transform: scale(0.5); }
  70%  { transform: scale(1.08); }
  100% { opacity: 1; transform: scale(1); }
}
@media (prefers-reduced-motion: reduce) {
  .box-anim { animation: none; }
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
.color-legend {
  display: flex;
  align-items: center;
  gap: 0.6rem;
}
.color-swatch {
  width: 20px;
  height: 14px;
  border-radius: 4px;
  flex-shrink: 0;
}
.board-wrap .overlay {
  border-radius: var(--r-lg);
}
</style>
