<script setup lang="ts">
import { SIZE, crossHint, crossPuzzle, flip, onCross } from '~/games/cross-flip'

defineProps<{ seed?: string | number }>()
const initial = shallowRef<readonly boolean[]>([])
const board = shallowRef<readonly boolean[]>([])
const moves = ref(0)
const hint = ref<number | null>(null)
const preview = ref<number | null>(null)
const lit = computed(() => board.value.filter(Boolean).length)
const won = computed(() => !!board.value.length && lit.value === 0)
function location(i: number) { return `${'ABCD'[Math.floor(i / SIZE)]}${i % SIZE + 1}` }
function reset() {
  board.value = initial.value
  moves.value = 0
  hint.value = preview.value = null
}
function load(seed: string) {
  initial.value = crossPuzzle(seed).board
  reset()
}
function play(i: number) {
  if (won.value) return
  board.value = flip(board.value, i)
  moves.value++
  hint.value = null
}
</script>

<template>
  <ReversiblePuzzleStage title="交叉翻燈" title-en="Cross Flip" accent="#67d9ce" :seed="seed"
    :ready="!!board.length" :moves="moves" :count="lit" count-label="亮燈" :won="won" win-text="全盤熄燈"
    objective="目標：全暗" :message="hint !== null ? `下一步：按 ${location(hint)} 的燈。` : '選一盞燈，翻轉整個十字。'"
    @puzzle="load" @reset="reset" @hint="hint = crossHint(board)">
    <template #board>
      <div class="lamps" role="group" aria-label="4 乘 4 燈盤" @pointerleave="preview = null">
        <button v-for="(light, i) in board" :key="i" class="socket" :disabled="won" :aria-pressed="light"
          :aria-label="`${location(i)}，${light ? '亮' : '暗'}${hint === i ? '，下一步' : ''}`"
          :class="{ lit: light, target: hint === i, trace: !won && preview !== null && onCross(i, preview) }"
          @pointerenter="preview = i" @focus="preview = i" @blur="preview = null" @click="play(i)">
          <span class="bulb" aria-hidden="true" /><small>{{ location(i) }}</small>
        </button>
      </div>
    </template>
    <template #rules><p class="hint">點一盞燈，它所在的整個橫排與直行都會切換亮暗，交叉點只翻一次。暗燈也能按。</p><p class="hint">同一盞連按兩次會回到原狀。試著找出只需按一次的那幾盞。</p></template>
  </ReversiblePuzzleStage>
</template>

<style scoped>
.lamps { display: grid; grid-template-columns: repeat(4, 1fr); gap: clamp(4px, 1vw, 8px); }
.socket { position: relative; display: grid; place-items: center; aspect-ratio: 1; padding: 0; border: 1px solid var(--line); border-radius: var(--r-sm); background: var(--ink-900); color: var(--text-dim); touch-action: manipulation; }
.socket.trace { border-color: color-mix(in srgb, var(--accent) 55%, var(--ink-700)); }
.socket small { position: absolute; bottom: 4%; left: 8%; font: 500 clamp(.6rem, 2vw, .72rem) var(--font-body); }
.bulb { width: 38%; aspect-ratio: 1; border: 2px solid var(--text-faint); border-radius: 50%; }
.lit .bulb { background: radial-gradient(circle at 36% 30%, white, var(--accent) 60%); border-color: var(--accent); box-shadow: 0 0 16px color-mix(in srgb, var(--accent) 50%, transparent); }
.lit { background: color-mix(in srgb, var(--accent) 12%, var(--ink-900)); }
.socket.target { outline: 3px dashed var(--accent); outline-offset: -4px; }
.socket:focus-visible { outline: 3px solid white; outline-offset: -3px; }
</style>
