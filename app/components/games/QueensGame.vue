<script setup lang="ts">
import { SIZES, blank, inspect, nextHint, place, puzzle, solutions, type Conflict, type Mark, type Size, type Tool } from '~/games/queens'

const props = withDefaults(defineProps<{ seed?: string | number; initialSize?: Size; initialRound?: number }>(), { initialSize: 5, initialRound: 0 })
const size = ref<Size>(5), round = ref(0), base = ref<string | number>(0)
const board = computed(() => puzzle(size.value, base.value, round.value))
const answer = computed(() => solutions(board.value)[0]!)
const marks = shallowRef<Mark[]>([])
const ready = computed(() => marks.value.length > 0)
const past = shallowRef<Mark[][]>([])
const tool = ref<Tool>('queen'), cursor = ref(0)
const hint = ref<ReturnType<typeof nextHint>>(null)
const state = computed(() => inspect(board.value, marks.value))
const reasons: Record<Conflict, string> = { row: '同一橫排', column: '同一直行', region: '同一區', touch: '皇后相鄰' }
const summary = computed(() => [...new Set([...state.value.conflicts.values()].flatMap(s => [...s].map(k => reasons[k])))].join('、'))
const labels = { queen: '皇后', x: '排除記號', empty: '空格' }
const actions = { clearQueen: '這裡的皇后無法完成全盤，請移除。', clearX: '這格需要皇后，先取消排除記號。', queen: '試著在這裡放一枚皇后。' }
const colors = ['#e8ad85', '#9dbbfc', '#9fd79c', '#d5a9f1', '#f0d281', '#75d8da', '#ef9cba', '#bdb9b1']
const grid = ref<HTMLDivElement>()
function region(i: number) { return String.fromCharCode(65 + board.value.regions[i]!) }
function coord(i: number) { return `第 ${Math.floor(i / size.value) + 1} 排第 ${i % size.value + 1} 格` }
function reset() {
  past.value = []; marks.value = blank(board.value); hint.value = null; cursor.value = 0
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
function play(i: number) {
  if (state.value.won) return
  past.value = [...past.value, marks.value]; marks.value = place(marks.value, i, tool.value)
  cursor.value = i; hint.value = null
}
function undo() {
  const previous = past.value.at(-1)
  if (!previous) return
  const changed = marks.value.findIndex((m, i) => m !== previous[i])
  marks.value = previous; past.value = past.value.slice(0, -1); hint.value = null
  if (!past.value.length) nextTick(() => grid.value?.querySelectorAll('button')[changed]?.focus())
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
    </template></GameTopbar>
    <main class="stage">
      <div class="stage__main queens-main">
        <div class="folio"><span>REGION QUEENS</span><span>{{ size }} × {{ size }} ／ 第 {{ round + 1 }} 題</span></div>
        <div v-if="!ready" class="board-placeholder" role="status">載入棋盤中…</div>
        <div v-else ref="grid" class="atlas" role="group" aria-label="皇后棋盤，方向鍵移動，空白鍵或 Enter 放置" :style="{ '--n': size }">
          <button v-for="(m, i) in marks" :key="i" type="button" class="square"
            :style="{ '--zone': colors[board.regions[i]!] }"
            :class="{ east: i % size !== size - 1 && board.regions[i] !== board.regions[i+1], south: i + size < marks.length && board.regions[i] !== board.regions[i+size], clash: state.conflicts.has(i), suggested: hint?.cell === i }"
            :aria-label="`${coord(i)}，${region(i)} 區，${labels[m]}${state.conflicts.has(i) ? '，衝突：' + [...state.conflicts.get(i)!].map(k => reasons[k]).join('、') : ''}`"
            :aria-disabled="state.won" :tabindex="cursor === i ? 0 : -1" @keydown="moveFocus($event, i)" @focus="cursor = i" @click="play(i)">
            <small>{{ region(i) }}</small><span v-if="m !== 'empty'" class="piece" aria-hidden="true">{{ m === 'queen' ? '♛' : '×' }}</span>
            <b v-if="state.conflicts.has(i)" class="flag" aria-hidden="true">!</b>
          </button>
        </div>
        <div class="seg tools" role="group" aria-label="放置工具">
          <button :disabled="!ready" :aria-pressed="tool === 'queen'" @click="tool = 'queen'">♛ 皇后</button>
          <button :disabled="!ready" :aria-pressed="tool === 'x'" @click="tool = 'x'">× 排除</button>
        </div>
        <div class="commands"><button class="btn" :disabled="!past.length" @click="undo">復原一步</button>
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
      <aside class="panel">
        <div class="panel__group"><span class="panel__legend">棋盤大小</span><div class="seg" role="group" aria-label="棋盤大小">
          <button v-for="n in SIZES" :key="n" :disabled="!ready" :aria-pressed="size === n" @click="chooseSize(n)">{{ n }}×{{ n }}</button>
        </div></div>
        <p class="hint">每題即時生成，只有一種皇后擺法。「下一題」換新分區；「重玩本題」保留分區，清空所有記號。</p>
        <div class="panel__group"><span class="panel__legend">放置規則</span><p class="hint">每個橫排、直行、字母區都要恰好一枚皇后。兩枚不能相鄰，斜角也算；隔開的斜線則沒有限制。</p></div>
        <div class="panel__group"><span class="panel__legend">做記號</span><p class="hint">先選皇后或排除，再點格子。同一工具再點一次可清除，換工具會取代原記號。排除是筆記，不是過關條件。</p></div>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.queens-main { width: min(100%, 490px); gap: .8rem; }
.folio { width: 100%; display: flex; justify-content: space-between; align-items: center; color: var(--text-dim); font: 600 .78rem var(--font-body); }
.folio span:first-child { letter-spacing: .14em; color: var(--accent); }
.board-placeholder { width: 100%; aspect-ratio: 1; display: grid; place-items: center; color: var(--text-dim); background: var(--ink-800); border-radius: var(--r-md); }
.atlas { width: 100%; display: grid; grid-template-columns: repeat(var(--n), minmax(0, 1fr)); overflow: hidden; border: 3px solid var(--ink-600); border-radius: var(--r-md); box-shadow: var(--shadow-2); }
.square { display: grid; place-items: center; position: relative; aspect-ratio: 1; padding: 0; border: 0; border-right: 1px solid #15131b40; border-bottom: 1px solid #15131b40; border-radius: 0; background: var(--zone); color: #211b29; touch-action: manipulation; }
.square.east { border-right: 3px solid #332f38; }
.square.south { border-bottom: 3px solid #332f38; }
.square small { position: absolute; left: 6%; top: 2%; font: bold clamp(.58rem, 2vw, .75rem)/1.1 system-ui; color: #352c3d; }
.piece { font: 600 clamp(1.3rem, calc(54vw / var(--n)), 2.4rem)/1 system-ui; }
.square.clash { box-shadow: inset 0 0 0 3px #9e1435; }
.flag { position: absolute; bottom: 0; right: 0; padding: 1px 4px; background: #921331; color: white; font: bold .75rem/1 system-ui; }
.square.suggested::after { content: ''; position: absolute; inset: 2px; border: 2px dashed #292234; border-radius: 3px; pointer-events: none; }
.square:focus-visible { z-index: 1; outline: 3px solid #201326; outline-offset: -4px; }
.tools { width: min(100%, 310px); }
.tools button, .commands .btn { min-height: 44px; }
.commands { display: flex; flex-wrap: wrap; justify-content: center; gap: .4rem; }
.readout { width: 100%; display: grid; gap: .2rem; text-align: center; color: var(--accent); }
.alert { color: #ffacbb; }
</style>
