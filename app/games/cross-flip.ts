import { makeRng } from '../utils/rng'

export const SIZE = 4
const cells = Array.from({ length: SIZE * SIZE }, (_, i) => i)

export function onCross(cell: number, pivot: number) {
  return Math.floor(cell / SIZE) === Math.floor(pivot / SIZE) || cell % SIZE === pivot % SIZE
}

export function flip(board: readonly boolean[], pivot: number): boolean[] {
  if (!cells.includes(pivot)) throw new RangeError('Invalid lamp')
  return board.map((lit, i) => onCross(i, pivot) ? !lit : lit)
}

// Over GF(2), the move matrix is A = I + R + C (row and column sums).
// On an even square R² = C² = 0 and RC = CR, so A² = I. Applying A to
// the current lights therefore gives the unique parity mask of taps left.
export function crossHint(board: readonly boolean[]): number | null {
  for (const pivot of cells) {
    let odd = false
    for (const i of cells) if (board[i] && onCross(i, pivot)) odd = !odd
    if (odd) return pivot
  }
  return null
}

export function crossPuzzle(seed: string | number) {
  const rng = makeRng(`cross:${seed}`)
  const solution = rng.shuffle([...cells]).slice(0, rng.int(4, 8))
  const board = solution.reduce(flip, cells.map(() => false))
  return { board, solution }
}
