import { makeRng, type Rng } from '../utils/rng';

export type Size = 4 | 5;
// Row-major cell indices. The direction never depends on drawing conventions.
export interface Inequality { smaller: number; larger: number }
export interface Clues { size: Size; givens: number[]; edges: Inequality[] }
export interface Puzzle extends Clues { solution: number[] }

function permutations(n: Size): number[][] {
  let rows: number[][] = [[]];
  for (let d = 1; d <= n; d++) {
    const next: number[][] = [];
    for (const row of rows) {
      for (let at = 0; at < d; at++) next.push([...row.slice(0, at), d, ...row.slice(at)]);
    }
    rows = next;
  }
  return rows;
}

// Every Latin rectangle can be extended by another row (the available
// digit/column graph is regular, hence admits a perfect matching). No retries.
function latin(n: Size, rows: number[][], rng: Rng): number[] {
  const used = Array<number>(n).fill(0);
  const grid: number[] = [];
  for (let r = 0; r < n; r++) {
    const row = rng.pick(rows.filter(row => row.every((d, c) => !(used[c] & (1 << d)))));
    row.forEach((d, c) => { used[c] |= 1 << d; });
    grid.push(...row);
  }
  return grid;
}

function neighbors(solution: number[], n: Size): Inequality[] {
  const edges: Inequality[] = [];
  function link(a: number, b: number) {
    edges.push(solution[a] < solution[b] ? { smaller: a, larger: b } : { smaller: b, larger: a });
  }
  for (let i = 0; i < n * n; i++) {
    if (i % n < n - 1) link(i, i + 1);
    if (i + n < n * n) link(i, i + n);
  }
  return edges;
}

// 2 means at least two. null is inconclusive, NEVER accepted as a proof.
// Pre-filter <= 5! permutations per row, then charge even rejected probes
// against the fixed budget; stop as soon as the second solution is found.
function count({ size: n, givens, edges }: Clues, rows: number[][], budget: number): 0 | 1 | 2 | null {
  const across = Array.from({ length: n }, () => [] as Inequality[]);
  const down = Array.from({ length: n }, () => [] as Inequality[]);
  for (const edge of edges) {
    const r = Math.floor(Math.max(edge.smaller, edge.larger) / n);
    (Math.abs(edge.smaller - edge.larger) === 1 ? across : down)[r].push(edge);
  }
  const options = across.map((horizontal, r) => rows.filter(row =>
    row.every((d, c) => !givens[r * n + c] || givens[r * n + c] === d) &&
    horizontal.every(e => row[e.smaller % n] < row[e.larger % n])));
  const used = Array<number>(n).fill(0);
  let found = 0;
  function visit(r: number, previous: number[]) {
    if (r === n) { found++; return; }
    for (const row of options[r]) {
      if (--budget < 0) return;
      if (row.some((d, c) => used[c] & (1 << d))) continue;
      if (down[r].some(({ smaller, larger }) => {
        const c = smaller % n;
        return smaller < larger ? previous[c] >= row[c] : row[c] >= previous[c];
      })) continue;
      row.forEach((d, c) => { used[c] |= 1 << d; });
      visit(r + 1, row);
      row.forEach((d, c) => { used[c] ^= 1 << d; });
      if (found >= 2 || budget < 0) return;
    }
  }
  visit(0, []);
  return budget < 0 ? null : found as 0 | 1 | 2;
}

const PROBE_LIMIT = 12_000;
export function countSolutions(puzzle: Clues, budget = PROBE_LIMIT) {
  return count(puzzle, permutations(puzzle.size), budget);
}

/** An optional smaller removal budget trades clue sparsity for speed. */
export function generatePuzzle(seed: string, size: Size, probeLimit = PROBE_LIMIT): Puzzle {
  const budget = Math.min(PROBE_LIMIT, probeLimit);
  const rng = makeRng(`futoshiki:${size}:${seed}`);
  const rows = permutations(size);
  let solution = latin(size, rows, rng);
  let givens = solution.slice();
  let edges = neighbors(solution, size);
  const target = size - 2;
  const unique = () => count({ size, givens, edges }, rows, budget) === 1;
  function removeGivens() {
    let left = givens.filter(Boolean).length;
    for (const i of rng.shuffle(givens.map((_, i) => i))) {
      if (!givens[i] || left <= target) continue;
      givens[i] = 0;
      if (unique()) left--;
      else givens[i] = solution[i]; // Includes budget exhaustion.
    }
    return left;
  }
  if (removeGivens() > size) {
    // Deterministic sparse fallback, still seed-built. In a rotated ascending
    // row starting at k, its first n-k+1 increasing values MUST be k..n;
    // the increasing suffix gets the remaining 1..k-1. One given per row
    // thus suffices even before pruning. This never needs a generation retry.
    solution = rng.shuffle(Array.from({ length: size }, (_, i) => i)).flatMap(k =>
      Array.from({ length: size }, (_, c) => (k + c) % size + 1));
    givens = solution.map((d, i) => i % size === 0 ? d : 0);
    edges = neighbors(solution, size);
    removeGivens();
  }
  const horizontal = (e: Inequality) => Math.abs(e.smaller - e.larger) === 1;
  for (const e of rng.shuffle(edges.slice())) {
    if (!edges.some(other => other !== e && horizontal(other) === horizontal(e))) continue;
    const before = edges;
    edges = edges.filter(other => other !== e);
    if (!unique()) edges = before;
  }
  return { size, solution, givens, edges };
}

/** Mark both ends of a broken clue and all participants in a duplicate. */
export function conflicts({ size, edges, givens }: Clues, cells: number[]): Set<number> {
  const bad = new Set<number>();
  for (let i = 0; i < cells.length; i++) {
    const d = cells[i];
    if ((givens[i] && givens[i] !== d) || !Number.isInteger(d) || d < 0 || d > size) bad.add(i);
    if (!d) continue;
    for (let j = 0; j < i; j++) {
      if (cells[j] === d && (i % size === j % size || Math.floor(i / size) === Math.floor(j / size))) {
        bad.add(i); bad.add(j);
      }
    }
  }
  for (const { smaller, larger } of edges) {
    if (cells[smaller] && cells[larger] && cells[smaller] >= cells[larger]) {
      bad.add(smaller); bad.add(larger);
    }
  }
  return bad;
}

export function isSolved(p: Clues, cells: number[]): boolean {
  return cells.length === p.size ** 2 && cells.every(Boolean) && conflicts(p, cells).size === 0;
}
