<script setup lang="ts">
import { conflicts, generatePuzzle, isSolved, type Puzzle, type Size } from '~/games/futoshiki';

const { ready, round, seed, next } = useEndlessRound();
const size = ref<Size>(4);
const sizes: Size[] = [4, 5];
const puzzle = shallowRef<Puzzle | null>(null);
const cells = ref<number[]>([]);
const selected = ref(0);
const checking = ref(false);
const notice = ref('');
const board = ref<HTMLElement | null>(null);
const remaining = computed(() => cells.value.filter(d => !d).length);
const won = computed(() => !!puzzle.value && isSolved(puzzle.value, cells.value));
const editable = computed(() => ready.value && puzzle.value && !won.value && !puzzle.value.givens[selected.value]);
const bad = computed(() => checking.value && puzzle.value ? conflicts(puzzle.value, cells.value) : new Set<number>());

function reset() {
  if (!ready.value || !puzzle.value) return;
  cells.value = puzzle.value.givens.slice();
  selected.value = cells.value.indexOf(0);
  checking.value = false;
  notice.value = '';
}
const saved = new Map<Size, { puzzle: Puzzle; cells: number[]; selected: number; checking: boolean; notice: string }>();
function deal() {
  if (!ready.value) return;
  puzzle.value = generatePuzzle(seed.value, size.value);
  reset();
}
watch([ready, seed], ([canPlay]) => {
  if (!canPlay) return;
  saved.clear();
  deal();
}, { immediate: true });
function switchSize(n: Size) {
  if (!ready.value || !puzzle.value || n === size.value) return;
  saved.set(size.value, { puzzle: puzzle.value, cells: cells.value.slice(), selected: selected.value, checking: checking.value, notice: notice.value });
  size.value = n;
  const previous = saved.get(n);
  if (!previous) { deal(); return; }
  puzzle.value = previous.puzzle;
  cells.value = previous.cells;
  selected.value = previous.selected;
  checking.value = previous.checking;
  notice.value = previous.notice;
}
async function nextPuzzle() {
  if (!ready.value) return;
  next();
  await nextTick();
  focusCell(selected.value);
}

function coord(i: number) { return `第 ${Math.floor(i / size.value) + 1} 行第 ${i % size.value + 1} 列`; }
const relations = computed(() => {
  const notes = cells.value.map(() => [] as string[]);
  for (const { smaller, larger } of puzzle.value?.edges ?? []) {
    for (const [a, b] of [[smaller, larger], [larger, smaller]]) {
      const side = b === a - 1 ? '左' : b === a + 1 ? '右' : b < a ? '上' : '下';
      notes[a].push(`${a === smaller ? '小於' : '大於'}${side}格`);
    }
  }
  return notes.map(n => n.join('、'));
});
const signs = computed(() => (puzzle.value?.edges ?? []).map(({ smaller, larger }) => {
  const first = Math.min(smaller, larger);
  const vertical = Math.abs(smaller - larger) === size.value;
  return {
    smaller, larger, first,
    // Base chevron points left. Rotate its tip toward the smaller cell.
    angle: (vertical ? 90 : 0) + (smaller === first ? 0 : 180),
    row: 2 * Math.floor(first / size.value) + (vertical ? 2 : 1),
    col: 2 * (first % size.value) + (vertical ? 1 : 2),
  };
}));
const tracks = computed(() => `repeat(${size.value - 1}, minmax(0, 1fr) clamp(16px, 4vw, 26px)) minmax(0, 1fr)`);
function label(i: number) {
  return [coord(i), cells.value[i] || '空格', puzzle.value?.givens[i] ? '題目數字' : '可填寫', relations.value[i], bad.value.has(i) ? '有衝突' : ''].filter(Boolean).join('，');
}
function focusCell(i: number) {
  board.value?.querySelector<HTMLButtonElement>(`[data-cell="${i}"]`)?.focus({ preventScroll: true });
}
function enter(d: number) {
  if (!editable.value) return;
  cells.value[selected.value] = d;
  notice.value = '';
  focusCell(selected.value);
}
function hint() {
  if (!editable.value || !puzzle.value) return;
  enter(puzzle.value.solution[selected.value]);
  notice.value = `${coord(selected.value)}的答案是 ${cells.value[selected.value]}。`;
}
function keydown(e: KeyboardEvent) {
  if (!ready.value || e.ctrlKey || e.metaKey || e.altKey || e.isComposing) return;
  const n = size.value, i = selected.value, r = Math.floor(i / n), c = i % n;
  switch (e.key) {
    case 'ArrowUp': focusCell(Math.max(0, r - 1) * n + c); break;
    case 'ArrowDown': focusCell(Math.min(n - 1, r + 1) * n + c); break;
    case 'ArrowLeft': focusCell(r * n + Math.max(0, c - 1)); break;
    case 'ArrowRight': focusCell(r * n + Math.min(n - 1, c + 1)); break;
    case 'Delete': case 'Backspace': case '0': enter(0); break;
    default: if (/^[1-5]$/.test(e.key) && Number(e.key) <= n) enter(Number(e.key)); else return;
  }
  e.preventDefault();
}
</script>

<template>
  <div class="game-page futo">
    <GameTopbar title="不等號方陣" title-en="Futoshiki">
      <template #actions>
        <button class="btn" :disabled="!ready || !puzzle" @click="reset">本題重來</button>
        <button class="btn btn--accent" :disabled="!ready" @click="nextPuzzle">下一題</button>
      </template>
    </GameTopbar>
    <main v-if="ready && puzzle" class="stage">
      <section class="sheet" aria-label="解題區">
        <header class="sheet-head">
          <div><span class="folio">FUTOSHIKI / {{ String(round).padStart(3, '0') }}</span><h2>第 {{ round }} 題</h2></div>
          <div class="seg" role="group" aria-label="方陣尺寸">
            <button v-for="n in sizes" :key="n" :aria-pressed="size === n" @click="switchSize(n)">{{ n }}×{{ n }}</button>
          </div>
        </header>
        <div class="board-frame">
          <p class="legend"><span>1 &lt; 2</span>尖端指向較小數，開口朝向較大數</p>
          <div ref="board" class="lattice" role="group" :aria-label="`${size} 乘 ${size} 方陣，方向鍵移動`"
            :style="{ gridTemplateColumns: tracks, gridTemplateRows: tracks }" @keydown="keydown">
            <button v-for="(d, i) in cells" :key="i" class="futo-cell" :data-cell="i"
              :style="{ gridRow: 2 * Math.floor(i / size) + 1, gridColumn: 2 * (i % size) + 1 }"
              :class="{ fixed: puzzle.givens[i], active: selected === i, error: bad.has(i) }"
              :aria-label="label(i)" :aria-pressed="selected === i" :tabindex="selected === i ? 0 : -1"
              @click="selected = i" @focus="selected = i">{{ d || '' }}</button>
            <span v-for="s in signs" :key="`${s.smaller}:${s.larger}`" class="sign" aria-hidden="true"
              :style="{ gridRow: s.row, gridColumn: s.col }">
              <svg viewBox="0 0 20 20" :style="{ transform: `rotate(${s.angle}deg)` }"><path d="M14 3 L5 10 L14 17" /></svg>
            </span>
          </div>
          <div class="caption"><strong>{{ coord(selected) }}</strong><span>{{ relations[selected] || '沒有相鄰大小限制' }}</span></div>
        </div>
        <div v-if="!won" class="pad" :style="{ gridTemplateColumns: `repeat(${size + 1}, 1fr)` }" role="group" aria-label="填寫數字">
          <button v-for="n in size" :key="n" :disabled="!editable" :aria-label="`填入 ${n}`" @click="enter(n)">{{ n }}</button>
          <button class="erase" :disabled="!editable" @click="enter(0)">擦除</button>
        </div>
        <div v-if="won" class="finish" role="status"><div><strong>方陣完成！</strong><p>每個不等號都成立。</p></div><button class="btn btn--accent" @click="nextPuzzle">挑戰下一題</button></div>
        <div v-else class="tools">
          <span>剩 <b>{{ remaining }}</b> 格</span>
          <button class="btn" @click="checking = true; notice = ''">檢查衝突</button>
          <button class="btn" :disabled="!editable" @click="hint">揭示此格</button>
        </div>
        <p class="feedback" role="status">{{ !won && [notice, checking ? (bad.size ? `有 ${bad.size} 格衝突，請檢查驚嘆號。` : '目前沒有直接衝突。') : ''].filter(Boolean).join(' ') || '' }}</p>
      </section>
      <aside class="panel">
        <div class="panel__group"><span class="folio">01 / RULES</span><h2 class="panel__legend">每個數字，只用一次</h2>
          <p class="hint">每行、每列都要填入 1 到 {{ size }}，不能重複。角落帶點的數字是題目給的，不能修改。</p></div>
        <div class="panel__group"><span class="folio">02 / SIGNS</span><h2 class="panel__legend">直向也看尖端</h2>
          <div class="samples"><span><b>∧</b>上小下大</span><span><b>∨</b>上大下小</span></div>
          <p class="hint">點選任一格，棋盤下方會列出它和鄰格的大小關係。</p></div>
        <div class="panel__group"><span class="folio">03 / INPUT</span><h2 class="panel__legend">點選，再填數字</h2>
          <p class="hint">使用數字盤，或在格上按 <kbd>1–{{ size }}</kbd> 填寫、方向鍵移動、<kbd>Backspace</kbd> 擦除。「揭示此格」會直接填入答案。</p></div>
      </aside>
    </main>
    <p v-else role="status" class="loading">正在準備方陣…</p>
  </div>
</template>

<style scoped>
.futo { --accent: #93c9ee; }
.sheet { width: min(100%, 460px); min-width: 0; }
.sheet-head, .tools, .caption, .finish { display: flex; align-items: center; gap: .6rem; }
.sheet-head, .finish { justify-content: space-between; }
.sheet-head { margin-bottom: .8rem; }
.folio { color: var(--accent); font: 700 .7rem/1.5 ui-monospace, monospace; letter-spacing: .14em; }
h2, p { margin: 0; }
.sheet-head h2 { font: 500 1.4rem/1.5 var(--font-display); }
.seg button { min-width: 3.2rem; }
.board-frame { border: 1px solid var(--line-strong); border-radius: var(--r-lg); background: var(--ink-900); overflow: hidden; box-shadow: var(--shadow-2); }
.legend, .caption { font-size: .83rem; color: var(--text-dim); }
.legend { display: flex; gap: .65rem; align-items: center; padding: .7rem .9rem; border-bottom: 1px solid var(--line); }
.legend span { color: var(--accent); font: bold .95rem ui-monospace, monospace; white-space: nowrap; }
.lattice { display: grid; margin: clamp(9px, 2vw, 18px); aspect-ratio: 1; user-select: none; }
.futo-cell { position: relative; min-width: 0; min-height: 0; padding: 0; border-radius: 16%; border: 1px solid var(--line-strong); background: var(--ink-800); color: var(--accent); font: 600 clamp(1.15rem, 5vw, 2rem)/1 var(--font-display); }
.futo-cell.fixed { background: var(--ink-700); color: var(--text); }
.futo-cell.fixed::before { content: ''; position: absolute; top: 11%; right: 11%; width: 4px; height: 4px; background: currentColor; border-radius: 50%; }
.futo-cell.active { background: color-mix(in srgb, var(--accent) 17%, var(--ink-800)); outline: 2px solid var(--accent); outline-offset: 1px; }
.futo-cell.error { border-color: #ff9f96; }
.futo-cell.error::after { content: '!'; position: absolute; bottom: 4%; right: 8%; color: #ff9f96; font: bold .72rem sans-serif; }
.sign { display: grid; place-items: center; color: var(--accent); }
.sign svg { display: block; width: clamp(14px, 3.8vw, 20px); height: auto; fill: none; stroke: currentColor; stroke-width: 2.6; stroke-linecap: round; stroke-linejoin: round; }
.caption { padding: .65rem .9rem; border-top: 1px solid var(--line); flex-wrap: wrap; gap: .15rem .7rem; }
.caption strong { color: var(--accent); white-space: nowrap; }
.pad { display: grid; gap: clamp(3px, 1.3vw, 8px); margin: .8rem 0; }
.pad button { min-height: 44px; padding: 0; color: var(--text); background: var(--ink-800); border: 1px solid var(--line-strong); border-radius: var(--r-sm); font-size: 1.2rem; }
.pad .erase { color: var(--text-dim); font-size: .85rem; }
button:disabled { opacity: .45; cursor: default; }
.pad button:hover:enabled, .futo-cell:hover { border-color: var(--accent); }
.tools { flex-wrap: wrap; }
.tools span { flex: 1; font-size: .88rem; color: var(--text-dim); }
.tools b { color: var(--accent); }
.feedback { margin-top: .5rem; color: var(--text-dim); font-size: .85rem; }
.finish { margin-top: .8rem; padding: 1rem; border: 1px solid var(--accent); border-radius: var(--r-md); }
.finish strong { color: var(--accent); }
.finish p { font-size: .85rem; }
.samples { display: flex; gap: .9rem; color: var(--text-dim); font-size: .85rem; }
.samples b { color: var(--accent); margin-right: .3rem; }
.loading { padding: 2rem; text-align: center; }
@media (max-width: 840px) { .futo .panel { width: min(100%, 460px); } }
</style>
