import { describe, expect, it } from 'vitest'
import { blankBoard, checkSight, deduce, generateSight, logicSolves, sightHint, visible, type Ink, type SightPuzzle } from '~/games/kuromasu'

describe('Kuromasu', () => {
  for (const size of [5,6] as const) {
    it(`${size}×${size}: actual rules accept the witness and forced moves recover it for successive rounds`, () => {
      const shapes = new Set<string>()
      for (let round = 1; round <= 100; round++) {
        const seed = `smoke:${round}`, { puzzle, answer } = generateSight(seed,size)
        expect(generateSight(seed,size).puzzle).toEqual(puzzle)
        shapes.add(puzzle.clues.join(','))
        // Check counts by scanning the entire horizontal/vertical segment instead of using engine rays.
        for (const [i, clue] of puzzle.clues.entries()) {
          if (!clue) continue
          expect(answer[i]).toBe('white')
          let count = 0
          for (let j = 0; j < answer.length; j++) {
            const start = Math.min(i,j), end = Math.max(i,j)
            const stride = Math.floor(i/size) === Math.floor(j/size) ? 1 : i%size === j%size ? size : 0
            if (!stride) continue
            let clear = true
            for (let k = start; k <= end; k += stride) if (answer[k] === 'black') clear = false
            if (clear) count++
          }
          expect(count).toBe(clue)
        }
        const marks = blankBoard(puzzle)
        expect(checkSight(puzzle,marks).won).toBe(false)
        for (let step = deduce(puzzle,marks); step; step = deduce(puzzle,marks)) {
          expect(marks[step.cell]).toBe('unknown'); expect(step.ink).toBe(answer[step.cell]); marks[step.cell] = step.ink
        }
        expect(marks).toEqual(answer); expect(checkSight(puzzle,marks).won).toBe(true)
        expect(sightHint(puzzle,answer,marks)).toBeNull()
        expect(checkSight(puzzle,marks.map((m,i) => puzzle.clues[i] || m === 'black' ? m : 'unknown')).won).toBe(true)
      }
      expect(shapes.size).toBeGreaterThan(95)
    })
  }
  it('an independent enumeration finds no alternative 5×5 shading', () => {
    for (let seed=0;seed<24;seed++) {
      const { puzzle } = generateSight(`oracle:${seed}`,5)
      const n = puzzle.size, rowMasks = Array.from({length:n}, (_,r) => {
        const fixed = puzzle.clues.slice(r*n,(r+1)*n).reduce((m,v,c) => v ? m | 1<<c : m, 0)
        return Array.from({length:1<<n}, (_,m) => m).filter(m => !(m & fixed) && !(m & (m<<1)))
      })
      let answers = 0
      function count(rows: number[]) {
        if (rows.length < n) {
          for (const m of rowMasks[rows.length]!) if (!(m & (rows.at(-1) ?? 0))) count([...rows,m])
          return
        }
        // Count even disconnected candidates: this oracle needs only the
        // numbers and no-touch rule, not the production deduction implementation.
        for (let i=0;i<n*n;i++) {
          if (!puzzle.clues[i]) continue
          const x=i%n, y=Math.floor(i/n)
          let visible=1
          for (const [dx,dy] of [[0,-1],[0,1],[-1,0],[1,0]] as const) {
            for (let r=y+dy,c=x+dx;r>=0 && c>=0 && r<n && c<n && !(rows[r]! & (1<<c));r+=dy,c+=dx) visible++
          }
          if (visible !== puzzle.clues[i]) return
        }
        answers++
      }
      count([]); expect(answers).toBe(1)
    }
  })
  it('blocks sight, isolates white islands and detects shared black edges, not diagonal contact', () => {
    const p: SightPuzzle = {size:5, clues: Array(25).fill(0)}; p.clues[0] = 4
    const b: Ink[] = Array(25).fill('unknown'); b[2] = 'black'; b[15] = 'black'
    expect(visible(5,b,0).sort((a,b)=>a-b)).toEqual([0,1,5,10]); expect(checkSight(p,b).won).toBe(true)
    b[1]='black'; expect(checkSight(p,b).touching).toEqual(new Set([1,2])); b[2]='unknown'; b[5]='black'
    expect(checkSight(p,b)).toMatchObject({won:false,joined:false,touching:new Set()})
    expect(checkSight(p,Array(25).fill('black')).won).toBe(false)
    expect(logicSolves({size:5, clues:Array(25).fill(0)})).toBe(false)
  })
  it('asks for a mistaken mark to be cleared before offering a forced next step', () => {
    const { puzzle, answer } = generateSight('hint',5), marks = blankBoard(puzzle)
    const i = answer.indexOf('black'); marks[i] = 'white'
    expect(sightHint(puzzle,answer,marks)).toMatchObject({cell:i,ink:'unknown'})
    marks[i] = 'unknown'; expect(sightHint(puzzle,answer,marks)).toEqual(deduce(puzzle,marks))
  })
})
