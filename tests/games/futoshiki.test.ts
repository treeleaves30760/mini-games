import { describe, expect, it } from 'vitest';
import { conflicts, countSolutions, generatePuzzle, isSolved, type Clues, type Size } from '../../app/games/futoshiki';

// Independent oracle: place individual digits (not prefiltered row permutations)
// and reject violated clues immediately. No access to the answer.
function enumerate({ size: n, edges, givens }: Clues): number[][] {
  const board = Array<number>(n * n).fill(0);
  const answers: number[][] = [];
  function visit(i: number) {
    if (i === board.length) { answers.push(board.slice()); return; }
    for (let d = 1; d <= n; d++) {
      if (givens[i] && givens[i] !== d) continue;
      let blocked = false;
      for (let j = 0; j < n; j++) {
        if (board[i - (i % n) + j] === d || board[i % n + j * n] === d) blocked = true;
      }
      if (blocked) continue;
      board[i] = d;
      if (!edges.some(({ smaller, larger }) => board[smaller] && board[larger] && board[smaller] >= board[larger])) visit(i + 1);
      board[i] = 0;
      if (answers.length >= 2) return;
    }
  }
  visit(0);
  return answers;
}

describe.each<Size>([4, 5])('seeded Futoshiki of order %i', (n) => {
  it('makes replayable, varied puzzles, each with a single independently verified answer', () => {
    const signatures = new Set<string>();
    const solutions = new Set<string>();
    for (let i = 0; i < 40; i++) {
      const seed = `分享:${i + 1}`;
      const p = generatePuzzle(seed, n);
      expect(generatePuzzle(seed, n)).toEqual(p);
      expect(enumerate(p)).toEqual([p.solution]);
      expect(countSolutions(p)).toBe(1);
      expect(isSolved(p, p.solution)).toBe(true);
      expect(isSolved(p, p.givens)).toBe(false);
      expect(p.givens.filter(Boolean).length).toBeGreaterThanOrEqual(2);
      expect(p.givens.filter(Boolean).length).toBeLessThanOrEqual(n);
      const axes = new Set<number>();
      for (const { smaller, larger } of p.edges) {
        const diff = Math.abs(smaller - larger);
        axes.add(diff);
        expect(p.solution[smaller]).toBeLessThan(p.solution[larger]);
        if (diff === 1) expect(Math.floor(smaller / n)).toBe(Math.floor(larger / n));
      }
      expect(axes).toEqual(new Set([1, n]));
      expect(p.edges.length).toBeLessThan(2 * n * (n - 1));
      signatures.add(JSON.stringify([p.givens, p.edges]));
      solutions.add(p.solution.join(''));
    }
    expect(signatures.size).toBe(40);
    expect(solutions.size).toBeGreaterThan(30);
  });

  it('returns a deterministic, sparse, unique fallback even with no removal probes', () => {
    const p = generatePuzzle('budget', n, 0);
    expect(generatePuzzle('budget', n, 0)).toEqual(p);
    expect(p.givens.filter(Boolean)).toHaveLength(n);
    expect(enumerate(p)).toEqual([p.solution]);
    expect(countSolutions(p)).toBe(1);
  });
});

it('distinguishes ambiguity, contradiction and an inconclusive search', () => {
  const p: Clues = { size: 4, givens: Array(16).fill(0), edges: [] };
  expect(countSolutions(p)).toBe(2);
  expect(countSolutions(p, 3)).toBeNull();
  p.givens[0] = p.givens[1] = 1;
  expect(countSolutions(p)).toBe(0);
});

it('marks duplicate peers, wrong givens, invalid digits and both ends of a violated inequality', () => {
  const p: Clues = { size: 4, givens: Array(16).fill(0), edges: [{ smaller: 0, larger: 4 }, { smaller: 11, larger: 10 }] };
  p.givens[15] = 2;
  const a = p.givens.slice();
  expect(conflicts(p, a).size).toBe(0);
  a[0] = a[3] = a[12] = 3;
  expect(conflicts(p, a)).toEqual(new Set([0, 3, 12]));
  a[4] = 1; a[11] = 4; a[10] = 2; a[15] = 0;
  expect(conflicts(p, a)).toEqual(new Set([0, 3, 4, 10, 11, 12, 15]));
  for (const d of [-1, 5, 1.5]) { a[5] = d; expect(conflicts(p, a).has(5)).toBe(true); }
  expect(isSolved(p, [])).toBe(false);
});

it('generates a batch of full-size puzzles within a conservative wall-time bound', () => {
  const start = performance.now();
  for (let i = 0; i < 32; i++) generatePuzzle(`runtime:${i}`, 5);
  expect(performance.now() - start).toBeLessThan(5000);
});
