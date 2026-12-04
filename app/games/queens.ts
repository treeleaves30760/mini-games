import { makeRng, type Rng } from '../utils/rng'

export const SIZES = [5, 6, 7, 8] as const
export type Size = typeof SIZES[number]
export type Mark = 'empty' | 'x' | 'queen'
export interface Progress { marks: Mark[]; past: Mark[][] }
interface Brush { ink: 'empty' | 'x'; past: Mark[][] }
export interface Board { size: Size; regions: number[] }

/** Try a bounded number of shuffled column permutations. If none fit, even
 * columns followed by odd columns is a non-touching permutation at sizes 5–8. */
function queenColumns(size: Size, rng: Rng) {
  const cols = Array.from({ length: size }, (_, i) => i)
  for (let i = 0; i < 12; i++) {
    rng.shuffle(cols)
    if (cols.every((c, r) => !r || Math.abs(cols[r - 1]! - c) > 1)) return cols
  }
  // Reverse the entire parity walk, not just one parity group.
  const evens = cols.filter(c => !(c % 2)).sort((a, b) => a - b)
  const odds = cols.filter(c => c % 2).sort((a, b) => a - b)
  const path = evens.concat(odds)
  return rng.bool() ? path : path.reverse()
}

function neighbors(n: number, i: number) {
  const cells: number[] = []
  if (i >= n) cells.push(i - n)
  if (i + n < n * n) cells.push(i + n)
  if (i % n) cells.push(i - 1)
  if (i % n !== n - 1) cells.push(i + 1)
  return cells
}

/** Caller has already transferred `cell` to a neighboring region. Flood only
 * the donor: the recipient stayed connected by construction. */
function intact(regions: number[], adj: number[][], id: number, anchor: number, count: number) {
  const seen = new Set([anchor]), stack = [anchor]
  while (stack.length) {
    for (const j of adj[stack.pop()!]!) if (regions[j] === id && !seen.has(j)) {
      seen.add(j); stack.push(j)
    }
  }
  return seen.size === count
}

/** Create a fresh unique partition, not a selection from completed layouts.
 * The starting certificate consists of vertical fingers from the top edge to
 * each queen except the last. The complement spans the entire bottom row and
 * is connected. Every region's queen row is at most its planted row. Their
 * sum must equal 0+…+(n−1), forcing equality in every region; the fingers
 * then fix all columns except the one left for the bottom queen.
 *
 * Reshape the partition with six shuffled sweeps, keeping the planted queens
 * fixed. Roll back any cut vertex or move admitting a second solution. Even
 * exhausting the budget before the first transfer leaves a certified puzzle. */
export function puzzle(size: Size, seed: string | number, round = 0): Board {
  if (!Number.isSafeInteger(round) || round < 0) throw new RangeError('Invalid puzzle round')
  const rng = makeRng(`queens:v2:${size}:${round}:${seed}`)
  const cols = queenColumns(size, rng), last = size - 1
  const anchors = cols.map((c, r) => r * size + c), pinned = new Set(anchors)
  const cells = Array.from({ length: size * size }, (_, i) => i)
  const adj = cells.map(i => neighbors(size, i))
  const regions = cells.map(i => {
    const owner = cols.indexOf(i % size)
    return Math.floor(i / size) <= owner ? owner : last
  })
  const board = { size, regions }, counts = anchors.map(() => 0)
  for (const z of regions) counts[z]!++
  for (let sweep = 0; sweep < 6; sweep++) {
    for (const i of rng.shuffle(cells)) {
      const a = regions[i]!
      if (pinned.has(i) || counts[a]! <= 2) continue
      const to = adj[i]!.map(j => regions[j]!).filter(b => b !== a && counts[b]! <= counts[a]!)
      if (!to.length) continue
      const b = rng.pick(to)
      regions[i] = b
      if (intact(regions, adj, a, anchors[a]!, counts[a]! - 1) && solutions(board).length === 1) {
        counts[a]!--; counts[b]!++
      } else regions[i] = a
    }
  }
  // Region letters must not reveal the construction order. Randomize viewing
  // direction too; the reshaping above, not this symmetry, creates variety.
  const labels = rng.shuffle(anchors.map((_, i) => i)), view = rng.int(0, 7)
  return { size, regions: regions.map((_, i) => {
    let r = Math.floor(i / size), c = i % size
    if (view & 1) [r, c] = [c, r]
    if (view & 2) r = last - r
    if (view & 4) c = last - c
    return labels[regions[r * size + c]!]!
  }) }
}

/** Enumerate at most two answers (each an array of flat cell indices).
 * One queen per row by construction. Only the previous row can touch;
 * unlike chess, queens may share long diagonals. */
export function solutions({ size, regions }: Board): number[][] {
  const found: number[][] = [], path: number[] = []
  function visit(row: number, prev: number, cols: number, zones: number) {
    if (row === size) { found.push(path.slice()); return }
    for (let c = 0; c < size; c++) {
      const i = row * size + c, cb = 1 << c, zb = 1 << regions[i]!
      if ((cols & cb) || (zones & zb) || Math.abs(c - prev) <= 1) continue
      path.push(i)
      visit(row + 1, c, cols | cb, zones | zb)
      path.pop()
      if (found.length === 2) return
    }
  }
  visit(0, -2, 0, 0)
  return found
}

export function blank({ regions }: Board): Mark[] { return regions.map(() => 'empty') }
function markAt({ marks }: Progress, i: number) {
  if (!Number.isInteger(i) || i < 0 || i >= marks.length) throw new RangeError('Invalid square')
  return marks[i]!
}

const nextMark: Record<Mark, Mark> = { empty: 'x', x: 'queen', queen: 'empty' }
export function cycle(p: Progress, i: number): Progress {
  const next = nextMark[markAt(p, i)]
  return { marks: p.marks.map((m, j) => j === i ? next : m), past: [...p.past, p.marks] }
}

// Capture the ink AND the undo checkpoint once, when a drag is recognized.
// No checkpoint is committed until the stroke actually changes a cell.
export function beginBrush(p: Progress, i: number): Brush | null {
  const start = markAt(p, i)
  return start === 'queen' ? null : { ink: start === 'empty' ? 'x' : 'empty', past: [...p.past, p.marks] }
}
export function brushCell(p: Progress, brush: Brush | null, i: number): Progress {
  const old = markAt(p, i)
  if (!brush || old === 'queen' || old === brush.ink) return p
  return { marks: p.marks.map((m, j) => j === i ? brush.ink : m), past: brush.past }
}
export function undoEdit(p: Progress): Progress {
  const marks = p.past.at(-1)
  return marks ? { marks, past: p.past.slice(0, -1) } : p
}

export type Conflict = 'row' | 'column' | 'region' | 'touch'
export function inspect({ size, regions }: Board, marks: readonly Mark[]) {
  const queens = marks.flatMap((m, i) => m === 'queen' ? [i] : [])
  const conflicts = new Map<number, Set<Conflict>>()
  for (let a = 0; a < queens.length; a++) for (const j of queens.slice(a + 1)) {
    const i = queens[a]!, dr = Math.abs(Math.floor(i / size) - Math.floor(j / size)), dc = Math.abs(i % size - j % size)
    const reasons: Conflict[] = []
    if (!dr) reasons.push('row')
    if (!dc) reasons.push('column')
    if (regions[i] === regions[j]) reasons.push('region')
    if (dr <= 1 && dc <= 1) reasons.push('touch')
    for (const reason of reasons) for (const pos of [i, j]) {
      if (!conflicts.has(pos)) conflicts.set(pos, new Set())
      conflicts.get(pos)!.add(reason)
    }
  }
  return { queens: queens.length, conflicts, won: queens.length === size && conflicts.size === 0 }
}

/** Recommend, never apply. Remove misplaced queens, then promote a pencilled X or start on an empty cell. */
export function nextHint(marks: readonly Mark[], answer: readonly number[]) {
  const wrong = marks.findIndex((m, i) => m === 'queen' && !answer.includes(i))
  if (wrong >= 0) return { cell: wrong, action: 'clearQueen' as const }
  const crossed = answer.find(i => marks[i] === 'x')
  if (crossed !== undefined) return { cell: crossed, action: 'promoteX' as const }
  const empty = answer.find(i => marks[i] === 'empty')
  return empty === undefined ? null : { cell: empty, action: 'queen' as const }
}
