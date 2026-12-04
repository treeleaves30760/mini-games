<script setup lang="ts">
import { SIZES, beginBrush, blank, brushCell, cycle, inspect, nextHint, puzzle, solutions, undoEdit, type Conflict, type Progress, type Size } from '~/games/queens'

const props = withDefaults(defineProps<{ seed?: string | number; initialSize?: Size; initialRound?: number }>(), { initialSize: 5, initialRound: 0 })
const size = ref<Size>(5), round = ref(0), base = ref<string | number>(0)
const board = computed(() => puzzle(size.value, base.value, round.value))
const answer = computed(() => solutions(board.value)[0]!)
const progress = shallowRef<Progress>({ marks: [], past: [] })
const marks = computed(() => progress.value.marks)
const ready = computed(() => marks.value.length > 0)
const cursor = ref(0)
const hint = ref<ReturnType<typeof nextHint>>(null)
const state = computed(() => inspect(board.value, marks.value))
const reasons: Record<Conflict, string> = { row: '同一橫排', column: '同一直行', region: '同一區', touch: '皇后相鄰' }
const summary = computed(() => [...new Set([...state.value.conflicts.values()].flatMap(s => [...s].map(k => reasons[k])))].join('、'))
const labels = { queen: '皇后', x: '排除記號', empty: '空格' }
const actions = { clearQueen: '點一下，移除這枚皇后。', promoteX: '點一下，把 × 換成皇后。', queen: '點兩下放皇后：第一下是 ×，第二下是皇后。' }
const colors = ['#e8ad85', '#9dbbfc', '#9fd79c', '#d5a9f1', '#f0d281', '#75d8da', '#ef9cba', '#bdb9b1']
const grid = ref<HTMLDivElement>()
function region(i: number) { return String.fromCharCode(65 + board.value.regions[i]!) }
function coord(i: number) { return `第 ${Math.floor(i / size.value) + 1} 排第 ${i % size.value + 1} 格` }
function reset() {
  cancelStroke(); progress.value = { marks: blank(board.value), past: [] }; hint.value = null; cursor.value = 0
}
function start() {
  base.value = props.seed ?? Math.floor(Math.random() * 0x100000000)
  size.value = props.initialSize; round.value = props.initialRound; reset()
}
// Pages restores the visitor's query after hydration. Keep the play surface
// unavailable until Nuxt has restored it, so the first move is never lost.
const routeReady = ref(false)
onNuxtReady(() => { routeReady.value = true })
watch([routeReady, () => props.seed, () => props.initialSize, () => props.initialRound], ([ok]) => { if (ok) start() })
function chooseSize(n: Size) { if (n !== size.value) { size.value = n; round.value = 0; reset() } }
function next() { round.value++; reset() }
let brush: ReturnType<typeof beginBrush> = null
const stroke = useGridStroke({
  onTap(i) {
    // A keyboard activation can arrive while a pointer is still down. Finish
    // that transaction before adding the tap's independent undo checkpoint.
    cancelStroke()
    if (!ready.value || state.value.won) return
    progress.value = cycle(progress.value, i); cursor.value = i; hint.value = null
  },
  onBegin(i) { brush = ready.value && !state.value.won ? beginBrush(progress.value, i) : null },
  onCell(i) {
    if (!brush) return
    const next = brushCell(progress.value, brush, i)
    if (next !== progress.value) { progress.value = next; hint.value = null }
  },
  onEnd() { brush = null },
})
function cancelStroke() { stroke.cancel(); brush = null }
function undo() {
  cancelStroke()
  const next = undoEdit(progress.value)
  if (next === progress.value) return
  const changed = marks.value.findIndex((m, i) => m !== next.marks[i])
  progress.value = next; hint.value = null
  if (!next.past.length) nextTick(() => grid.value?.querySelectorAll('button')[changed]?.focus())
}
function moveFocus(e: KeyboardEvent, i: number) {
  if (e.altKey || e.metaKey || e.ctrlKey || e.shiftKey) return
  const n = size.value, col = i % n
  const target: Record<string, number> = {
    ArrowLeft: i - Number(col > 0), ArrowRight: i + Number(col < n - 1),
    ArrowUp: i >= n ? i - n : i, ArrowDown: i + n < n * n ? i + n : i,
    Home: i - col, End: i - col + n - 1,
  }
  const j = target[e.key]
  if (j !== undefined) { e.preventDefault(); grid.value?.querySelectorAll('button')[j]?.focus() }
}
</script>

<template>
  <div class="game-page" style="--accent: #c5a3ef">
    <GameTopbar title="分區皇后" title-en="Region Queens"><template #actions>
      <button class="btn btn--accent" :disabled="!ready" @click="next">下一題</button>
    </template><template #guide>
      <section><h3>點選與拖曳</h3><p>點同一格依序切換空格、×、皇后，再回到空格。兩次點選不用趕時間。從空格拖曳可連畫 ×，從 × 拖曳則擦除；皇后不受拖曳影響。一次復原會撤回整筆拖曳。</p></section>
      <section><h3>鍵盤操作</h3><p>用方向鍵移動焦點，Enter 或空白鍵切換格子。× 是筆記，不必填滿；放好所有皇后就過關。</p></section>
    </template></GameTopbar>
    <main class="stage">
      <div class="stage__main queens-main">
        <div class="folio"><span>REGION QUEENS</span><span>{{ size }} × {{ size }} ／ 第 {{ round + 1 }} 題</span></div>
        <div class="seg sizes" role="group" aria-label="棋盤大小">
          <button v-for="n in SIZES" :key="n" :disabled="!ready" :aria-pressed="size === n" @click="chooseSize(n)">{{ n }}×{{ n }}</button>
        </div>
        <div v-if="!ready" class="board-placeholder" role="status">載入棋盤中…</div>
        <div v-else ref="grid" class="atlas" role="group" aria-label="皇后棋盤，方向鍵移動，空白鍵或 Enter 切換格子" aria-describedby="queens-gestures" :style="{ '--n': size }" v-on="stroke.events">
          <button v-for="(m, i) in marks" :key="i" type="button" class="square" :data-cell="i"
            :style="{ '--zone': colors[board.regions[i]!] }"
            :class="{ east: i % size !== size - 1 && board.regions[i] !== board.regions[i+1], south: i + size < marks.length && board.regions[i] !== board.regions[i+size], clash: state.conflicts.has(i), suggested: hint?.cell === i }"
            :aria-label="`${coord(i)}，${region(i)} 區，${labels[m]}${state.conflicts.has(i) ? '，衝突：' + [...state.conflicts.get(i)!].map(k => reasons[k]).join('、') : ''}`"
            :aria-disabled="state.won" :tabindex="cursor === i ? 0 : -1" @keydown="moveFocus($event, i)" @focus="cursor = i">
            <small>{{ region(i) }}</small><span v-if="m !== 'empty'" class="piece" aria-hidden="true">{{ m === 'queen' ? '♛' : '×' }}</span>
            <b v-if="state.conflicts.has(i)" class="flag" aria-hidden="true">!</b>
          </button>
        </div>
        <p id="queens-gestures" class="gestures">點選：空格 → × → 皇后 → 空格<br>拖曳：從空格畫 ×，從 × 擦除</p>
        <div class="commands"><button class="btn" :disabled="!progress.past.length" @click="undo">復原一步</button>
          <button class="btn" :disabled="!ready || state.won" @click="hint = nextHint(marks, answer)">提示一步</button>
          <button class="btn" :disabled="!ready" @click="reset">重玩本題</button></div>
        <div class="readout" role="status">
          <strong v-if="state.won">全盤就位！{{ size }} 枚皇后各守一區。</strong>
          <template v-else-if="ready"><span>已放 {{ state.queens }} / {{ size }} 枚</span>
            <span v-if="summary" class="alert">衝突：{{ summary }}</span>
            <span v-if="hint">提示：{{ coord(hint.cell) }}（{{ region(hint.cell) }} 區）。{{ actions[hint.action] }}</span>
          </template>
        </div>
      </div>
    </main>
  </div>
</template>

<style scoped>
.queens-main { width: min(100%, 490px); gap: .8rem; }
.folio { width: 100%; display: flex; justify-content: space-between; align-items: center; color: var(--text-dim); font: 600 .78rem var(--font-body); }
.folio span:first-child { letter-spacing: .14em; color: var(--accent); }
.board-placeholder { width: 100%; aspect-ratio: 1; display: grid; place-items: center; color: var(--text-dim); background: var(--ink-800); border-radius: var(--r-md); }
.atlas { width: 100%; aspect-ratio: 1; flex: none; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); grid-template-rows: repeat(var(--n), minmax(0, 1fr)); touch-action: none; user-select: none; overflow: hidden; border: 3px solid var(--ink-600); border-radius: var(--r-md); box-shadow: var(--shadow-2); }
.square { display: grid; place-items: center; position: relative; min-width: 0; min-height: 0; padding: 0; border: 0; border-right: 1px solid #15131b40; border-bottom: 1px solid #15131b40; border-radius: 0; background: var(--zone); color: #211b29; touch-action: none; }
.square.east { border-right: 3px solid #332f38; }
.square.south { border-bottom: 3px solid #332f38; }
.square small { position: absolute; left: 6%; top: 2%; font: bold clamp(.58rem, 2vw, .75rem)/1.1 system-ui; color: #352c3d; }
.piece { font: 600 clamp(1.3rem, calc(54vw / var(--n)), 2.4rem)/1 system-ui; }
.square.clash { box-shadow: inset 0 0 0 3px #9e1435; }
.flag { position: absolute; bottom: 0; right: 0; padding: 1px 4px; background: #921331; color: white; font: bold .75rem/1 system-ui; }
.square.suggested::after { content: ''; position: absolute; inset: 2px; border: 2px dashed #292234; border-radius: 3px; pointer-events: none; }
.square:focus-visible { z-index: 1; outline: 3px solid #201326; outline-offset: -4px; }
.sizes { width: 100%; }
.gestures { margin: 0; color: var(--text-dim); font-size: .85rem; line-height: 1.45; text-align: center; }
.sizes button, .commands .btn { min-height: 44px; }
.commands { display: flex; flex-wrap: wrap; justify-content: center; gap: .4rem; }
.readout { width: 100%; display: grid; gap: .2rem; text-align: center; color: var(--accent); }
.alert { color: #ffacbb; }
</style>
