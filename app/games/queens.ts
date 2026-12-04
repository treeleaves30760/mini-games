import { makeRng } from '../utils/rng'

export const SIZES = [5, 6, 7, 8] as const
export type Size = typeof SIZES[number]
export type Mark = 'empty' | 'x' | 'queen'
export type Tool = Exclude<Mark, 'empty'>
export interface Board { size: Size; regions: number[] }

// Original layouts: seeded offline growth of orthogonally connected regions
// around non-touching permutations, filtered for uniqueness. No retries in UI.
export const LAYOUTS = {
  5: ['AADBB/EEDBB/CEDBD/CEDDD/EEEDD', 'AAAEE/CCCBE/CCCBE/CCDEE/CCCEE', 'BBBAA/EBBAA/EEBEC/EEDEC/EEEEE'],
  6: ['BBAAFF/BBBAAF/BBCADF/BBBADF/BEBBFF/BEFFFF', 'CAAAAA/CBBAAA/CCCCAA/EEFCDA/EEFFFF/EEFFFF', 'AABBBB/CCCBBB/CCCDDB/FFFFDB/FEFFDB/FFFFFF'],
  7: ['AAABBBB/ABBBBBG/ADBBCCG/ADDCCGG/ADDDEEG/AADFFGG/AAGGGGG', 'AAAAAAA/AABBBBA/AACBBBD/GGCBBDD/GECFBDD/GFFFBBB/GGFFFFF', 'AAAAAAA/ABBACCC/DAAACCF/DDDDCCF/DDDEEFF/DDDGFFF/DDDGFFF'],
  8: ['AAAAAAAA/AAAAAACB/ADAAACCC/DDDDDECF/GGDDEEFF/GGDDDFFF/GGGDDDDF/HHGGDDDF', 'BAAAAAAA/BAAAAAAA/BBDDACAA/BBBDACEE/BBBDDEEE/BFDDEEEE/BFDDEEEG/BHHHEEEG', 'CCCABBBB/CCCCBBBB/CCCCCCBB/DDDDCCCC/DDDDCEEE/DDFHEEEE/GGFHEEEE/HHHHHEEE'],
} as const

/** Seeded tour of three different shapes, then another symmetry of each.
 * All 24 entries per size are visited before the tour repeats. */
export function puzzle(size: Size, seed: string | number, round = 0): Board {
  if (!Number.isSafeInteger(round) || round < 0) throw new RangeError('Invalid puzzle round')
  const rng = makeRng(`queens:${size}:${seed}`)
  const order = rng.shuffle([0, 1, 2])
  const orientation = rng.shuffle([0, 1, 2, 3, 4, 5, 6, 7])[Math.floor(round / 3) % 8]!
  const palette = rng.shuffle(Array.from({ length: size }, (_, i) => i))
  const layout = LAYOUTS[size][order[round % 3]!]!.split('/')
  const regions = Array.from({ length: size * size }, (_, i) => {
    let r = Math.floor(i / size), c = i % size
    if (orientation & 1) [r, c] = [c, r]
    if (orientation & 2) r = size - 1 - r
    if (orientation & 4) c = size - 1 - c
    return palette[layout[r]!.charCodeAt(c) - 65]!
  })
  return { size, regions }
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
export function place(marks: readonly Mark[], i: number, tool: Tool): Mark[] {
  if (!Number.isInteger(i) || i < 0 || i >= marks.length) throw new RangeError('Invalid square')
  return marks.map((m, j) => j === i ? (m === tool ? 'empty' : tool) : m)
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

/** Recommend, never apply. Clear incompatible work before proposing a queen. */
export function nextHint(marks: readonly Mark[], answer: readonly number[]) {
  const wrong = marks.findIndex((m, i) => m === 'queen' && !answer.includes(i))
  if (wrong >= 0) return { cell: wrong, action: 'clearQueen' as const }
  const blocked = answer.find(i => marks[i] === 'x')
  if (blocked !== undefined) return { cell: blocked, action: 'clearX' as const }
  const empty = answer.find(i => marks[i] === 'empty')
  return empty === undefined ? null : { cell: empty, action: 'queen' as const }
}
