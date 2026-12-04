import { expect, it } from 'vitest'
import { edgeNeighbors, gridWalk } from '~/utils/gridWalk'
import { makeRng } from '~/utils/rng'

it('walks every square exactly once without jumping corners or wrapping a row', () => {
  for (const n of [2,4,5,6]) for (let seed=0;seed<30;seed++) {
    const path = gridWalk(n, makeRng(seed))
    expect([...new Set(path)].sort((a,b) => a-b)).toEqual(Array.from({length: n*n}, (_,i) => i))
    expect(path.slice(1).every((cell,i) => Math.abs(cell%n-path[i]!%n)+Math.abs(Math.floor(cell/n)-Math.floor(path[i]!/n)) === 1)).toBe(true)
  }
  expect(edgeNeighbors(0,4)).toEqual([1,4])
  for (const n of [0,1,2.5]) expect(() => gridWalk(n,makeRng(1))).toThrow(RangeError)
})
