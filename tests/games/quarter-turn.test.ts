import { describe, expect, it } from 'vitest'
import { GOAL, inverse, quarterHint, quarterPuzzle, rotate } from '~/games/quarter-turn'

describe('Quarter Turn', () => {
  it('rotates only the selected 2×2 block through one quarter turn', () => {
    const clockwise = ['413526789', '152463789', '123746859', '123485796']
    for (let hub = 0; hub < 4; ++hub) {
      const m = { hub, direction: 1 as const }
      expect(rotate(GOAL, m)).toBe(clockwise[hub])
      expect(rotate(rotate(GOAL, m), inverse(m))).toBe(GOAL)
      expect([m, m, m, m].reduce(rotate, GOAL)).toBe(GOAL)
    }
  })
  it('rejects invalid turns and does not suggest a move for a disconnected board', () => {
    expect(() => rotate(GOAL, { hub: 4, direction: 1 })).toThrow(RangeError)
    // @ts-expect-error Check malformed directions passed by untyped callers.
    expect(() => rotate(GOAL, { hub: 1, direction: 0 })).toThrow(RangeError)
    expect(quarterHint('111111111')).toBeNull()
  })
  it('returns independent hints for a board one turn from the goal', () => {
    const board = rotate(GOAL, { hub: 0, direction: 1 })
    quarterHint(board)!.direction = 1
    expect(quarterHint(board)).toEqual({ hub: 0, direction: -1 })
  })
  it('generates deterministic non-won permutations with replayable inverses', () => {
    const starts = new Set<string>()
    for (let i = 0; i < 256; ++i) {
      const p = quarterPuzzle(`day:${i}`)
      expect(p.board.split('').sort().join('')).toBe(GOAL)
      expect(p.board).not.toBe(GOAL)
      expect(p.solution.reduce(rotate, p.board)).toBe(GOAL)
      expect(p).toEqual(quarterPuzzle(`day:${i}`))
      starts.add(p.board)
    }
    expect(starts.size).toBeGreaterThan(1)
  })
  it('one-step hints finish after arbitrary turns, even with no move history', () => {
    for (let seed = 0; seed < 32; ++seed) {
      const p = quarterPuzzle(seed)
      const first = quarterHint(p.board)!
      // Deliberately use another hub, then deviate a second time.
      let board = rotate(p.board, { hub: (first.hub + 1) % 4, direction: 1 })
      board = rotate(board, { hub: (first.hub + 3) % 4, direction: -1 })
      for (let step = 0; board !== GOAL && step < p.solution.length + 2; step++) {
        const move = quarterHint(board)
        expect(move).not.toBeNull()
        board = rotate(board, move!)
      }
      expect(board).toBe(GOAL)
      expect(quarterHint(board)).toBeNull()
    }
  })
})
