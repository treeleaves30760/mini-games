<script setup lang="ts">
import type { GameGuideText } from '~/utils/gameGuides';

defineProps<{ title: string; guide: GameGuideText; boardGame: boolean }>();
const dialog = ref<HTMLDialogElement>();
const trigger = ref<HTMLButtonElement>();
const heading = useId();
</script>

<template>
  <button ref="trigger" type="button" class="guide-trigger" aria-haspopup="dialog"
    :aria-label="`${title}：玩法與思路`" title="玩法與思路"
    @keydown.enter.stop @keydown.space.stop @click="dialog?.showModal()">
    <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round">
      <circle cx="12" cy="12" r="9"/><path d="M9.4 9.1a2.7 2.7 0 0 1 5.3.7c0 1.9-2.7 2.2-2.7 4"/><circle cx="12" cy="16.7" r=".8" fill="currentColor" stroke="none"/>
    </svg>
    <span>說明</span>
  </button>
  <!-- Native modal traps focus and makes the board inert. Keep the game's
       keydown shortcuts from consuming keys here, but let key releases reach
       games that track held directions. -->
  <dialog ref="dialog" class="guide" :aria-labelledby="heading" @keydown.stop
    @click.self="dialog?.close()" @close="trigger?.focus({ preventScroll: true })">
    <div class="guide__body">
      <header class="guide__head">
        <div><span class="guide__kicker">遊戲指南</span><h2 :id="heading">{{ title }}</h2></div>
        <button type="button" class="btn" autofocus @click="dialog?.close()">關閉</button>
      </header>
      <section><h3>怎麼玩</h3><p>{{ guide.rules }}</p></section>
      <section><h3>{{ boardGame ? '對弈思路' : '從哪裡開始想' }}</h3><p>{{ guide.strategy }}</p></section>
      <slot />
      <p v-if="boardGame" class="guide__note">想和朋友玩？選「同機雙人」，兩個人看著同一個棋盤，照回合提示輪流操作。</p>
    </div>
  </dialog>
</template>

<style scoped>
.guide-trigger {
  order: 1;
  flex: none;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: .3rem;
  min-height: 44px;
  min-width: 44px;
  padding: .4rem .6rem;
  border-radius: var(--r-sm);
  color: var(--text-dim);
  font-size: .92rem;
}
.guide-trigger:hover, .guide-trigger:focus-visible { background: var(--ink-800); color: var(--accent); }
.guide-trigger svg { width: 21px; height: 21px; }
.guide {
  position: fixed;
  inset: 0;
  margin: auto;
  width: min(27rem, calc(100% - 2rem));
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  overscroll-behavior: contain;
  border: 1px solid var(--line-strong);
  border-radius: var(--r-lg);
  background: var(--ink-800);
  color: var(--text);
  box-shadow: var(--shadow-3);
}
.guide::backdrop { background: rgb(0 0 0 / .62); }
.guide__body { padding: clamp(1.2rem, 4vw, 1.7rem); display: grid; gap: 1.2rem; }
.guide__head { display: flex; align-items: center; justify-content: space-between; gap: 1rem; }
.guide__head h2 { font: 1.6rem/1.35 var(--font-display); }
.guide__kicker { color: var(--accent); font-size: .8rem; }
.guide h3 { font-size: 1rem; margin-bottom: .25rem; }
.guide p { color: var(--text-dim); line-height: 1.75; }
.guide__note { border-top: 1px solid var(--line-strong); padding-top: .8rem; font-size: .9rem; }
@media (max-width: 700px) { .guide-trigger { grid-column: 3; grid-row: 1; } }
</style>
