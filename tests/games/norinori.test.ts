import { describe, expect, it } from 'vitest';
import { emptyNorinori, evaluateNorinori, generateNorinori, markNorinori, type NorinoriPuzzle } from '~/games/norinori';

const p: NorinoriPuzzle = { size: 4, regions: Array.from({ length: 16 }, (_, i) => Math.floor(i / 4)), regionCount: 4 };
function inked(indices: number[]) {
  const marks = emptyNorinori(p);
  for (const i of indices) marks[i] = 'ink';
  return marks;
}
// Independent flood-fill, using coordinates rather than the engine's neighbor function.
function component(start: number, n: number, accepts: (i: number) => boolean) {
  const seen = new Set([start]);
  const stack = [start];
  while (stack.length) {
    const i = stack.pop()!, x = i % n, y = Math.floor(i / n);
    for (const [dx, dy] of [[-1, 0], [1, 0], [0, -1], [0, 1]]) {
      const u = x + dx, v = y + dy, j = v * n + u;
      if (u >= 0 && u < n && v >= 0 && v < n && !seen.has(j) && accepts(j)) { seen.add(j); stack.push(j); }
    }
  }
  return seen;
}

describe('seeded Domino Districts', () => {
  it('is reproducible without pooling rounds or mutating the returned data', () => {
    const a = generateNorinori('replay:1'), b = generateNorinori('replay:1');
    expect(a).toEqual(b);
    a.witness.fill('blank');
    expect(evaluateNorinori(b.puzzle, b.witness).solved).toBe(true);
    expect(generateNorinori('replay:2').puzzle.regions).not.toEqual(b.puzzle.regions);
  });
  it('produces connected region geometry with exactly two witness cells each and isolated dominoes', () => {
    const geometries = new Set<string>(), placements = new Set<string>();
    let crossingBoards = 0;
    for (let seed = 0; seed < 300; seed++) {
      const { puzzle, witness } = generateNorinori(`commission-${seed}`);
      const { size, regions, regionCount } = puzzle;
      expect(regions.length).toBe(size ** 2);
      expect(witness.length).toBe(size ** 2);
      expect(new Set(regions).size).toBe(regionCount);
      const normalized = new Map<number, number>();
      geometries.add(regions.map(r => { if (!normalized.has(r)) normalized.set(r, normalized.size); return normalized.get(r); }).join(','));
      placements.add(witness.map(m => +(m === 'ink')).join(''));
      for (let r = 0; r < regionCount; r++) {
        const cells = component(regions.indexOf(r), size, i => regions[i] === r);
        expect(cells.size).toBe(regions.filter(x => x === r).length);
        expect([...cells].filter(i => witness[i] === 'ink')).toHaveLength(2);
      }
      let crossing = false;
      witness.forEach((m, i) => {
        if (m !== 'ink') return;
        const pair = component(i, size, j => witness[j] === 'ink');
        expect(pair.size).toBe(2);
        if ([...pair].some(j => regions[i] !== regions[j])) crossing = true;
      });
      if (crossing) crossingBoards++;
      expect(evaluateNorinori(puzzle, witness).solved).toBe(true);
    }
    expect(geometries.size).toBeGreaterThan(290);
    expect(placements.size).toBeGreaterThan(290);
    expect(crossingBoards).toBeGreaterThan(200);
  });
});

describe('visible Norinori rules', () => {
  it('accepts two different valid layouts, including pairs across regions and corner contact', () => {
    for (const indices of [[0, 1, 6, 7, 8, 9, 14, 15], [0, 2, 4, 6, 9, 11, 13, 15]]) {
      const board = inked(indices).map(m => m === 'blank' ? 'note' : m);
      expect(evaluateNorinori(p, board)).toMatchObject({ solved: true, counts: [2, 2, 2, 2], singles: 0, crowded: 0 });
    }
  });
  it('does not wrap, pair corners, or accept triples/2×2 ink clusters', () => {
    expect(evaluateNorinori(p, inked([3, 4, 9]))).toMatchObject({ singles: 3, crowded: 0, solved: false });
    expect(evaluateNorinori(p, inked([1, 2, 3]))).toMatchObject({ singles: 0, crowded: 1, solved: false });
    expect(evaluateNorinori(p, inked([0, 1, 4, 5, 10, 11, 14, 15]))).toMatchObject({ counts: [2, 2, 2, 2], crowded: 8, solved: false });
  });
  it('rejects correct dominoes if a region quota is wrong, and rejects malformed board lengths/marks', () => {
    const board = inked([0, 1, 6, 7, 8, 9, 14, 15]);
    const wrong = { ...p, regions: p.regions.map((r, i) => i === 0 ? 1 : r) };
    expect(evaluateNorinori(wrong, board)).toMatchObject({ counts: [1, 3, 2, 2], crowded: 0, singles: 0, solved: false });
    expect(evaluateNorinori(p, [...board, 'blank']).solved).toBe(false);
    expect(evaluateNorinori(p, board.slice(0, -1)).solved).toBe(false);
    expect(evaluateNorinori(p, board.map((m, i) => i === 3 ? undefined! : m)).solved).toBe(false);
  });
});

describe('drawing and reset', () => {
  it('starts fresh, toggles marks, replaces notes, safely ignores unavailable cells and never edits snapshots', () => {
    const start = emptyNorinori(p);
    expect(evaluateNorinori(p, start)).toMatchObject({ ink: 0, solved: false });
    const note = markNorinori(start, 4, 'note');
    const ink = markNorinori(note, 4, 'ink');
    expect(note[4]).toBe('note');
    expect(ink[4]).toBe('ink');
    expect(start[4]).toBe('blank');
    expect(markNorinori(ink, 4, 'ink')).toEqual(start);
    expect(markNorinori(note, 4, 'note')).toEqual(start);
    expect(markNorinori(ink, 4, 'blank')).toEqual(start);
    for (const i of [-1, 16, .5]) expect(markNorinori(start, i, 'ink')).toBe(start);
    expect(markNorinori(start, 0, 'blank')).toBe(start);
    const reset = emptyNorinori(p);
    expect(reset).toEqual(start);
    expect(reset).not.toBe(start);
  });
});
