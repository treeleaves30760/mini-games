import type { Rng } from './rng'

export function edgeNeighbors(cell: number, size: number): number[] {
  const result: number[] = []
  if (cell >= size) result.push(cell - size)
  if (cell % size < size - 1) result.push(cell + 1)
  if (cell < size * (size - 1)) result.push(cell + size)
  if (cell % size > 0) result.push(cell - 1)
  return result
}

/** A randomized Hamiltonian walk for connected region generation. Start with a
 * snake, join its head to another neighbor, then reverse the newly made loop's
 * prefix. Every move preserves a single edge-connected walk covering the grid;
 * cutting it into runs cannot strand cells and needs no retry loop. */
export function gridWalk(size: number, rng: Rng): number[] {
  if (!Number.isInteger(size) || size < 2) throw new RangeError('Expected a square grid of side ≥ 2')
  const total = size * size
  let path = Array.from({ length: total }, (_, i) => {
    const row = Math.floor(i / size), col = i % size
    return row * size + (row % 2 ? size - 1 - col : col)
  })
  for (let step = 0; step < 3 * total; step++) {
    if (rng.bool()) path.reverse()
    const join = rng.pick(edgeNeighbors(path[0]!,size).filter(j => j !== path[1]))
    const cut = path.indexOf(join)
    path = path.slice(0,cut).reverse().concat(path.slice(cut))
  }
  return path
}
