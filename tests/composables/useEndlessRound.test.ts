import { afterEach, expect, it, vi } from 'vitest'
import { reactive, effectScope, nextTick } from 'vue'
import { useEndlessRound } from '~/composables/useEndlessRound'

afterEach(() => { vi.unstubAllGlobals(); vi.restoreAllMocks() })
it('does not replace a playable board during hydration and has no fixed round cycle', async () => {
  const route = reactive({ query: { seed: undefined as string | undefined } })
  let hydrated!: () => void
  vi.stubGlobal('useRoute', () => route)
  vi.stubGlobal('onNuxtReady', (fn: () => void) => { hydrated = fn })
  const scope = effectScope()
  try {
    const state = scope.run(() => useEndlessRound())!
    expect(state.ready.value).toBe(false)
    state.next(); expect(state.round.value).toBe(1)
    route.query.seed = '週末'; await nextTick(); expect(state.ready.value).toBe(false)
    hydrated(); expect(state.seed.value).toBe('週末:1')
    const keys = new Set<string>()
    for (let i=0;i<200;i++) { keys.add(state.seed.value); state.next() }
    expect(keys.size).toBe(200)
    route.query.seed='另一局'; await nextTick(); expect(state.seed.value).toBe('另一局:1')
    vi.spyOn(Math,'random').mockReturnValue(.5)
    route.query.seed=undefined; await nextTick(); expect(state.seed.value).toBe('2147483648:1')
  } finally { scope.stop() }
})
