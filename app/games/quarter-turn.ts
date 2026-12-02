import { makeRng } from '../utils/rng'

// One digit per square, in reading order. A hub is the shared corner of
// four tiles; the four hubs are also numbered in reading order, from zero.
export const GOAL = '123456789'
export const RINGS = [[0, 1, 4, 3], [1, 2, 5, 4], [3, 4, 7, 6], [4, 5, 8, 7]] as const
export type Direction = 1 | -1
export interface Turn { hub: number; direction: Direction }
const turns = RINGS.flatMap((_, hub) => ([1, -1] as const).map(direction => ({ hub, direction })))

export function inverse(move: Turn): Turn {
  return { hub: move.hub, direction: move.direction === 1 ? -1 : 1 }
}

export function rotate(board: string, { hub, direction }: Turn) {
  const ring = RINGS[hub]
  if (!ring || (direction !== 1 && direction !== -1)) throw new RangeError('Invalid turn')
  const next = board.split('')
  ring.forEach((square, i) => { next[ring[(i + direction + 4) % 4]] = board[square]! })
  return next.join('')
}

export function quarterPuzzle(seed: string | number) {
  const rng = makeRng(`quarter:${seed}`)
  let board = GOAL
  const seen = new Set([board])
  const scramble: Turn[] = []
  // Each state has eight distinct neighbors. With at most seven earlier
  // states there is always a fresh one, and we cannot return to GOAL.
  for (let i = 0; i < 8; ++i) {
    const move = rng.pick(turns.filter(m => !seen.has(rotate(board, m))))
    board = rotate(board, move)
    seen.add(board)
    scramble.push(move)
  }
  return { board, solution: scramble.reverse().map(inverse) }
}

// Bidirectional breadth-first search. Even off the scramble path we give
// one shortest step, without retaining the player's history or a 9! table.
export function quarterHint(board: string): Turn | null {
  if (board === GOAL) return null
  let from = [board], to = [GOAL]
  const first = new Map<string, Turn | null>([[board, null]])
  const back = new Map<string, Turn | null>([[GOAL, null]])
  while (from.length && to.length) {
    const forward = from.length < to.length
    const visited = forward ? first : back
    const other = forward ? back : first
    const next: string[] = []
    for (const state of forward ? from : to) {
      for (const move of turns) {
        const child = rotate(state, move)
        if (visited.has(child)) continue
        visited.set(child, forward ? (first.get(state) ?? move) : inverse(move))
        if (other.has(child)) return { ...(first.get(child) ?? back.get(child)!) }
        next.push(child)
      }
    }
    if (forward) from = next
    else to = next
  }
  return null
}
