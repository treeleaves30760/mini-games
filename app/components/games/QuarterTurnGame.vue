<script setup lang="ts">
import { GOAL, RINGS, quarterHint, quarterPuzzle, rotate, type Direction, type Turn } from '~/games/quarter-turn'

defineProps<{ seed?: string | number }>()
const hubs = ['左上', '右上', '左下', '右下']
const initial = ref('')
const board = ref('')
const moves = ref(0)
const direction = ref<Direction>(1)
const hint = ref<Turn | null>(null)
const hover = ref<number | null>(null)
const focus = ref<number | null>(null)
const active = computed(() => hint.value?.hub ?? hover.value ?? focus.value)
const won = computed(() => board.value === GOAL)
const correct = computed(() => [...board.value].filter((tile, i) => tile === GOAL[i]).length)
const directionName = computed(() => direction.value === 1 ? '順時針' : '逆時針')
function reset() {
  board.value = initial.value
  moves.value = 0
  direction.value = 1
  hint.value = hover.value = focus.value = null
}
function load(seed: string) {
  initial.value = quarterPuzzle(seed).board
  reset()
}
function choose(d: Direction) {
  direction.value = d
  hint.value = null
}
function suggest() {
  hint.value = quarterHint(board.value)
  if (hint.value) direction.value = hint.value.direction
}
function play(hub: number) {
  if (won.value) return
  board.value = rotate(board.value, { hub, direction: direction.value })
  moves.value++
  hint.value = null
}
</script>

<template>
  <ReversiblePuzzleStage title="四格旋盤" title-en="Quarter Turn" accent="#c6a4ff" :seed="seed"
    :ready="!!board" :moves="moves" :count="correct" count-label="已歸位" :won="won" win-text="九格歸位"
    objective="目標：1 → 9" :message="hint ? `下一步：點${hubs[hint.hub]}轉軸，${directionName}轉一次。` : '點四格之間的轉軸，一次轉動 90°。'"
    @puzzle="load" @reset="reset" @hint="suggest">
    <template #board>
      <div class="turntable" role="group" aria-label="九格數字盤，由左至右、由上至下排列" @pointerleave="hover = null">
        <div v-for="(tile, i) in board.split('')" :key="tile" class="carriage"
          :style="{ transform: `translate(${(i % 3) * 100}%, ${Math.floor(i / 3) * 100}%)` }">
          <span class="tile" :class="{ correct: tile === GOAL[i], active: !won && active !== null && RINGS[active]?.some(k => k === i) }">
            {{ tile }}<small v-if="tile === GOAL[i]" aria-label="已歸位">✓</small>
          </span>
        </div>
        <button v-for="(name, hub) in hubs" :key="name" class="hub" :class="{ target: hint?.hub === hub }"
          :style="{ left: `${(hub % 2 + 1) * 100 / 3}%`, top: `${(Math.floor(hub / 2) + 1) * 100 / 3}%` }"
          :aria-label="`${name}轉軸，${directionName}`" :disabled="won" @focus="focus = hub" @blur="focus = null"
          @pointerenter="hover = hub" @pointerleave="hover = null" @click="play(hub)">{{ direction === 1 ? '↻' : '↺' }}</button>
      </div>
    </template>
    <template #controls><div class="seg" role="group" aria-label="旋轉方向">
      <button :aria-pressed="direction === 1" :disabled="won" @click="choose(1)">↻ 順時針</button>
      <button :aria-pressed="direction === -1" :disabled="won" @click="choose(-1)">↺ 逆時針</button>
    </div></template>
    <template #rules><p class="hint">選擇方向，再點四格中間的圓形轉軸。將 1 到 9 由左到右、由上到下排好；打勾的數字已在正確位置。</p><p class="hint">想還原剛剛的一轉？切換方向後，再點一次同一個轉軸。</p></template>
  </ReversiblePuzzleStage>
</template>

<style scoped>
.turntable { position: relative; aspect-ratio: 1; }
.carriage { position: absolute; inset: 0 auto auto 0; width: calc(100% / 3); height: calc(100% / 3); padding: 3px; transition: transform 170ms ease-out; }
.tile { position: relative; display: grid; place-items: center; width: 100%; height: 100%; border: 1px solid var(--line); border-radius: var(--r-md); background: var(--ink-800); color: var(--text); font: 600 clamp(1.6rem, 7vw, 3rem) var(--font-display); }
.tile.active { border-color: var(--accent); }
.tile.correct { color: var(--accent); background: color-mix(in srgb, var(--accent) 12%, var(--ink-800)); }
.tile small { position: absolute; right: 16%; bottom: 7%; font-size: .8rem; }
.hub { position: absolute; transform: translate(-50%, -50%); width: 44px; height: 44px; padding: 0; border-radius: 50%; border: 2px solid var(--ink-900); background: var(--accent); color: var(--accent-ink); font: bold 1.6rem/1 system-ui; box-shadow: 0 2px 6px #0006; touch-action: manipulation; }
.hub.target { outline: 3px dashed var(--accent); outline-offset: 3px; }
.hub:focus-visible { outline: 3px solid white; outline-offset: 2px; }
.seg { width: min(86vw, 300px); }
.seg button { min-height: 44px; }
@media (prefers-reduced-motion: reduce) { .carriage { transition: none; } }
</style>
