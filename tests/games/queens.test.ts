import { describe, expect, it } from 'vitest'
import { SIZES, blank, inspect, nextHint, place, puzzle, solutions, type Board } from '~/games/queens'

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

// Identify a partition independent of all 8 square symmetries AND any
// permutation of the labels. Rotating, mirroring or repainting a catalog
// cannot inflate the measured number of structurally different puzzles.
function shape({ size, regions }: Board) {
  const encodings = []
  for (let view = 0; view < 8; view++) {
    const names = new Map<number, number>()
    encodings.push(regions.map((_, i) => {
      let r = Math.floor(i / size), c = i % size
      if (view & 1) r = size - 1 - r
      if (view & 2) c = size - 1 - c
      const z = regions[view & 4 ? c * size + r : r * size + c]!
      if (!names.has(z)) names.set(z, names.size)
      return names.get(z)
    }).join(''))
  }
  return encodings.sort()[0]!
}

describe('Region Queens', () => {
  it.each(SIZES)('independently verifies generated %i×%i puzzles, including rounds far beyond 24', size => {
    const all = candidates(size), uniqueShapes = new Set<string>()
    for (let i = 0; i < 96; i++) {
      const seed = i < 64 ? 'audit' : `sample/${i % 8}`
      const round = i < 64 ? i : 1_000_000 + i
      const b = puzzle(size, seed, round), ids = [...new Set(b.regions)]
      expect(puzzle(size, seed, round)).toEqual(b)
      expect(b.regions).toHaveLength(size * size)
      expect(ids.slice().sort()).toEqual(Array.from({ length: size }, (_, i) => i))
      expect(ids.every(id => connected(b, id))).toBe(true)
      expect(ids.filter(id => b.regions.filter(z => z === id).length === 1).length).toBeLessThanOrEqual(1)
      uniqueShapes.add(shape(b))
      const answers = all.filter(p => new Set(p.map(i => b.regions[i])).size === size)
      expect(answers).toHaveLength(1)
      expect(solutions(b)).toEqual(answers)
      const start = blank(b)
      expect(inspect(b, start).won).toBe(false)
      expect(inspect(b, answers[0]!.reduce((m, i) => place(m, i, 'queen'), start)).won).toBe(true)
    }
    expect(uniqueShapes.size).toBeGreaterThanOrEqual(90)
    expect(shape(puzzle(size, 'audit', 24))).not.toBe(shape(puzzle(size, 'audit', 0)))
    expect(shape(puzzle(size, 'audit'))).not.toBe(shape(puzzle(size, 'another')))
  })
  it('preserves the procedural v2 seed mapping used in shared links', () => {
    // /games/queens/?seed=qa&size=8&round=25 (public rounds are one-based).
    expect(puzzle(8, 'qa', 24).regions.join('')).toBe('6111133341222333411122234717222347772023444770334000005355555553')
  })
  it('bounds the CPU cost of generating 64 different 8×8 puzzles', () => {
    // Measure CPU rather than scheduler delays under parallel coverage; allow
    // instrumentation overhead and isolated GC pauses. No timer in generation.
    const timings = Array.from({ length: 64 }, (_, round) => {
      const before = process.cpuUsage()
      puzzle(8, 'latency', round)
      const { user, system } = process.cpuUsage(before)
      return (user + system) / 1000
    }).sort((a, b) => a - b)
    expect(timings[60]).toBeLessThan(120)
  })
  it('rejects invalid round indices', () => {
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
