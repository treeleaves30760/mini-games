<script setup lang="ts">
const props = defineProps<{
  title: string; titleEn: string; accent: string; seed?: string | number
  ready: boolean; moves: number; count: number; countLabel: string
  won: boolean; winText: string; message: string; objective: string
}>()
const emit = defineEmits<{
  puzzle: [seed: string]; reset: []; hint: []
}>()
const round = ref(1)
let base: string | number
function load() {
  emit('puzzle', `${base}:${round.value}`)
}
function start() {
  base = props.seed ?? Math.floor(Math.random() * 0x100000000)
  round.value = 1
  load()
}
function next() {
  round.value++
  load()
}
// On Pages, Nuxt first hydrates the prerendered route without its query,
// then restores the visitor's URL. Don't show a provisional random board.
const routeReady = ref(false)
onNuxtReady(() => { routeReady.value = true })
watch([routeReady, () => props.seed], ([ready]) => { if (ready) start() })
</script>

<template>
  <div class="game-page" :style="{ '--accent': accent }">
    <GameTopbar :title="title" :title-en="titleEn">
      <template #actions><button class="btn" :disabled="!ready" @click="next">新題</button></template>
    </GameTopbar>
    <main class="stage">
      <div class="stage__main">
        <div class="hud">
          <div class="chip"><span class="chip__label">題號</span><span class="chip__value">{{ String(round).padStart(2, '0') }}</span></div>
          <div class="chip"><span class="chip__label">步數</span><span class="chip__value is-accent">{{ moves }}</span></div>
          <div class="chip"><span class="chip__label">{{ countLabel }}</span><span class="chip__value">{{ ready ? count : '—' }}</span></div>
        </div>
        <section class="instrument" :aria-label="title">
          <div class="engraving"><span>{{ titleEn.toUpperCase() }}</span><span>{{ objective }}</span></div>
          <slot v-if="ready" name="board" /><div v-else class="blank" aria-label="載入題目" />
        </section>
        <slot v-if="ready" name="controls" />
        <div class="tools">
          <button class="btn btn--accent" :disabled="!ready || won" @click="emit('hint')">提示一步</button>
          <button class="btn" :disabled="!ready" @click="emit('reset')">重玩本題</button>
        </div>
        <p class="status" role="status">{{ won ? `${winText} · 共 ${moves} 步` : message }}</p>
      </div>
      <aside class="panel"><div class="panel__group"><span class="panel__legend">玩法</span><slot name="rules" /></div></aside>
    </main>
  </div>
</template>

<style scoped>
.instrument { width: min(86vw, 440px); padding: clamp(10px, 2vw, 18px); border-radius: var(--r-lg); border: 1px solid var(--line-strong); background: linear-gradient(155deg, var(--ink-700), var(--ink-900) 75%); box-shadow: var(--shadow-2); }
.engraving { display: flex; justify-content: space-between; align-items: center; gap: .6rem; margin-bottom: .7rem; color: var(--text-dim); font: 600 .75rem var(--font-body); }
.engraving span:first-child { letter-spacing: .15em; color: var(--accent); }
.blank { aspect-ratio: 1; }
.tools { display: flex; justify-content: center; flex-wrap: wrap; gap: .6rem; }
.tools .btn { min-height: 44px; }
.status { min-height: 1.5em; max-width: min(86vw, 440px); margin: 0; color: var(--accent); text-align: center; }
</style>
