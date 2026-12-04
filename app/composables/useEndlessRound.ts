import { computed, ref, watch } from 'vue'

/** One random stream per visit, or the same stream when revisiting ?seed=… .
 * Wait for Nuxt to restore the browser query after static-page hydration. */
export function useEndlessRound() {
  const route = useRoute()
  const base = ref<string | null>(null)
  const round = ref(1)
  function start(value: unknown) {
    base.value = typeof value === 'string' && value ? value : String(Math.floor(Math.random() * 2 ** 32))
    round.value = 1
  }
  // Register the watcher during setup so navigation away always disposes it.
  const querySeed = computed(() => route.query.seed)
  watch(querySeed, value => { if (base.value !== null) start(value) })
  onNuxtReady(() => start(querySeed.value))
  const ready = computed(() => base.value !== null)
  const seed = computed(() => `${base.value}:${round.value}`)
  function next() { if (ready.value) round.value++ }
  return { round, seed, ready, next }
}
