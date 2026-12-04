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
function reset() {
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
const progress = computed(() => puzzle.value ? evaluateNorinori(puzzle.value, board.value) : null);
const met = computed(() => progress.value?.counts.filter(c => c === 2).length ?? 0);
const currentRegion = computed(() => puzzle.value?.regions[cursor.value] ?? 0);
const over = computed(() => progress.value?.counts.flatMap((c, r) => c > 2 ? [regionName(r)] : []).join('、'));
const status = computed(() => {
  const p = progress.value;
  if (!p) return '';
  if (p.solved) return '骨牌配置完成！每區恰好兩格，所有黑格都已配對。';
  const issues: string[] = [];
  if (over.value) issues.push(`${over.value} 區超過兩格`);
  if (p.crowded) issues.push(`${p.crowded} 格與多個黑格共邊`);
  if (issues.length) return issues.join('；') + '。';
  return p.singles ? `${p.singles} 個黑格還在等夥伴。` : p.ink ? '已塗的黑格皆成對，繼續查看各區格數。' : '每區塗黑兩格，讓每個黑格恰好有一個共邊夥伴。';
});
function draw(i: number, tool = brush.value) {
  if (!puzzle.value || progress.value?.solved) return;
  cursor.value = i;
  const result = markNorinori(board.value, i, tool);
  if (result === board.value) return;
  history.value = [...history.value, board.value];
  board.value = result;
}
function undo() {
  const prev = history.value.at(-1);
  if (!prev) return;
  board.value = prev;
  history.value = history.value.slice(0, -1);
}
function nextPuzzle() {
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
    <GameTopbar title="骨牌分區" title-en="Domino Districts" />
    <main class="district-desk">
      <section class="drawing" aria-label="骨牌分區挑戰">
        <header class="round-head"><div><p class="eyebrow">墨格習作 <span>/ DOMINO DISTRICTS</span></p><h2 ref="heading" tabindex="-1">第 {{ round }} 題</h2></div>
          <button type="button" class="btn" :disabled="!ready" @click="nextPuzzle">換下一題 →</button>
        </header>
        <p v-if="!puzzle || !progress" role="status" class="loading">正在繪製分區…</p>
        <template v-else>
          <div class="meter"><span>格數達標 <b>{{ met }} / {{ puzzle.regionCount }}</b> 區</span><span>已塗 <b>{{ progress.ink }}</b> 格</span></div>
          <div class="tools" role="group" aria-label="選擇標記">
            <button v-for="t in tools" :key="t.id" type="button" class="btn" :data-tool="t.id" :aria-pressed="brush === t.id" @click="brush = t.id"><i aria-hidden="true">{{ t.symbol }}</i> {{ t.name }}</button>
          </div>
          <p class="hint-line">點格子標記；再點同一記號即可清除。</p>
          <div class="sheet">
            <div class="sheet-title"><span>分區圖版</span><span>{{ puzzle.size }} × {{ puzzle.size }} ／ 每區 2 黑格</span></div>
            <div ref="boardEl" class="nori-board" role="group" aria-label="骨牌分區棋盤" :aria-describedby="instructions" :style="{ '--side': puzzle.size }">
              <button v-for="cell in cells" :key="cell.i" type="button" class="nori-cell" :class="{ 'wall-e': cell.right, 'wall-s': cell.bottom, crowded: cell.crowded }"
                :data-cell="cell.i" :data-region="cell.region" :data-mark="cell.mark" :style="{ '--district': cell.tint }" :tabindex="cursor === cell.i ? 0 : -1" :aria-label="cell.label" :aria-disabled="progress.solved"
                @focus="cursor = cell.i" @click="draw(cell.i)" @keydown="moveCursor($event, cell.i)">
                <span class="district-letter" aria-hidden="true">{{ cell.region }}</span>
                <span v-if="cell.mark === 'ink'" class="ink-piece" aria-hidden="true"><i /></span>
                <span v-else-if="cell.mark === 'note'" class="note-mark" aria-hidden="true">×</span>
              </button>
            </div>
          </div>
          <div class="edit-row"><span>目前 <b>{{ regionName(currentRegion) }}</b> 區：{{ progress.counts[currentRegion] }} / 2</span>
            <div><button type="button" class="btn" :disabled="!history.length" @click="undo">復原一步</button> <button type="button" class="btn" @click="reset">本題重來</button></div>
          </div>
          <div role="status" aria-live="polite" class="report" :class="{ won: progress.solved, warning: over || progress.crowded }">{{ status }}</div>
          <button v-if="progress.solved" type="button" class="btn btn--accent continue" @click="nextPuzzle">挑戰下一題 →</button>
        </template>
      </section>
      <aside class="field-notes"><p class="eyebrow">解題手冊 <span>/ FIELD NOTES</span></p>
        <h3>兩格一組</h3><p>粗線框起一區，相同字母屬於同區。每區恰好塗黑兩格，但它們不一定要彼此相連。</p>
        <p>每個黑格只能與一個黑格共邊，組成橫向或直向骨牌。骨牌可跨區，兩塊骨牌可碰角，不能共邊。</p>
        <h3>從小區開始</h3><p>若某區只有兩格，兩格都必須塗黑。一旦兩個黑格成對，它們外側的共邊鄰格都可標 ×，避免連成三格。</p>
        <p>× 是留白筆記，不影響通關。只要符合所有規則就算解開，不必猜特定配置。</p>
        <p :id="instructions" class="keys">鍵盤：Tab 選工具與棋盤，方向鍵移格，Enter 或空白鍵標記。</p>
        <div v-if="progress" class="counts"><h3>分區核對</h3><ul><li v-for="(count, r) in progress.counts" :key="r" :class="{ done: count === 2, excess: count > 2 }">{{ regionName(r) }} 區 <b>{{ count }} / 2</b><span>{{ count === 2 ? '✓' : count > 2 ? '超額' : '待補' }}</span></li></ul></div>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.nori { --accent: #edb678; }
.district-desk { width: min(100%, 64rem); margin-inline: auto; padding: clamp(.7rem, 3vw, 2rem); display: grid; grid-template-columns: minmax(0, 1.6fr) minmax(17rem, 1fr); gap: clamp(1rem, 3vw, 2.1rem); align-items: start; }
.drawing { min-width: 0; }
.round-head, .meter, .tools, .edit-row, .sheet-title { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: .5rem; }
.eyebrow { color: var(--accent); font-size: .8rem; } .eyebrow span, .sheet-title span:last-child { font: .74rem/1.3 ui-monospace, monospace; letter-spacing: .06em; }
.round-head h2, .field-notes h3 { font-family: var(--font-display); font-weight: 400; } .round-head h2 { font-size: clamp(1.4rem, 3vw, 2rem); }
.meter, .edit-row { font-size: .92rem; color: var(--text-dim); } .meter { margin: .65rem 0; border-top: 1px solid var(--line-strong); padding-top: .6rem; } .meter b, .edit-row b { color: var(--accent); }
.tools { justify-content: start; gap: .35rem; } .nori .btn { min-height: 44px; } .tools .btn { padding-inline: .65rem; } .tools i { font-style: normal; }
.tools [aria-pressed='true'] { border-color: var(--accent); box-shadow: inset 0 -3px var(--accent); }
.hint-line, .keys, .loading { color: var(--text-dim); font-size: .88rem; } .hint-line { margin: .35rem 0 .7rem; }
.sheet { padding: .6rem clamp(.5rem, 2vw, 1.1rem) 1rem; border-radius: 5px; background: #ded1b8; color: #2a3531; box-shadow: var(--shadow-2); }
.sheet-title { margin-bottom: .5rem; font-size: .82rem; }
.nori-board { margin-inline: auto; width: min(100%, 27rem); aspect-ratio: 1; display: grid; grid-template: repeat(var(--side), minmax(0, 1fr)) / repeat(var(--side), minmax(0, 1fr)); border: 3px solid #29332e; }
.nori-cell { position: relative; display: grid; place-items: center; padding: 0; min-width: 0; min-height: 0; touch-action: manipulation; background: var(--district); border-right: 1px solid #898e81; border-bottom: 1px solid #898e81; color: #26332d; user-select: none; }
.nori-cell.wall-e { border-right: 3px solid #29332e; } .nori-cell.wall-s { border-bottom: 3px solid #29332e; }
.nori-cell:focus-visible { outline: 3px solid #7f358b; outline-offset: -4px; z-index: 1; border-radius: 0; }
.district-letter { position: absolute; top: 4%; left: 8%; font: 650 clamp(.65rem, 1.5vw, .82rem)/1.15 ui-monospace, monospace; }
.ink-piece { display: grid; place-items: center; width: 52%; aspect-ratio: 1; margin-top: 9%; border-radius: 20%; background: #26332d; box-shadow: 0 2px 0 #171e19; }
.ink-piece i { width: 23%; aspect-ratio: 1; border-radius: 50%; background: #fff3dc; }
.crowded .ink-piece { border: 2px dashed #ffb19d; } .note-mark { color: #415d63; font-size: clamp(1.1rem, 4vw, 1.65rem); line-height: 1; }
.edit-row { margin-top: .8rem; } .report { margin-top: .65rem; background: var(--ink-800); border-left: 3px solid var(--accent); padding: .6rem .8rem; font-size: .95rem; }
.report.warning { border-color: #ff9b86; } .report.won { color: #a8ebc7; border-color: currentColor; } .continue { margin-top: .6rem; }
.field-notes { padding: 1rem; background: var(--ink-800); border: 1px solid var(--line-strong); border-radius: var(--r-lg); }
.field-notes h3 { font-size: 1.14rem; margin: .7rem 0 .25rem; } .field-notes p:not(.eyebrow) { margin: .35rem 0; color: var(--text-dim); font-size: .92rem; }
.keys, .counts { border-top: 1px solid var(--line-strong); padding-top: .55rem; }
.counts ul { display: grid; grid-template-columns: 1fr 1fr; gap: .35rem .5rem; list-style: none; } .counts li { display: flex; align-items: center; justify-content: space-between; gap: .3rem; padding: .2rem .4rem; background: var(--ink-700); border-radius: 4px; font-size: .84rem; }
.counts li span { color: var(--text-dim); font-size: .75rem; } .counts .done span { color: #a8ebc7; } .counts .excess span { color: #ffad98; }
@media (forced-colors: active) {
  .ink-piece { forced-color-adjust: none; background: ButtonText; box-shadow: none; }
  .ink-piece i { background: ButtonFace; }
  .crowded .ink-piece { border-color: ButtonFace; }
  .tools [aria-pressed='true'] { outline: 2px solid Highlight; outline-offset: -4px; }
}
@media (max-width: 720px) { .district-desk { grid-template-columns: minmax(0, 1fr); } }
</style>
