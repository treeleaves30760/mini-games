import { describe, expect, it } from 'vitest'
import { crossedCells } from '~/composables/useGridStroke'

const cells = Array.from({length:9}, (_,index) => {
  const left = (index % 3)*22, top = Math.floor(index/3)*22
  return {index, left, top, right:left+20, bottom:top+20}
})
const p = (x:number, y:number) => ({x,y})

describe('swipe hit testing', () => {
  it('includes skipped samples in pointer travel order', () => {
    expect(crossedCells(p(10,10),p(65,10),cells)).toEqual([0,1,2])
    expect(crossedCells(p(54,10),p(-6,10),cells)).toEqual([2,1,0])
    expect(crossedCells(p(32,54),p(32,10),cells)).toEqual([7,4,1])
  })
  it('only touches real interiors, not inequality gutters or diagonal corners', () => {
    expect(crossedCells(p(21,0),p(21,60),cells)).toEqual([])
    expect(crossedCells(p(10,10),p(54,54),cells)).toEqual([0,4,8])
    expect(crossedCells(p(10,10),p(10,10),cells)).toEqual([0])
    const tight = cells.map(c => ({...c, right:c.left+22, bottom:c.top+22}))
    expect(crossedCells(p(10,10),p(54,54),tight)).toEqual([0,4,8])
  })
})
