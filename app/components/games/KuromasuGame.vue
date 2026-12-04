<script setup lang="ts">
import { blankBoard, checkSight, generateSight, sightHint, visible, type Ink, type Size, type SightMove } from '~/games/kuromasu'

const { seed, round, ready, next } = useEndlessRound()
const size = ref<Size>(5)
const sheet = computed(() => ready.value ? generateSight(seed.value, size.value) : null)
const marks = shallowRef<Ink[]>([])
const history = shallowRef<Ink[][]>([])
const brush = ref<Ink>('black'), observer = ref<number | null>(null), hint = ref<SightMove | null>(null)
const cursor = ref(0), grid = ref<HTMLElement>()
const status = computed(() => sheet.value && checkSight(sheet.value.puzzle, marks.value))
const sight = computed(() => new Set(observer.value === null ? [] : visible(size.value,marks.value,observer.value)))
const tools = [{ id: 'black', text: '■ 黑格' }, { id: 'white', text: '○ 留白' }, { id: 'unknown', text: '橡皮擦' }] as const
const labels = { black: '黑格', white: '留白筆記', unknown: '未標記' }
const pos = (i: number) => `第 ${Math.floor(i / size.value) + 1} 排第 ${i % size.value + 1} 格`
let before: Ink[] | null = null
let dragInk: Ink = 'black'
const stroke = useGridStroke({
  onTap: edit,
  onBegin(i) {
    if (status.value?.won || !sheet.value) return
    before = marks.value
    dragInk = !sheet.value.puzzle.clues[i] && marks.value[i] === brush.value ? 'unknown' : brush.value
  },
  onCell(i) { if (before && !status.value?.won && !sheet.value?.puzzle.clues[i]) write(i, dragInk) },
  onEnd() { before = null },
})
function reset() {
  stroke.cancel()
  marks.value = sheet.value ? blankBoard(sheet.value.puzzle) : []
  history.value = []; hint.value = null; observer.value = null; brush.value = 'black'; cursor.value = 0
}
// Keep only the two sizes of this round. Looking at the other board should
// not erase a player's deductions; advancing to a new round discards both.
const drafts = new Map<Size, { marks: Ink[]; history: Ink[][] }>()
watch([seed, ready], () => { drafts.clear(); reset() }, { immediate: true })
function resize(n: Size) {
  if (!ready.value || n === size.value) return
  drafts.set(size.value, { marks: marks.value, history: history.value })
  size.value = n
  reset()
  const draft = drafts.get(n)
  if (draft) { marks.value = draft.marks; history.value = draft.history }
}
function edit(i: number) {
  if (!sheet.value) return
  if (sheet.value.puzzle.clues[i]) { observer.value = observer.value === i ? null : i; return }
  if (status.value?.won) return
  write(i, marks.value[i] === brush.value ? 'unknown' : brush.value)
}
function write(i: number, value: Ink) {
  if (marks.value[i] === value) return
  if (!before || before === marks.value) history.value = [...history.value.slice(-99), marks.value]
  const copy = marks.value.slice(); copy[i] = value; marks.value = copy; hint.value = null
}
function undo() {
  stroke.cancel()
  if (!history.value.length) return
  marks.value = history.value.at(-1)!; history.value = history.value.slice(0,-1); hint.value = null
}
function requestHint() {
  if (!sheet.value) return
  hint.value = sightHint(sheet.value.puzzle, sheet.value.answer, marks.value)
  if (hint.value) brush.value = hint.value.ink
}
function moveFocus(e: KeyboardEvent, i: number) {
  if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
  const n = size.value, col = i % n
  const target: Record<string, number> = { ArrowLeft: i - Number(col > 0), ArrowRight: i + Number(col < n - 1), ArrowUp: i >= n ? i-n : i, ArrowDown: i+n < n*n ? i+n : i }
  if (target[e.key] !== undefined) { e.preventDefault(); grid.value?.querySelectorAll('button')[target[e.key]!]?.focus() }
}
</script>

<template>
  <div class="game-page kuromasu">
    <GameTopbar title="黑白視界" title-en="Kuromasu">
      <template #actions><button class="btn btn--accent" :disabled="!sheet" @click="next">下一題</button></template>
      <template #guide><p class="hint">選工具後點按或滑動連畫。從相同的記號開始滑可連續擦除；數字格不會被塗改。一次滑動可整筆復原。方向鍵移格，Enter 或空白鍵落筆。</p></template>
    </GameTopbar>
    <main class="stage">
      <section class="stage__main scene" aria-label="視線盤面">
        <header class="folio"><h2>第 {{ round }} 題</h2><div class="seg" role="group" aria-label="盤面大小"><button v-for="n in ([5,6] as const)" :key="n" :disabled="!sheet" :aria-pressed="size === n" @click="resize(n)">{{ n }}×{{ n }}</button></div></header>
        <div v-if="!sheet" class="placeholder" role="status">正在出題…</div>
        <div v-else ref="grid" v-on="stroke.events" class="view-grid" role="group" aria-label="點數字查看視線，點空格做記號" :style="{ '--n': size }">
          <button v-for="(mark,i) in marks" :key="i" type="button" class="view-cell" :data-cell="i"
            :class="{ wall: mark === 'black', clue: sheet.puzzle.clues[i], ray: sight.has(i), lens: observer === i, error: status?.touching.has(i), suggested: hint?.cell === i }"
            :tabindex="cursor === i ? 0 : -1" @focus="cursor = i" @keydown="moveFocus($event,i)"
            :aria-label="`${pos(i)}，${sheet.puzzle.clues[i] ? `線索 ${sheet.puzzle.clues[i]}，目前看見 ${status?.counts[i]} 格` : labels[mark]}${hint?.cell === i ? '，建議位置' : ''}`">
            <span v-if="sheet.puzzle.clues[i]" class="clue-number">{{ sheet.puzzle.clues[i] }}</span>
            <span v-else aria-hidden="true">{{ mark === 'black' ? '▧' : mark === 'white' ? '○' : '' }}</span>
          </button>
        </div>
        <p class="caption" aria-live="polite"><template v-if="observer !== null && sheet">{{ pos(observer) }} · 視線 {{ status?.counts[observer] }} / {{ sheet.puzzle.clues[observer] }} 格</template><template v-else>點數字看視線 · 滑動連畫</template></p>
        <div class="seg ink-tools" role="group" aria-label="標記工具"><button v-for="t in tools" :key="t.id" :disabled="!sheet" :aria-pressed="brush === t.id" @click="brush = t.id; hint = null">{{ t.text }}</button></div>
        <div class="actions"><button class="btn" :disabled="!history.length" @click="undo">復原一步</button><button class="btn" :disabled="!sheet || status?.won" @click="requestHint">提示一步</button><button class="btn" :disabled="!sheet" @click="reset">重玩本題</button></div>
        <div v-if="status" class="report" role="status">
          <strong v-if="status.won">視線全數吻合！</strong><span v-else>符合線索 {{ status.matched }} / {{ status.total }}</span>
          <span v-if="status.touching.size">黑格不可共邊。</span><span v-if="!status.joined">黑格切斷了白格之間的通路。</span>
          <span v-if="hint">{{ hint.reason }}<br>{{ pos(hint.cell) }}：{{ hint.ink === 'unknown' ? '擦除標記' : labels[hint.ink] }}。已選好工具，點虛線格即可。</span>
          <button v-if="status.won" class="btn btn--accent" @click="next">繼續挑戰 →</button>
        </div>
      </section>
    </main>
  </div>
</template>

<style scoped>
.kuromasu { --accent: #87d8bd; }
.scene { width: min(100%, 470px); gap: .7rem; }
.folio { width: 100%; display: flex; justify-content: space-between; color: var(--text-dim); font: 500 .82rem var(--font-mono); }
.folio h2 { font: 500 1.1rem var(--font-display); color:var(--text); }
.folio button { min-width:48px; }
.view-grid, .placeholder { width: 100%; aspect-ratio: 1; border: 3px solid #57756c; border-radius: var(--r-sm); overflow:hidden; }
.view-grid { display:grid; grid-template: repeat(var(--n),minmax(0,1fr)) / repeat(var(--n),minmax(0,1fr)); touch-action:none; user-select:none; gap:1px; background:#93a49b; }
.placeholder { display:grid; place-items:center; }
.view-cell { position:relative; background:#eceee3; color:#253c32; min-height:0; min-width:0; padding:0; display:grid; place-items:center; border:0; border-radius:0; font:500 clamp(1.15rem,4.8vw,2rem)/1 var(--font-mono); touch-action:manipulation; }
.view-cell.ray { background:#b9e2cf; }
.clue-number { display:grid; place-items:center; min-width:1.5em; height:1.5em; border:1px solid #8b9e89; border-radius:50%; }
.lens .clue-number { outline:2px solid #426950; }
.view-cell.wall { background:#283d38; color:#a1b8ae; }
.view-cell.error { box-shadow:inset 0 0 0 3px #ea8564; }
.view-cell.suggested::after { content:''; position:absolute; inset:3px; border:3px dashed #bd592c; }
.view-cell:focus-visible { outline:3px solid #9770cb; outline-offset:-4px; z-index:1; }
.caption { font-size:.88rem; color:var(--text-dim); }
.ink-tools { width:min(100%,340px); }
.ink-tools button, .actions button { min-height:44px; }
.actions { display:flex; flex-wrap:wrap; justify-content:center; gap:.4rem; }
.report { text-align:center; display:grid; gap:.4rem; justify-items:center; color:var(--accent); }
</style>
