import { describe, expect, it } from 'vitest'
import { SIZES, LAYOUTS, blank, inspect, nextHint, place, puzzle, solutions, type Board } from '~/games/queens'

// Independent oracle: enumerate non-touching column permutations without
// looking at region colors, then test regions only on finished placements.
function candidates(n: number) {
  const placements: number[][] = []
  function extend(cols: number[]) {
    if (cols.length === n) { placements.push(cols.map((c, r) => r * n + c)); return }
    for (let c = 0; c < n; c++) {
      if (!cols.includes(c) && Math.abs(c - (cols.at(-1) ?? -10)) > 1) extend([...cols, c])
    }
  }
  extend([])
  return placements
}
function connected({ regions, size }: Board, id: number) {
  const members = regions.flatMap((z, i) => z === id ? [i] : [])
  const seen = new Set([members[0]!]), stack = [...seen]
  while (stack.length) {
    const i = stack.pop()!
    for (const j of members) {
      const distance = Math.abs(i % size - j % size) + Math.abs(Math.floor(i / size) - Math.floor(j / size))
      if (distance === 1 && !seen.has(j)) { stack.push(j); seen.add(j) }
    }
  }
  return members.length > 0 && seen.size === members.length
}

describe('Region Queens', () => {
  it.each(SIZES)('verifies the whole %i×%i layout tour, ignoring color permutations', size => {
    const all = candidates(size), uniqueShapes = new Set<string>()
    for (let round = 0; round < 24; ++round) {
      const b = puzzle(size, 'audit', round), ids = [...new Set(b.regions)]
      expect(b.regions).toHaveLength(size * size)
      expect(ids.slice().sort()).toEqual(Array.from({ length: size }, (_, i) => i))
      expect(ids.every(id => connected(b, id))).toBe(true)
      uniqueShapes.add(b.regions.map(z => ids.indexOf(z)).join(''))
      const answers = all.filter(p => new Set(p.map(i => b.regions[i])).size === size)
      expect(answers).toHaveLength(1)
      expect(solutions(b)).toEqual(answers)
      const start = blank(b)
      expect(inspect(b, start).won).toBe(false)
      expect(inspect(b, answers[0]!.reduce((m, i) => place(m, i, 'queen'), start)).won).toBe(true)
    }
    expect(uniqueShapes.size).toBe(LAYOUTS[size].length * 8)
    expect(puzzle(size, 'audit', 24)).toEqual(puzzle(size, 'audit'))
    expect(puzzle(size, 'audit')).not.toEqual(puzzle(size, 'another'))
  })
  it('rejects invalid tour indices', () => {
    for (const round of [-1, 1.5, Infinity]) expect(() => puzzle(5, 'audit', round)).toThrow(RangeError)
  })
  it('caps solution counts at two and reports unsolvable boards', () => {
    const size = 5
    expect(solutions({ size, regions: Array.from({ length: 25 }, (_, i) => i % size) })).toHaveLength(2)
    expect(solutions({ size, regions: Array(25).fill(0) })).toEqual([])
  })
  it('reports every applicable reason on both queens, but not on distant diagonals or Xs', () => {
    const b = { size: 5 as const, regions: Array.from({ length: 25 }, (_, i) => i % 5) }
    const at = (a: number, z: number) => inspect(b, place(place(blank(b), a, 'queen'), z, 'queen')).conflicts
    for (const [j, reasons] of [[1, ['row', 'touch']], [5, ['column', 'region', 'touch']], [6, ['touch']], [10, ['column', 'region']]] as const) {
      const errors = at(0, j)
      expect(errors.get(0)).toEqual(new Set(reasons)); expect(errors.get(j)).toEqual(new Set(reasons))
    }
    expect(at(0, 12).size).toBe(0)
    let crowded = blank(b)
    for (let i = 0; i < 5; i++) crowded = place(crowded, i, 'queen')
    expect(inspect(b, crowded).won).toBe(false)
    expect(inspect(b, place(crowded, 5, 'x')).conflicts.has(5)).toBe(false)
  })
  it('toggles/replaces non-destructively and rejects invalid squares', () => {
    const start = blank(puzzle(5, 16)), x = place(start, 1, 'x'), q = place(x, 1, 'queen')
    expect(q[1]).toBe('queen'); expect(x[1]).toBe('x'); expect(start[1]).toBe('empty')
    expect(place(q, 1, 'queen')).toEqual(start)
    for (const i of [-1, 25, 0.5]) expect(() => place(start, i, 'x')).toThrow(RangeError)
  })
  it('only suggests one step: clear a wrong queen, unblock a correct cell, then place missing queens', () => {
    const b = puzzle(8, 'hints'), [answer] = solutions(b), start = blank(b)
    const wrong = start.findIndex((_, i) => !answer!.includes(i)), target = answer![0]!
    let marks = place(place(start, wrong, 'queen'), target, 'x')
    expect(nextHint(marks, answer!)).toEqual({ cell: wrong, action: 'clearQueen' })
    marks = place(marks, wrong, 'queen')
    expect(nextHint(marks, answer!)).toEqual({ cell: target, action: 'clearX' })
    marks = place(marks, target, 'x')
    for (const cell of answer!) {
      expect(nextHint(marks, answer!)).toEqual({ cell, action: 'queen' })
      expect(inspect(b, marks).won).toBe(false)
      marks = place(marks, cell, 'queen')
    }
    expect(nextHint(marks, answer!)).toBeNull(); expect(inspect(b, marks).won).toBe(true)
  })
})
