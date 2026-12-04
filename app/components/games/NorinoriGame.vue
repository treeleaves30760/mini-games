<script setup lang="ts">
import { generateNorinori, emptyNorinori, markNorinori, evaluateNorinori, type NorinoriMark, type NorinoriPuzzle } from '~/games/norinori';

const { ready, seed, round, next } = useEndlessRound();
const puzzle = shallowRef<NorinoriPuzzle | null>(null);
const board = shallowRef<NorinoriMark[]>([]);
const history = shallowRef<NorinoriMark[][]>([]);
const brush = ref<NorinoriMark>('ink');
const cursor = ref(0);
const boardEl = ref<HTMLElement>();
const heading = ref<HTMLElement>();
const instructions = useId();
const tools = [
  { id: 'ink', name: '塗黑', symbol: '●' },
  { id: 'note', name: '留白記號', symbol: '×' },
  { id: 'blank', name: '橡皮擦', symbol: '◇' },
] as const;
const colors = ['#f6dfb9', '#cbe0d7', '#e4d4ea', '#d1dfea', '#ecd4c8', '#d6dfb7', '#eee2a9', '#cbd8c9'];
const regionName = (r: number) => String.fromCharCode(65 + r);
const progress = computed(() => puzzle.value ? evaluateNorinori(puzzle.value, board.value) : null);

// A tap toggles one mark. A swipe decides once from its starting cell whether
// to paint or clear; doubling back or crossing an existing mark never toggles it.
let drag: { before: NorinoriMark[]; mark: NorinoriMark } | null = null;
const stroke = useGridStroke({
  onTap: draw,
  onBegin(i: number) {
    if (!puzzle.value || progress.value?.solved) return;
    drag = { before: board.value, mark: board.value[i] === brush.value ? 'blank' : brush.value };
  },
  onCell(i: number) {
    if (!drag || progress.value?.solved) return;
    cursor.value = i;
    if (board.value[i] === drag.mark) return;
    // Defer recording until the first change, so erasing empty cells costs no undo.
    if (board.value === drag.before) history.value = [...history.value, drag.before];
    board.value = markNorinori(board.value, i, drag.mark);
  },
  onEnd() {
    if (drag && boardEl.value?.contains(document.activeElement)) {
      boardEl.value.querySelector<HTMLButtonElement>(`[data-cell="${cursor.value}"]`)?.focus({ preventScroll: true });
    }
    drag = null;
  },
});
function cancelStroke() {
  drag = null;
  stroke.cancel();
}
function reset() {
  cancelStroke();
  if (!puzzle.value) return;
  board.value = emptyNorinori(puzzle.value);
  history.value = [];
  brush.value = 'ink';
  cursor.value = 0;
}
watch([ready, seed], () => {
  if (!ready.value) return;
  puzzle.value = generateNorinori(seed.value).puzzle;
  reset();
}, { immediate: true });
const met = computed(() => progress.value?.counts.filter(c => c === 2).length ?? 0);
const currentRegion = computed(() => puzzle.value?.regions[cursor.value] ?? 0);
const over = computed(() => progress.value?.counts.flatMap((c, r) => c > 2 ? [regionName(r)] : []).join('、'));
const status = computed(() => {
  const p = progress.value;
  if (!p) return '';
  if (p.solved) return '配置完成，每區的黑格都已成對！';
  const issues: string[] = [];
  if (over.value) issues.push(`${over.value} 區超過兩格`);
  if (p.crowded) issues.push(`${p.crowded} 格與多個黑格共邊`);
  if (issues.length) return issues.join('；') + '。';
  return p.singles ? `${p.singles} 個黑格尚未配對。` : p.ink ? '目前的黑格皆已配對。' : '每區兩格，黑格兩兩成對。';
});
function draw(i: number) {
  if (drag || !puzzle.value || progress.value?.solved) return;
  cursor.value = i;
  const result = markNorinori(board.value, i, brush.value);
  if (result === board.value) return;
  history.value = [...history.value, board.value];
  board.value = result;
}
function undo() {
  cancelStroke();
  const prev = history.value.at(-1);
  if (!prev) return;
  board.value = prev;
  history.value = history.value.slice(0, -1);
}
function nextPuzzle() {
  cancelStroke();
  next();
  nextTick(() => heading.value?.focus());
}
function moveCursor(event: KeyboardEvent, i: number) {
  const n = puzzle.value!.size, r = Math.floor(i / n), c = i % n;
  const moves: Record<string, number> = {
    ArrowUp: Math.max(r - 1, 0) * n + c, ArrowDown: Math.min(r + 1, n - 1) * n + c,
    ArrowLeft: r * n + Math.max(c - 1, 0), ArrowRight: r * n + Math.min(c + 1, n - 1),
  };
  if (!(event.key in moves)) return;
  event.preventDefault();
  boardEl.value?.querySelector<HTMLButtonElement>(`[data-cell="${moves[event.key]}"]`)?.focus();
}
const cells = computed(() => {
  if (!puzzle.value || !progress.value) return [];
  const { size: n, regions } = puzzle.value, p = progress.value;
  return regions.map((r, i) => {
    const x = i % n, y = Math.floor(i / n), mark = board.value[i]!;
    const right = x < n - 1 && regions[i + 1] !== r, bottom = y < n - 1 && regions[i + n] !== r;
    const degree = p.degree[i]!;
    const state = mark === 'note' ? '留白記號' : mark === 'blank' ? '空格' : degree === 0 ? '黑格，尚未配對' : degree > 1 ? '黑格，相鄰黑格過多' : '黑格，有一個共邊夥伴';
    const region = regionName(r);
    return { i, region, tint: colors[r % colors.length], mark, right, bottom, crowded: degree > 1,
      label: `第 ${y + 1} 行第 ${x + 1} 列，${region} 區，${state}。此區 ${p.counts[r]} / 2 黑格` };
  });
});
</script>

<template>
  <div class="game-page nori">
    <GameTopbar title="骨牌分區" title-en="Domino Districts">
      <template #guide>
        <section class="mark-guide">
          <h3>標記與復原</h3>
          <p>點格子放下所選記號，再點同一種記號即可清除。用手指或滑鼠劃過棋盤可以連畫；若從相同記號起筆，整筆都會清除。「復原一筆」能一起撤回整段筆畫。</p>
          <p>× 是留白筆記，不影響通關。鍵盤可用 Tab 進入棋盤，方向鍵移格，Enter 或空白鍵標記。</p>
        </section>
      </template>
    </GameTopbar>
    <main class="district-desk">
      <section class="drawing" aria-label="骨牌分區挑戰">
        <header class="round-head"><h2 ref="heading" tabindex="-1">第 {{ round }} 題</h2>
          <button type="button" class="btn" :disabled="!ready" @click="nextPuzzle">換下一題 →</button>
        </header>
        <p v-if="!puzzle || !progress" role="status" class="loading">正在繪製分區…</p>
        <template v-else>
          <div class="meter"><span>格數達標 <b>{{ met }} / {{ puzzle.regionCount }}</b> 區</span><span>已塗 <b>{{ progress.ink }}</b> 格</span></div>
          <div class="tools" role="group" aria-label="選擇標記">
            <button v-for="t in tools" :key="t.id" type="button" class="btn" :data-tool="t.id" :aria-pressed="brush === t.id" @click="brush = t.id"><i aria-hidden="true">{{ t.symbol }}</i> {{ t.name }}</button>
          </div>
          <span :id="instructions" class="sr-only">方向鍵移格，Enter 或空白鍵標記；可點選或滑動連畫。</span>
          <div class="sheet">
            <div class="sheet-title"><span>分區圖版</span><span>點選或滑動連畫</span></div>
            <div ref="boardEl" class="nori-board" role="group" aria-label="骨牌分區棋盤" :aria-describedby="instructions" :style="{ '--side': puzzle.size }" v-on="stroke.events">
              <button v-for="cell in cells" :key="cell.i" type="button" class="nori-cell" :class="{ 'wall-e': cell.right, 'wall-s': cell.bottom, crowded: cell.crowded }"
                :data-cell="cell.i" :data-region="cell.region" :data-mark="cell.mark" :style="{ '--district': cell.tint }" :tabindex="cursor === cell.i ? 0 : -1" :aria-label="cell.label" :aria-disabled="progress.solved"
                @focus="cursor = cell.i" @keydown="moveCursor($event, cell.i)">
                <span class="district-letter" aria-hidden="true">{{ cell.region }}</span>
                <span v-if="cell.mark === 'ink'" class="ink-piece" aria-hidden="true"><i /></span>
                <span v-else-if="cell.mark === 'note'" class="note-mark" aria-hidden="true">×</span>
              </button>
            </div>
          </div>
          <ul class="counts" aria-label="各分區黑格數，目標兩格">
            <li v-for="(count, r) in progress.counts" :key="r" :class="{ done: count === 2, excess: count > 2, current: r === currentRegion }" :aria-label="`${regionName(r)} 區：${count} / 2 黑格`">
              <b>{{ regionName(r) }}</b> {{ count }}/2<span v-if="count >= 2" aria-hidden="true">{{ count === 2 ? '✓' : '!' }}</span>
            </li>
          </ul>
          <div class="edit-row"><button type="button" class="btn" :disabled="!history.length" @click="undo">復原一筆</button> <button type="button" class="btn" @click="reset">本題重來</button></div>
          <div role="status" aria-live="polite" class="report" :class="{ won: progress.solved, warning: over || progress.crowded }">{{ status }}</div>
          <button v-if="progress.solved" type="button" class="btn btn--accent continue" @click="nextPuzzle">挑戰下一題 →</button>
        </template>
      </section>
    </main>
  </div>
</template>

<style scoped>
.nori { --accent: #edb678; }
.district-desk { width: min(100%, 33rem); margin-inline: auto; padding: clamp(.7rem, 3vw, 1.4rem); }
.drawing { min-width: 0; }
.round-head, .meter, .tools, .edit-row, .sheet-title { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
.sheet-title span:last-child { font: .74rem/1.3 ui-monospace, monospace; letter-spacing: .06em; }
.round-head h2 { font-family: var(--font-display); font-weight: 400; } .round-head h2 { font-size: clamp(1.4rem, 3vw, 2rem); }
.meter, .edit-row { font-size: .92rem; color: var(--text-dim); } .meter { margin: .65rem 0; border-top: 1px solid var(--line-strong); padding-top: .6rem; } .meter b, .edit-row b { color: var(--accent); }
.tools { justify-content: start; gap: .35rem; } .nori .btn { min-height: 44px; } .tools .btn { padding-inline: .65rem; } .tools i { font-style: normal; }
.tools [aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 -3px var(--accent); }
.loading, .mark-guide p { color: var(--text-dim); font-size: .92rem; }
.mark-guide p { line-height: 1.7; margin-top: .35rem; } .mark-guide h3 { font-size: 1rem; }
.sheet { margin-top: .65rem; padding: .6rem clamp(.5rem, 2vw, 1.1rem) 1rem; border-radius: 5px; background: #ded1b8; color: #2a3531; box-shadow: var(--shadow-2); }
.sheet-title { margin-bottom: .5rem; font-size: .82rem; }
.nori-board { touch-action: none; user-select: none; -webkit-user-select: none; margin-inline: auto; width: min(100%, 27rem); aspect-ratio: 1; display: grid; grid-template: repeat(var(--side), minmax(0, 1fr)) / repeat(var(--side), minmax(0, 1fr)); border: 3px solid #29332e; }
.nori-cell { position: relative; display: grid; place-items: center; padding: 0; min-width: 0; min-height: 0; background: var(--district); border-right: 1px solid #898e81; border-bottom: 1px solid #898e81; color: #26332d; user-select: none; }
.nori-cell.wall-e { border-right: 3px solid #29332e; } .nori-cell.wall-s { border-bottom: 3px solid #29332e; }
.nori-cell:focus-visible { outline: 3px solid #7f358b; outline-offset: -4px; z-index: 1; border-radius: 0; }
.district-letter { position: absolute; top: 4%; left: 8%; font: 650 clamp(.65rem, 1.5vw, .82rem)/1.15 ui-monospace, monospace; }
.ink-piece { display: grid; place-items: center; width: 52%; aspect-ratio: 1; margin-top: 9%; border-radius: 20%; background: #26332d; box-shadow: 0 2px 0 #171e19; }
.ink-piece i { width: 23%; aspect-ratio: 1; border-radius: 50%; background: #fff3dc; }
.crowded .ink-piece { border: 2px dashed #ffb19d; } .note-mark { color: #415d63; font-size: clamp(1.1rem, 4vw, 1.65rem); line-height: 1; }
.edit-row { justify-content: start; } .report { margin-top: .65rem; background: var(--ink-800); border-left: 3px solid var(--accent); padding: .6rem .8rem; font-size: .95rem; }
.report.warning { border-color: #ff9b86; } .report.won { color: #a8ebc7; border-color: currentColor; } .continue { margin-top: .6rem; }
.counts { display: flex; flex-wrap: wrap; gap: .3rem; margin: .65rem 0; padding: 0; list-style: none; }
.counts li { padding: .16rem .36rem; border: 1px solid var(--line); border-radius: 4px; color: var(--text-dim); font-size: .78rem; font-variant-numeric: tabular-nums; }
.counts li.current { border-color: var(--accent); } .counts li.done { color: #a8ebc7; } .counts li.excess { color: #ffad98; }
.counts li span { margin-left: .15em; }
@media (forced-colors: active) {
  .ink-piece { forced-color-adjust: none; background: ButtonText; box-shadow: none; }
  .ink-piece i { background: ButtonFace; }
  .crowded .ink-piece { border-color: ButtonFace; }
  .tools [aria-pressed='true'] { outline: 2px solid Highlight; outline-offset: -4px; }
}
</style>
