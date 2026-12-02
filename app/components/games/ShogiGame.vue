<script setup>
import {
  Color,
  PieceType,
  SHOGI_LEVELS,
  chooseShogiAIMove,
  createShogiPosition,
  formatShogiMove,
  getLegalShogiMoves,
  getShogiCells,
  getShogiHandPieces,
  getShogiLevel,
  oppositeShogiColor,
  shogiColorName,
  shogiPieceLabel,
} from "~/games/shogi";

const accent = "#ff7a59";
const SAVE_KEY = "playground.shogi.stats";

const props = defineProps({
  seed: { type: [String, Number], default: null },
  daily: { type: Boolean, default: false },
});
const emit = defineEmits(["solved"]);

const position = shallowRef(createShogiPosition());
const positionKey = ref(position.value.sfen);
const selected = ref(null);
const promotionPrompt = ref(null);
const aiThinking = ref(false);
const aiProgress = ref(null);
const mode = ref("ai");
const local = computed(() => mode.value === "local");
const humanColor = ref(Color.BLACK);
const difficulty = ref("normal");
const gameOver = ref(false);
const moveLog = ref([]);
const stats = reactive({ wins: 0, losses: 0 });
const overlay = reactive({ open: false, title: "", sub: "" });

let rng = makeRng(props.seed);
let aiTimer = null;

/* The deep levels can think for seconds, so the search runs in a Web Worker
   and the board stays interactive. useBoardAI falls back to the main thread
   where workers are unavailable. */
const ai = useBoardAI({
  createWorker: () => new Worker(new URL("../../workers/shogi-ai.ts", import.meta.url), { type: "module" }),
  compute: (payload, onProgress) =>
    chooseShogiAIMove(payload.sfen, payload.difficulty, makeRng(payload.seed), { onProgress }),
});

const aiColor = computed(() => oppositeShogiColor(humanColor.value));
const bottomColor = computed(() => local.value ? Color.BLACK : humanColor.value);
const boardCells = computed(() => {
  positionKey.value;
  return getShogiCells(position.value, bottomColor.value);
});
const hands = computed(() => {
  positionKey.value;
  return [oppositeShogiColor(bottomColor.value), bottomColor.value].map(color => ({
    color,
    pieces: getShogiHandPieces(position.value, color),
  }));
});
const turn = computed(() => {
  positionKey.value;
  return position.value.color;
});
const canPlay = computed(() => !aiThinking.value && !gameOver.value && (local.value || turn.value === humanColor.value));
const allHumanMoves = computed(() => {
  positionKey.value;
  if (!canPlay.value) return [];
  return getLegalShogiMoves(position.value);
});
const selectedMoves = computed(() => {
  if (!selected.value) return [];
  const key = selectedKey(selected.value);
  return allHumanMoves.value.filter((move) => moveFromKey(move) === key);
});
const legalTargetSet = computed(() => new Set(selectedMoves.value.map((move) => move.to.usi)));
const canUndo = computed(() => !aiThinking.value && moveLog.value.length > (!local.value && humanColor.value === Color.WHITE ? 1 : 0));

const statusText = computed(() => {
  positionKey.value;
  if (gameOver.value) return local.value ? overlay.title : "終局";
  if (local.value) return `${shogiColorName(turn.value)}${position.value.checked ? "被王手" : "回合"}`;
  if (aiThinking.value) return "AI 思考中";
  if (position.value.color !== humanColor.value) return "等待 AI";
  if (position.value.checked) return "王手，請解危";
  return "輪到你指";
});

const activeLevel = computed(() => getShogiLevel(difficulty.value));

const engineText = computed(() => {
  const level = activeLevel.value;
  const quiescence = level.quiescence > 0 ? `＋吃子延伸 ${level.quiescence} 層` : "";
  return `Alpha-beta ${level.depth} 層${quiescence} · 持駒/升變評估`;
});

const searchText = computed(() => {
  const info = aiProgress.value;
  if (!info) return aiThinking.value ? "搜尋中…" : "";
  const nodes = info.nodes.toLocaleString("en-US");
  return `第 ${info.depth} 層，${nodes} 節點，${(info.timeMs / 1000).toFixed(1)}s`;
});

watch(
  () => props.seed,
  () => {
    rng = makeRng(props.seed);
    restart();
  }
);

watch(mode, restart, { flush: "sync" });

function ownerName(color) {
  if (local.value) return shogiColorName(color);
  return color === humanColor.value ? "你" : "AI";
}

function syncPosition() {
  positionKey.value = position.value.sfen;
}

function selectedKey(value) {
  return value.kind === "hand" ? `hand:${value.type}` : `board:${value.usi}`;
}

function moveFromKey(move) {
  return typeof move.from === "string" ? `hand:${move.from}` : `board:${move.from.usi}`;
}

function isSelectedBoard(usi) {
  return selected.value?.kind === "board" && selected.value.usi === usi;
}

function isSelectedHand(color, type) {
  return turn.value === color && selected.value?.kind === "hand" && selected.value.type === type;
}

function isLegalTarget(usi) {
  return legalTargetSet.value.has(usi);
}

function isPromoted(type) {
  return [
    PieceType.PROM_PAWN,
    PieceType.PROM_LANCE,
    PieceType.PROM_KNIGHT,
    PieceType.PROM_SILVER,
    PieceType.HORSE,
    PieceType.DRAGON,
  ].includes(type);
}

function cellAria(cell) {
  const piece = cell.piece ? `${ownerName(cell.piece.color)}${shogiPieceLabel(cell.piece.type)}` : "空";
  return `${cell.usi}: ${piece}${isLegalTarget(cell.usi) ? "，可落子" : ""}`;
}

function clickBoard(cell) {
  if (!canPlay.value || promotionPrompt.value) return;

  if (selected.value && isLegalTarget(cell.usi)) {
    const moves = selectedMoves.value.filter((move) => move.to.usi === cell.usi);
    if (moves.length > 1 && moves.some((move) => move.promote)) {
      promotionPrompt.value = { moves };
      return;
    }
    if (moves[0]) applyHumanMove(moves[0]);
    return;
  }

  if (cell.piece?.color === turn.value) {
    selected.value = { kind: "board", usi: cell.usi };
    return;
  }
  selected.value = null;
}

function clickHand(color, piece) {
  if (!canPlay.value || promotionPrompt.value || turn.value !== color) return;
  selected.value = { kind: "hand", type: piece.type };
}

function choosePromotion(promote) {
  const move = promotionPrompt.value?.moves.find((candidate) => candidate.promote === promote);
  if (move) applyHumanMove(move);
}

function applyHumanMove(move) {
  const text = `${ownerName(turn.value)} ${formatShogiMove(position.value, move)}`;
  if (!position.value.doMove(move)) return;
  moveLog.value.push({ move, text });
  selected.value = null;
  promotionPrompt.value = null;
  syncPosition();
  if (!resolveGame()) triggerAI();
}

function triggerAI() {
  if (local.value || gameOver.value || position.value.color !== aiColor.value) return;
  aiThinking.value = true;
  aiProgress.value = null;
  const started = Date.now();

  ai.request(
    { sfen: position.value.sfen, difficulty: difficulty.value, seed: rng.int(1, 2_147_483_646) },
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
    const move = position.value.createMoveByUSI(aiMove.usi);
    if (move) {
      const text = formatShogiMove(position.value, move);
      position.value.doMove(move);
      moveLog.value.push({ move, text: `AI ${text}` });
      syncPosition();
    }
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
  if (getLegalShogiMoves(position.value).length > 0) return false;
  gameOver.value = true;
  const winner = oppositeShogiColor(position.value.color);
  if (local.value) {
    overlay.title = `${shogiColorName(winner)}獲勝`;
    overlay.sub = `${shogiColorName(turn.value)}無合法棋步。`;
  } else if (winner === humanColor.value) {
    stats.wins++;
    emit("solved", {});
    overlay.title = "你詰住 AI";
    overlay.sub = `${shogiColorName(winner)}獲勝。`;
  } else {
    stats.losses++;
    overlay.title = "AI 詰住你";
    overlay.sub = `${shogiColorName(winner)}獲勝。`;
  }
  if (!local.value) saveStats();
  overlay.open = true;
  return true;
}

function restart() {
  stopAI();
  aiProgress.value = null;
  position.value = createShogiPosition();
  selected.value = null;
  promotionPrompt.value = null;
  aiThinking.value = false;
  gameOver.value = false;
  overlay.open = false;
  moveLog.value = [];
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
  let undone = 0;
  while (moveLog.value.length > 0 && undone < 2) {
    const last = moveLog.value[moveLog.value.length - 1];
    position.value.undoMove(last.move);
    moveLog.value = moveLog.value.slice(0, -1);
    undone++;
    if (local.value || position.value.color === humanColor.value) break;
  }
  selected.value = null;
  promotionPrompt.value = null;
  gameOver.value = false;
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
    <GameTopbar title="將棋" title-en="Shogi">
      <template #actions>
        <button class="btn" :disabled="!canUndo" @click="undoMove">悔棋</button>
        <button class="btn btn--accent" @click="restart">重新開始</button>
      </template>
    </GameTopbar>

    <div class="stage shogi-stage">
      <div class="stage__main">
        <div class="hud">
          <div v-if="!local" class="chip">
            <span class="chip__label">你</span>
            <span class="chip__value is-accent">{{ shogiColorName(humanColor) }}</span>
          </div>
          <div class="chip">
            <span class="chip__label">狀態</span>
            <span class="chip__value chip__value--text" role="status">{{ statusText }}</span>
          </div>
          <div v-if="!local" class="chip">
            <span class="chip__label">手番</span>
            <span class="chip__value">{{ shogiColorName(position.color) }}</span>
          </div>
        </div>

        <div class="board-wrap shogi-wrap">
          <div
            v-for="hand in hands"
            :key="hand.color"
            class="hand-row"
            :class="{ 'is-active': canPlay && hand.color === turn, 'hand-row--bottom': hand.color === bottomColor }"
            role="group"
            :aria-label="`${ownerName(hand.color)}的持駒`"
          >
            <span class="hand-row__label">{{ ownerName(hand.color) }}的持駒</span>
            <div class="hand-row__pieces">
              <span v-if="!hand.pieces.length" class="hand-empty">無</span>
              <button
                v-for="piece in hand.pieces"
                :key="piece.type"
                class="hand-chip"
                :aria-label="`${ownerName(hand.color)}的${piece.label}，${piece.count}枚`"
                :aria-pressed="isSelectedHand(hand.color, piece.type)"
                :disabled="!canPlay || !!promotionPrompt || hand.color !== turn"
                @click="clickHand(hand.color, piece)"
              >
                {{ piece.label }}<small>×{{ piece.count }}</small>
              </button>
            </div>
          </div>

          <div class="shogi-board" role="grid" aria-label="日本將棋盤面">
            <button
              v-for="cell in boardCells"
              :key="cell.usi"
              class="shogi-cell"
              :class="{
                'is-selected': isSelectedBoard(cell.usi),
                'is-legal': isLegalTarget(cell.usi),
              }"
              :aria-label="cellAria(cell)"
              :aria-pressed="isSelectedBoard(cell.usi)"
              :disabled="!canPlay || !!promotionPrompt"
              @click="clickBoard(cell)"
            >
              <span class="square-coord" aria-hidden="true">{{ cell.file }}{{ cell.rank }}</span>
              <span
                v-if="cell.piece"
                class="shogi-piece"
                :class="{
                  'piece--opponent': cell.piece.color !== bottomColor,
                  'piece--promoted': isPromoted(cell.piece.type),
                }"
              >
                {{ shogiPieceLabel(cell.piece.type) }}
              </span>
              <span v-if="isLegalTarget(cell.usi)" class="target-dot" aria-hidden="true"></span>
            </button>
          </div>

          <div class="promotion-pop" v-if="promotionPrompt" role="group" aria-label="選擇升變">
            <div class="promotion-pop__title">{{ shogiColorName(turn) }}要升變嗎？</div>
            <div class="promotion-pop__choices">
              <button class="btn btn--accent" @click="choosePromotion(true)">成</button>
              <button class="btn" @click="choosePromotion(false)">不成</button>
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
        <p v-if="local" class="hint">先手在下、後手在上。輪到你時，選擇盤上的棋子或自己的持駒，再點選落點。</p>
        <div v-if="!local" class="panel__group">
          <span class="panel__legend">執棋</span>
          <div class="seg">
            <button :aria-pressed="humanColor === Color.BLACK" @click="setSide(Color.BLACK)">先手</button>
            <button :aria-pressed="humanColor === Color.WHITE" @click="setSide(Color.WHITE)">後手</button>
          </div>
        </div>

        <div v-if="!local" class="panel__group">
          <span class="panel__legend">電腦強度</span>
          <div class="levels">
            <button
              v-for="level in SHOGI_LEVELS"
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
          <p class="hint">勝 {{ stats.wins }} ／ 負 {{ stats.losses }}</p>
        </div>

        <div class="panel__group" v-if="moveLog.length">
          <span class="panel__legend">最近棋步</span>
          <ol class="move-list">
            <li v-for="(entry, index) in moveLog.slice(-10)" :key="`${entry.text}-${index}`">{{ entry.text }}</li>
          </ol>
        </div>
      </aside>
    </div>
  </div>
</template>

<style scoped>
.shogi-stage {
  max-width: 1260px;
}
.chip__value--text {
  width: 7.8em;
  font-size: 1rem;
  line-height: 1.25;
  white-space: nowrap;
}
.shogi-wrap {
  position: relative;
  display: grid;
  gap: 0.75rem;
  justify-items: center;
}
.shogi-board {
  display: grid;
  grid-row: 2;
  grid-template-columns: repeat(9, 1fr);
  width: min(92vw, 68vh, 585px);
  aspect-ratio: 1;
  border-radius: var(--r-md);
  overflow: hidden;
  background:
    linear-gradient(90deg, rgba(255,255,255,0.08), transparent 26%, rgba(0,0,0,0.12)),
    #c8944f;
  border: 1px solid color-mix(in oklab, var(--accent) 40%, var(--line));
  box-shadow: var(--shadow-2), inset 0 0 40px rgba(70, 36, 12, 0.42);
}
.shogi-cell {
  position: relative;
  display: grid;
  place-items: center;
  aspect-ratio: 1;
  min-width: 0;
  border: 1px solid rgba(75, 43, 16, 0.44);
  background: transparent;
  cursor: pointer;
  touch-action: manipulation;
  transition: background var(--dur-fast) var(--ease), box-shadow var(--dur-fast) var(--ease);
}
.shogi-cell:disabled {
  cursor: default;
}
.shogi-cell:not(:disabled):hover {
  background: rgba(255, 238, 185, 0.22);
}
.shogi-cell.is-selected {
  box-shadow: inset 0 0 0 3px var(--accent);
}
.shogi-cell.is-legal {
  background: color-mix(in oklab, var(--accent) 18%, transparent);
}
.square-coord {
  position: absolute;
  right: 0.16rem;
  top: 0.1rem;
  z-index: 1;
  font-family: var(--font-mono);
  font-size: clamp(0.48rem, 1.6vw, 0.62rem);
  color: rgba(68, 36, 12, 0.45);
  pointer-events: none;
}
.shogi-piece {
  position: relative;
  z-index: 2;
  display: grid;
  place-items: center;
  width: 78%;
  height: 86%;
  padding-top: 10%;
  clip-path: polygon(50% 0, 90% 20%, 82% 100%, 18% 100%, 10% 20%);
  background: linear-gradient(180deg, #fff0bf, #d7a95e);
  color: #2a1709;
  border: 1px solid rgba(67, 35, 10, 0.45);
  font-family: var(--font-display);
  font-size: clamp(1rem, 4vw, 2.05rem);
  font-weight: 800;
  line-height: 1;
  box-shadow: 0 3px 8px rgba(40, 20, 6, 0.35);
}
.piece--opponent {
  transform: rotate(180deg);
  background: linear-gradient(180deg, #e9bf79, #9d6935);
}
.piece--promoted {
  color: #9b1c1c;
}
.target-dot {
  position: absolute;
  z-index: 3;
  width: 26%;
  height: 26%;
  border-radius: 50%;
  background: color-mix(in oklab, var(--accent) 78%, transparent);
  box-shadow: 0 0 14px color-mix(in oklab, var(--accent) 65%, transparent);
  pointer-events: none;
}
.shogi-cell:has(.shogi-piece) .target-dot {
  width: 80%;
  height: 86%;
  border-radius: 10px;
  background: transparent;
  border: 3px solid color-mix(in oklab, var(--accent) 80%, transparent);
}
.hand-row {
  width: min(92vw, 68vh, 585px);
  min-height: 52px;
  grid-row: 1;
  display: grid;
  grid-template-columns: auto 1fr;
  align-items: center;
  gap: 0.7rem;
  padding: 0.55rem 0.7rem;
  border-radius: var(--r-sm);
  background: linear-gradient(180deg, var(--ink-850), var(--ink-900));
  border: 1px solid var(--line);
}
.hand-row--bottom {
  grid-row: 3;
}
.hand-row.is-active {
  border-color: color-mix(in oklab, var(--accent) 60%, var(--line));
}
.hand-row__label {
  font-family: var(--font-mono);
  font-size: 0.72rem;
  letter-spacing: 0.12em;
  color: var(--text-faint);
}
.hand-row__pieces {
  display: flex;
  flex-wrap: wrap;
  gap: 0.4rem;
  justify-content: flex-end;
}
.hand-row--bottom .hand-row__pieces {
  justify-content: flex-start;
}
.hand-chip {
  display: inline-flex;
  align-items: baseline;
  gap: 0.18rem;
  min-height: 44px;
  min-width: 44px;
  padding: 0.35rem 0.55rem;
  border-radius: var(--r-xs);
  background: color-mix(in oklab, var(--accent) 12%, var(--ink-700));
  border: 1px solid color-mix(in oklab, var(--accent) 25%, var(--line));
  color: var(--text);
  font-family: var(--font-display);
  font-weight: 800;
}
.hand-chip small {
  font-family: var(--font-mono);
  color: var(--text-dim);
}
.hand-chip:not(:disabled) {
  cursor: pointer;
  touch-action: manipulation;
}
.hand-chip[aria-pressed="true"] {
  background: var(--accent);
  color: var(--accent-ink);
  box-shadow: var(--glow-sm);
}
.hand-empty {
  min-height: 34px;
  display: inline-flex;
  align-items: center;
  color: var(--text-faint);
  font-family: var(--font-mono);
  font-size: 0.78rem;
}
.promotion-pop {
  position: absolute;
  left: 50%;
  top: 50%;
  z-index: 12;
  transform: translate(-50%, -50%);
  min-width: min(260px, 80vw);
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
  grid-template-columns: 1fr 1fr;
  gap: 0.5rem;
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
@media (max-width: 560px) {
  .chip__value--text {
    width: 6.8em;
    font-size: 0.88rem;
  }
  .square-coord {
    display: none;
  }
  .hand-row {
    grid-template-columns: 1fr;
    justify-items: start;
  }
  .hand-row__pieces,
  .hand-row--bottom .hand-row__pieces {
    justify-content: flex-start;
  }
}
</style>
