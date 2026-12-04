import { describe, expect, it } from 'vitest'
import { SIZES, blank, beginBrush, brushCell, cycle, inspect, nextHint, puzzle, solutions, undoEdit, type Board, type Progress } from '~/games/queens'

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
      const solved = answers[0]!.reduce<Progress>((p, i) => cycle(cycle(p, i), i), { marks: start, past: [] })
      expect(inspect(b, solved.marks).won).toBe(true)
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
    const at = (a: number, z: number) => inspect(b, blank(b).map((m, i) => i === a || i === z ? 'queen' : m)).conflicts
    for (const [j, reasons] of [[1, ['row', 'touch']], [5, ['column', 'region', 'touch']], [6, ['touch']], [10, ['column', 'region']]] as const) {
      const errors = at(0, j)
      expect(errors.get(0)).toEqual(new Set(reasons)); expect(errors.get(j)).toEqual(new Set(reasons))
    }
    expect(at(0, 12).size).toBe(0)
    const crowded = blank(b).map((m, i) => i < 5 ? 'queen' : m)
    crowded[5] = 'x'
    expect(inspect(b, crowded).won).toBe(false)
    expect(inspect(b, crowded).conflicts.has(5)).toBe(false)
  })
  it('cycles each activation once, without timing or mutation, with one undo per tap', () => {
    const start = { marks: blank(puzzle(5, 16)), past: [] }
    const x = cycle(start, 1), q = cycle(x, 1), empty = cycle(q, 1)
    expect([start, x, q, empty].map(p => p.marks[1])).toEqual(['empty', 'x', 'queen', 'empty'])
    expect(empty.marks).toEqual(start.marks)
    expect(undoEdit(empty)).toEqual(q); expect(undoEdit(q)).toEqual(x); expect(undoEdit(x)).toEqual(start)
    expect(undoEdit(start)).toBe(start)
    for (const i of [-1, 25, 0.5]) expect(() => cycle(start, i)).toThrow(RangeError)
  })
  it('paints or erases Xs across a mixed path without toggling revisits or touching queens; each swipe undoes once', () => {
    const start = cycle({ marks: ['empty', 'empty', 'queen', 'empty', 'empty'], past: [] }, 1)
    const path = [0, 1, 2, 3, 2, 1, 0, 3]
    function swipe(p: Progress, from: number) {
      const brush = beginBrush(p, from)
      return path.reduce((v, i) => brushCell(v, brush, i), p)
    }
    const drawn = swipe(start, 0), erased = swipe(drawn, 0)
    expect(drawn.marks).toEqual(['x', 'x', 'queen', 'x', 'empty'])
    expect(erased.marks).toEqual(['empty', 'empty', 'queen', 'empty', 'empty'])
    expect(swipe(start, 2)).toBe(start) // starting on a queen does not choose an ink
    expect(undoEdit(erased)).toEqual(drawn); expect(undoEdit(drawn)).toEqual(start)
    expect([start, drawn, erased].map(p => p.past.length)).toEqual([1, 2, 3])
  })
  it('hints explain the next cycle from a wrong queen, an X, or an empty cell without making the move', () => {
    const b = puzzle(8, 'hints'), [answer] = solutions(b), start = blank(b)
    const wrong = start.findIndex((_, i) => !answer!.includes(i)), target = answer![0]!
    let p = cycle(cycle(cycle({ marks: start, past: [] }, wrong), wrong), target)
    expect(nextHint(p.marks, answer!)).toEqual({ cell: wrong, action: 'clearQueen' })
    p = cycle(p, wrong)
    for (const cell of answer!) {
      if (p.marks[cell] === 'empty') {
        expect(nextHint(p.marks, answer!)).toEqual({ cell, action: 'queen' })
        p = cycle(p, cell)
      }
      expect(nextHint(p.marks, answer!)).toEqual({ cell, action: 'promoteX' })
      expect(inspect(b, p.marks).won).toBe(false)
      p = cycle(p, cell)
    }
    expect(nextHint(p.marks, answer!)).toBeNull(); expect(inspect(b, p.marks).won).toBe(true)
    expect(inspect(b, undoEdit(p).marks).won).toBe(false)
  })
})
