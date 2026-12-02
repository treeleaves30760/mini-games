<script setup>
import {
  CHESS_LEVELS,
  CHESS_PIECES,
  chooseChessAIMove,
  createChessGame,
  getChessCells,
  getChessLegalMoves,
  getChessLevel,
  getChessStatus,
  oppositeChessSide,
  toChessMoveInput,
} from "~/games/chess";

const accent = "#f2c94c";
const SAVE_KEY = "playground.chess.stats";
const pieceNames = { p: "兵", n: "馬", b: "象", r: "城堡", q: "后", k: "王" };

const props = defineProps({
  seed: { type: [String, Number], default: null },
  daily: { type: Boolean, default: false },
});
const emit = defineEmits(["solved"]);

const game = shallowRef(createChessGame());
const positionKey = ref(game.value.fen());
const selectedSquare = ref(null);
const lastMove = ref(null);
const promotionPrompt = ref(null);
const aiThinking = ref(false);
const aiProgress = ref(null);
const mode = ref("ai");
const local = computed(() => mode.value === "local");
const humanColor = ref("w");
const difficulty = ref("normal");
const moveLog = ref([]);
const stats = reactive({ wins: 0, draws: 0, losses: 0 });
const overlay = reactive({ open: false, title: "", sub: "" });

let rng = makeRng(props.seed);
let aiTimer = null;

/* The deep levels can think for seconds, so the search runs in a Web Worker
   and the board stays interactive. useBoardAI falls back to the main thread
   where workers are unavailable. */
const ai = useBoardAI({
  createWorker: () => new Worker(new URL("../../workers/chess-ai.ts", import.meta.url), { type: "module" }),
  compute: (payload, onProgress) =>
    chooseChessAIMove(payload.fen, payload.aiColor, payload.difficulty, makeRng(payload.seed), { onProgress }),
});

const aiColor = computed(() => oppositeChessSide(humanColor.value));
const boardCells = computed(() => {
  positionKey.value;
  return getChessCells(game.value, local.value ? "w" : humanColor.value);
});

const turn = computed(() => {
  positionKey.value;
  return game.value.turn();
});
const canPlay = computed(() => {
  positionKey.value;
  return !aiThinking.value && !game.value.isGameOver() && (local.value || turn.value === humanColor.value);
});
const legalMoves = computed(() => {
  positionKey.value;
  if (!selectedSquare.value || !canPlay.value) return [];
  return getChessLegalMoves(game.value, selectedSquare.value);
});

const legalTargetSet = computed(() => new Set(legalMoves.value.map((move) => move.to)));
// When the computer opens, its first move alone is not a human turn to undo.
const canUndo = computed(() => !aiThinking.value && moveLog.value.length > (!local.value && humanColor.value === "b" ? 1 : 0));

const statusText = computed(() => {
  positionKey.value;
  if (local.value || game.value.isGameOver()) return getChessStatus(game.value);
  if (aiThinking.value) return "AI 思考中";
  if (game.value.turn() !== humanColor.value) return "等待 AI";
  return game.value.isCheck() ? "你被將軍，請解危" : "輪到你走";
});

const activeLevel = computed(() => getChessLevel(difficulty.value));

const engineText = computed(() => {
  const level = activeLevel.value;
  const quiescence = level.quiescence > 0 ? `＋吃子延伸 ${level.quiescence} 層` : "";
  return `Alpha-beta ${level.depth} 層${quiescence} · 手工評估`;
});

const searchText = computed(() => {
  const info = aiProgress.value;
  if (!info) return aiThinking.value ? "搜尋中…" : "";
  const nodes = info.nodes.toLocaleString("en-US");
  return `第 ${info.depth} 層，${nodes} 節點，${(info.timeMs / 1000).toFixed(1)} 秒`;
});

watch(
  () => props.seed,
  () => {
    rng = makeRng(props.seed);
    restart();
  }
);

watch(mode, restart, { flush: "sync" });

function colorName(color) {
  return color === "w" ? "白方" : "黑方";
}

function syncPosition() {
  positionKey.value = game.value.fen();
}

function pieceGlyph(piece) {
  return piece ? CHESS_PIECES[piece.color][piece.type] : "";
}

function isSelected(square) {
  return selectedSquare.value === square;
}

function isLegalTarget(square) {
  return legalTargetSet.value.has(square);
}

function isLastMove(square) {
  return lastMove.value && (lastMove.value.from === square || lastMove.value.to === square);
}

function cellAria(cell) {
  const piece = cell.piece ? `${colorName(cell.piece.color)}${pieceNames[cell.piece.type]}` : "空格";
  return `${cell.square}: ${piece}${isLegalTarget(cell.square) ? "，可落子" : ""}`;
}

function selectCell(cell) {
  if (!canPlay.value || promotionPrompt.value) return;

  if (selectedSquare.value && isLegalTarget(cell.square)) {
    const moves = legalMoves.value.filter((move) => move.to === cell.square);
    if (moves.length > 1 && moves.some((move) => move.promotion)) {
      promotionPrompt.value = { moves };
      return;
    }
    if (moves[0]) applyHumanMove(moves[0]);
    return;
  }

  if (cell.piece?.color === turn.value) {
    selectedSquare.value = cell.square;
    return;
  }
  selectedSquare.value = null;
}

function applyHumanMove(move, promotion) {
  const applied = game.value.move(toChessMoveInput(move, promotion));
  selectedSquare.value = null;
  promotionPrompt.value = null;
  lastMove.value = { from: applied.from, to: applied.to };
  moveLog.value.push(`${local.value ? colorName(applied.color) : "你"} ${applied.san}`);
  syncPosition();
  if (!resolveGame()) triggerAI();
}

function choosePromotion(piece) {
  const move = promotionPrompt.value?.moves.find((candidate) => candidate.promotion === piece);
  if (move) applyHumanMove(move, piece);
}

function triggerAI() {
  if (local.value || game.value.isGameOver() || game.value.turn() !== aiColor.value) return;
  aiThinking.value = true;
  aiProgress.value = null;
  const started = Date.now();

  ai.request(
    {
      fen: game.value.fen(),
      aiColor: aiColor.value,
      difficulty: difficulty.value,
      seed: rng.int(1, 2_147_483_646),
    },
    {
      onProgress: (info) => {
        aiProgress.value = info;
      },
      onResult: (aiMove) => {
        // Keep a beat of "thinking" so the fast levels do not flicker.
        clearTimeout(aiTimer);
        aiTimer = setTimeout(() => applyAIMove(aiMove), Math.max(0, 180 - (Date.now() - started)));
      },
    }
  );
}

function applyAIMove(aiMove) {
  if (aiMove) {
    aiProgress.value = aiMove;
    const applied = game.value.move({
      from: aiMove.from,
      to: aiMove.to,
      promotion: aiMove.promotion || "q",
    });
    lastMove.value = { from: applied.from, to: applied.to };
    moveLog.value.push(`AI ${applied.san}`);
    syncPosition();
  }
  aiThinking.value = false;
  resolveGame();
}

function stopAI() {
  ai.cancel();
  clearTimeout(aiTimer);
  aiThinking.value = false;
}

function resolveGame() {
  if (!game.value.isGameOver()) return false;
  const status = getChessStatus(game.value);
  if (game.value.isCheckmate()) {
    const winner = oppositeChessSide(game.value.turn());
    if (local.value) {
      overlay.title = `${colorName(winner)}獲勝`;
    } else if (winner === humanColor.value) {
      stats.wins++;
      emit("solved", {});
      overlay.title = "你將死 AI";
    } else {
      stats.losses++;
      overlay.title = "AI 將死你";
    }
  } else {
    if (!local.value) stats.draws++;
    overlay.title = "和棋";
  }
  overlay.sub = status;
  if (!local.value) saveStats();
  overlay.open = true;
  return true;
}

function restart() {
  stopAI();
  aiProgress.value = null;
  game.value = createChessGame();
  selectedSquare.value = null;
  lastMove.value = null;
  promotionPrompt.value = null;
  moveLog.value = [];
  aiThinking.value = false;
  overlay.open = false;
  syncPosition();
  triggerAI();
}

function setSide(side) {
  humanColor.value = side;
  restart();
}

function setDifficulty(next) {
  if (difficulty.value === next) return;
  difficulty.value = next;
  // A search already under way was started at the old level — redo it.
  if (aiThinking.value) {
    stopAI();
    triggerAI();
  }
}

function undoMove() {
  if (!canUndo.value) return;
  game.value.undo();
  moveLog.value = moveLog.value.slice(0, -1);
  if (!local.value && moveLog.value.length && game.value.turn() !== humanColor.value) {
    game.value.undo();
    moveLog.value = moveLog.value.slice(0, -1);
  }
  selectedSquare.value = null;
  lastMove.value = game.value.history({ verbose: true }).at(-1) ?? null;
  promotionPrompt.value = null;
  overlay.open = false;
  syncPosition();
}

function saveStats() {
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(stats));
  } catch (_) {}
}

onMounted(() => {
  try {
    const saved = JSON.parse(localStorage.getItem(SAVE_KEY) || "{}");
    if (saved.wins != null) {
      stats.wins = saved.wins || 0;
      stats.draws = saved.draws || 0;
      stats.losses = saved.losses || 0;
    }
  } catch (_) {}
});

onBeforeUnmount(() => {
  stopAI();
});
</script>

<template>
  <div class="game-page" :style="{ '--accent': accent }">
    <GameTopbar title="西洋棋" title-en="Chess">
      <template #actions>
        <button class="btn" :disabled="!canUndo" @click="undoMove">悔棋</button>
        <button class="btn btn--accent" @click="restart">重新開始</button>
      </template>
    </GameTopbar>

    <div class="stage chess-stage">
      <div class="stage__main">
        <div class="hud">
          <div v-if="!local" class="chip">
            <span class="chip__label">你</span>
            <span class="chip__value is-accent">{{ humanColor === 'w' ? '白' : '黑' }}</span>
          </div>
          <div class="chip">
            <span class="chip__label">狀態</span>
            <span class="chip__value chip__value--text" role="status">{{ statusText }}</span>
          </div>
          <div v-if="!local" class="chip">
            <span class="chip__label">AI</span>
            <span class="chip__value">{{ activeLevel.label }}</span>
          </div>
        </div>

        <div class="board-wrap chess-wrap">
          <div class="chess-board" role="grid" aria-label="西洋棋棋盤">
            <button
              v-for="cell in boardCells"
              :key="cell.square"
              class="chess-cell"
              :class="{
                'is-light': cell.light,
                'is-dark': !cell.light,
                'is-selected': isSelected(cell.square),
                'is-legal': isLegalTarget(cell.square),
                'is-last': isLastMove(cell.square),
              }"
              :aria-label="cellAria(cell)"
              :aria-pressed="isSelected(cell.square)"
              :disabled="!canPlay || !!promotionPrompt"
              @click="selectCell(cell)"
            >
              <span v-if="cell.piece" class="chess-piece" :class="`piece-${cell.piece.color}`">
                {{ pieceGlyph(cell.piece) }}
              </span>
              <span v-if="isLegalTarget(cell.square)" class="target-dot" aria-hidden="true"></span>
              <span class="coord coord--file" aria-hidden="true">{{ cell.square[0] }}</span>
              <span class="coord coord--rank" aria-hidden="true">{{ cell.square[1] }}</span>
            </button>
          </div>

          <div class="promotion-pop" v-if="promotionPrompt" role="group" aria-label="選擇升變">
            <div class="promotion-pop__title">{{ colorName(turn) }}選擇升變</div>
            <div class="promotion-pop__choices">
              <button
                v-for="piece in ['q', 'r', 'b', 'n']"
                :key="piece"
                class="promotion-choice"
                :aria-label="`升變為${pieceNames[piece]}`"
                @click="choosePromotion(piece)"
              >
                {{ CHESS_PIECES[turn][piece] }}
              </button>
            </div>
          </div>

          <div class="overlay" :class="{ 'is-open': overlay.open }">
            <div class="overlay__card">
              <h2 class="overlay__title">{{ overlay.title }}</h2>
              <p class="overlay__sub">{{ overlay.sub }}</p>
              <div class="overlay__actions">
                <button class="btn" @click="overlay.open = false">繼續觀看</button>
                <button class="btn btn--accent" @click="restart">再來一局</button>
              </div>
            </div>
          </div>
        </div>
      </div>

      <aside class="panel">
        <BoardModeSwitch v-if="!daily" v-model="mode" />
        <p v-if="local" class="hint">白方先行。兩人在同一棋盤輪流選棋子，再點選落點。</p>
        <div v-if="!local" class="panel__group">
          <span class="panel__legend">執棋</span>
          <div class="seg">
            <button :aria-pressed="humanColor === 'w'" @click="setSide('w')">白方</button>
            <button :aria-pressed="humanColor === 'b'" @click="setSide('b')">黑方</button>
          </div>
        </div>

        <div v-if="!local" class="panel__group">
          <span class="panel__legend">電腦強度</span>
          <div class="levels">
            <button
              v-for="level in CHESS_LEVELS"
              :key="level.id"
              class="level"
              :aria-pressed="difficulty === level.id"
              @click="setDifficulty(level.id)"
            >
              <span class="level__name">{{ level.label }}</span>
              <span class="level__depth">{{ level.depth }} 層</span>
            </button>
          </div>
          <p class="hint">{{ activeLevel.note }}</p>
          <p class="search-line" v-if="searchText">{{ searchText }}</p>
        </div>

        <div v-if="!local" class="panel__group">
          <span class="panel__legend">戰績</span>
          <p class="hint">勝 {{ stats.wins }} ／ 和 {{ stats.draws }} ／ 負 {{ stats.losses }}</p>
        </div>

        <div class="panel__group" v-if="moveLog.length">
          <span class="panel__legend">最近棋步</span>
          <ol class="move-list">
            <li v-for="(move, index) in moveLog.slice(-8)" :key="`${move}-${index}`">{{ move }}</li>
          </ol>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.chess-stage {
  max-width: 1240px;
}
.chip__value--text {
  width: 8.5em;
  font-size: 1rem;
  line-height: 1.25;
  white-space: nowrap;
}
.chess-wrap {
  position: relative;
}
.chess-board {
  display: grid;
  grid-template-columns: repeat(8, 1fr);
  width: min(92vw, 70vh, 560px);
  aspect-ratio: 1;
  border-radius: var(--r-md);
  overflow: hidden;
  border: 1px solid color-mix(in oklab, var(--accent) 35%, var(--line));
  box-shadow: var(--shadow-2), 0 0 0 1px rgba(255,255,255,0.04) inset;
}
.chess-cell {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  min-width: 0;
  border: 0;
  cursor: pointer;
  touch-action: manipulation;
  transition: filter var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease);
}
.chess-cell:disabled {
  cursor: default;
}
.chess-cell.is-light {
  background: #ead8aa;
}
.chess-cell.is-dark {
  background: #7b5b38;
}
.chess-cell:not(:disabled):hover {
  filter: brightness(1.08);
}
.chess-cell.is-selected {
  box-shadow: inset 0 0 0 4px var(--accent);
}
.chess-cell.is-last {
  box-shadow: inset 0 0 0 4px color-mix(in oklab, var(--accent) 55%, transparent);
}
.chess-cell.is-selected.is-last {
  box-shadow: inset 0 0 0 4px var(--accent);
}
.chess-piece {
  position: relative;
  z-index: 2;
  display: block;
  font-family: "Times New Roman", Georgia, serif;
  font-size: clamp(2rem, 8vw, 4.25rem);
  line-height: 1;
  text-shadow: 0 3px 8px rgba(0,0,0,0.38);
  transform: translateY(-0.02em);
}
.piece-w {
  color: #fff8df;
  -webkit-text-stroke: 1px rgba(43, 25, 12, 0.45);
}
.piece-b {
  color: #18110c;
  -webkit-text-stroke: 1px rgba(255, 242, 199, 0.25);
}
.target-dot {
  position: absolute;
  z-index: 3;
  width: 27%;
  height: 27%;
  border-radius: 50%;
  background: color-mix(in oklab, var(--accent) 78%, transparent);
  box-shadow: 0 0 14px color-mix(in oklab, var(--accent) 65%, transparent);
  pointer-events: none;
}
.chess-cell:has(.chess-piece) .target-dot {
  width: 74%;
  height: 74%;
  background: transparent;
  border: 4px solid color-mix(in oklab, var(--accent) 80%, transparent);
}
.coord {
  position: absolute;
  z-index: 4;
  font-family: var(--font-mono);
  font-size: clamp(0.55rem, 1.8vw, 0.72rem);
  font-weight: 700;
  color: rgba(20, 14, 8, 0.58);
  pointer-events: none;
}
.is-dark .coord {
  color: rgba(255, 244, 210, 0.58);
}
.coord--file {
  right: 0.28rem;
  bottom: 0.12rem;
}
.coord--rank {
  left: 0.28rem;
  top: 0.12rem;
}
.promotion-pop {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 12;
  transform: translate(-50%, -50%);
  min-width: min(300px, 82vw);
  padding: 1rem;
  border-radius: var(--r-md);
  background: linear-gradient(180deg, var(--ink-800), var(--ink-900));
  border: 1px solid color-mix(in oklab, var(--accent) 42%, var(--line));
  box-shadow: var(--shadow-3), var(--glow);
}
.promotion-pop__title {
  margin-bottom: 0.75rem;
  font-family: var(--font-mono);
  font-size: 0.78rem;
  letter-spacing: 0.14em;
  color: var(--text-faint);
  text-align: center;
}
.promotion-pop__choices {
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: 0.5rem;
}
.promotion-choice {
  min-height: 56px;
  border-radius: var(--r-sm);
  background: var(--accent);
  color: #18110c;
  font-family: Georgia, serif;
  font-size: 2rem;
  cursor: pointer;
}
.levels {
  display: grid;
  gap: 0.3rem;
  padding: 0.3rem;
  border-radius: var(--r-sm);
  background: var(--ink-900);
  border: 1px solid var(--line);
}
.level {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 0.6rem;
  padding: 0.5rem 0.7rem;
  border-radius: calc(var(--r-sm) - 4px);
  color: var(--text-dim);
  cursor: pointer;
  transition: background var(--dur-fast) var(--ease), color var(--dur-fast) var(--ease),
    box-shadow var(--dur-fast) var(--ease);
}
.level:hover {
  color: var(--text);
}
.level[aria-pressed="true"] {
  background: var(--accent);
  color: var(--accent-ink);
  box-shadow: var(--glow-sm);
}
.level__name {
  font-family: var(--font-display);
  font-size: 0.95rem;
  font-weight: 700;
}
.level__depth {
  font-family: var(--font-mono);
  font-size: 0.8rem;
  opacity: 0.75;
}
.hint--engine {
  font-size: 0.82rem;
  color: var(--text-faint);
}
.search-line {
  margin: 0;
  font-family: var(--font-mono);
  font-size: 0.8rem;
  color: color-mix(in oklab, var(--accent) 80%, var(--text));
}
.move-list {
  display: grid;
  gap: 0.28rem;
  margin: 0;
  padding-left: 1.2rem;
  color: var(--text-dim);
  font-family: var(--font-mono);
  font-size: 0.85rem;
}
@media (max-width: 520px) {
  .chip__value--text {
    width: 7.2em;
    font-size: 0.88rem;
  }
  .coord {
    display: none;
  }
}
</style>
