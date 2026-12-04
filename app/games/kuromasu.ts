import { makeRng } from '../utils/rng'

/** Kuromasu: numbers count unobstructed white cells, including the observer. */
export type Size = 5 | 6
export type Ink = 'unknown' | 'white' | 'black'
export interface SightPuzzle { size: Size; clues: number[] } // zero = no clue
export interface SightMove { cell: number; ink: Ink; reason: string }

function raysFrom(cell: number, n: number): number[][] {
  const rays: number[][] = []
  for (const [dr, dc] of [[-1, 0], [0, 1], [1, 0], [0, -1]] as const) {
    const ray: number[] = []
    let r = Math.floor(cell / n) + dr, c = cell % n + dc
    while (r >= 0 && c >= 0 && r < n && c < n) {
      ray.push(r * n + c); r += dr; c += dc
    }
    rays.push(ray)
  }
  return rays
}
const lines = (n: Size) => Array.from({ length: n * n }, (_, i) => raysFrom(i, n))
const sightLines = { 5: lines(5), 6: lines(6) }
const neighbors = (size: Size, i: number) => sightLines[size][i]!.flatMap(ray => ray.slice(0, 1))

export function visible(size: Size, board: Ink[], i: number): number[] {
  const seen = [i]
  for (const ray of sightLines[size][i]!) {
    for (const j of ray) { if (board[j] === 'black') break; seen.push(j) }
  }
  return seen
}
function connected(size: Size, board: Ink[]): boolean {
  const whites = board.flatMap((v,i) => v === 'black' ? [] : [i])
  if (!whites.length) return false
  const reached = new Set([whites[0]!])
  for (const i of reached) {
    for (const j of neighbors(size,i)) if (board[j] !== 'black') reached.add(j)
  }
  return reached.size === whites.length
}
export function blankBoard({ clues }: SightPuzzle): Ink[] {
  return clues.map(v => v ? 'white' : 'unknown')
}
export function checkSight({ size, clues }: SightPuzzle, board: Ink[]) {
  const touching = new Set<number>()
  for (let i = 0; i < board.length; i++) {
    if (board[i] === 'black' && neighbors(size,i).some(j => board[j] === 'black')) touching.add(i)
  }
  const counts = clues.map((v,i) => v ? visible(size,board,i).length : 0)
  const matched = clues.filter((v,i) => v > 0 && board[i] !== 'black' && counts[i] === v).length
  const total = clues.filter(Boolean).length
  const joined = connected(size,board)
  return { touching, counts, matched, total, joined, won: joined && touching.size === 0 && matched === total }
}

/** Sound single steps used both to certify clue removal and to explain hints.
 * In each ray, initially confirmed whites are a lower bound; the cells up
 * to the first wall are an upper bound. These deductions never guess. */
export function deduce(p: SightPuzzle, board: Ink[]): SightMove | null {
  const { size, clues } = p
  for (let i = 0; i < board.length; i++) {
    if (board[i] !== 'black') continue
    const cell = neighbors(size,i).find(j => board[j] === 'unknown')
    if (cell !== undefined) return { cell, ink: 'white', reason: '這格緊鄰黑格，不可能再塗黑。' }
  }
  for (let i = 0; i < clues.length; i++) {
    const target = clues[i]!
    if (!target) continue
    const rays = sightLines[size][i]!
    const low = rays.map(ray => { const k = ray.findIndex(j => board[j] !== 'white'); return k < 0 ? ray.length : k })
    const high = rays.map(ray => { const k = ray.findIndex(j => board[j] === 'black'); return k < 0 ? ray.length : k })
    const min = 1 + low.reduce((a,b) => a+b, 0), max = 1 + high.reduce((a,b) => a+b, 0)
    for (const [d,ray] of rays.entries()) {
      if (low[d] === high[d]) continue
      const cell = ray[low[d]!]!
      const origin = `第 ${Math.floor(i / size) + 1} 排第 ${i % size + 1} 格的「${target}」`
      if (min === target) return { cell, ink: 'black', reason: `${origin}已看夠白格，這個方向必須在此擋住。` }
      if (target > max - high[d]! + low[d]!) return { cell, ink: 'white', reason: `${origin}即使看盡另三個方向，仍需要看到這格。` }
    }
  }
  return null
}

export function logicSolves(p: SightPuzzle): boolean {
  const board = blankBoard(p)
  for (let step = deduce(p,board); step; step = deduce(p,board)) board[step.cell] = step.ink
  return !board.includes('unknown') && checkSight(p,board).won
}

export function generateSight(seed: string, size: Size) {
  const rng = makeRng(`kuromasu:${size}:${seed}`)
  const answer: Ink[] = Array<Ink>(size * size).fill('white')
  const cells = answer.map((_,i) => i)
  const target = rng.int(size - 1, size + 2)
  let walls = 0
  // Bounded constructive pass: each new wall must leave the whites connected.
  for (const i of rng.shuffle([...cells])) {
    if (neighbors(size,i).some(j => answer[j] === 'black')) continue
    answer[i] = 'black'
    if (!connected(size,answer)) { answer[i] = 'white'; continue }
    if (++walls === target) break
  }
  // Full white clues certify the answer (every wall borders a clue whose
  // guaranteed sight already meets its target). Drop only clues whose
  // removal still permits a complete forced deduction, hence a unique answer.
  const clues = answer.map((v,i) => v === 'white' ? visible(size,answer,i).length : 0)
  const puzzle = { size, clues }
  for (const i of rng.shuffle(cells.filter(i => clues[i]))) {
    const saved = clues[i]!
    clues[i] = 0
    if (!logicSolves(puzzle)) clues[i] = saved
  }
  return { puzzle, answer }
}

export function sightHint(p: SightPuzzle, answer: Ink[], marks: Ink[]): SightMove | null {
  const wrong = marks.findIndex((m,i) => m !== 'unknown' && m !== answer[i])
  if (wrong !== -1) return { cell: wrong, ink: 'unknown', reason: '這個標記和線索不相容，先把它清除再推理。' }
  return deduce(p,marks)
}
