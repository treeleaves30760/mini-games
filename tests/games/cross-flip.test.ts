import { describe, expect, it } from 'vitest'
import { crossHint, crossPuzzle, flip } from '~/games/cross-flip'

const dark = Array<boolean>(16).fill(false)
describe('Cross Flip', () => {
  it('flips exactly the row and column, including their intersection once', () => {
    for (let i = 0; i < 16; i++) {
      const board = flip(dark, i)
      expect(board).toEqual(dark.map((_, j) => (j >> 2) === (i >> 2) || j % 4 === i % 4))
      expect(flip(board, i)).toEqual(dark)
    }
  })
  it('rejects off-board and fractional pivots', () => {
    for (const i of [-1, 16, 2.5]) expect(() => flip(dark, i)).toThrow(RangeError)
  })
  it('replays deterministic non-won scrambles without changing the starting board', () => {
    const starts = new Set<string>()
    for (let i = 0; i < 256; i++) {
      const p = crossPuzzle(`day:${i}`)
      expect(p.board).not.toEqual(dark)
      expect(p.solution.reduce(flip, p.board)).toEqual(dark)
      expect(p).toEqual(crossPuzzle(`day:${i}`))
      starts.add(p.board.join(''))
    }
    expect(starts.size).toBeGreaterThan(1)
  })
  it('converges from a deviation in at most one tap per cell', () => {
    for (let seed = 0; seed < 64; seed++) {
      let board = flip(flip(crossPuzzle(seed).board, seed % 16), (seed + 5) % 16)
      const used = new Set<number>()
      for (let n = 0; n < 16; n++) {
        const i = crossHint(board)
        if (i === null) break
        expect(used.has(i)).toBe(false)
        used.add(i)
        board = flip(board, i)
      }
      expect(board).toEqual(dark)
      expect(crossHint(board)).toBeNull()
    }
  })
})
