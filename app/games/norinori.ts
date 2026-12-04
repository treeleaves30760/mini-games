import { makeRng, type Rng } from '~/utils/rng';
import { gridWalk as randomPath, edgeNeighbors as neighbors } from '~/utils/gridWalk';

export type NorinoriMark = 'blank' | 'ink' | 'note';
export interface NorinoriPuzzle {
  size: number;
  /** Row-major region IDs, numbered from zero. Each region is edge-connected. */
  regions: number[];
  regionCount: number;
}

function candidate(n: number, rng: Rng) {
  const count = n * n;
  const adj = Array.from({ length: count }, (_, i) => neighbors(i, n));
  const edges = adj.flatMap((ns, i) => ns.filter(j => i < j).map(j => [i, j] as const));
  const witness: NorinoriMark[] = Array(count).fill('blank');
  const blocked = new Set<number>();
  const goal = rng.int(6, 8);
  let regionCount = 0;
  // Random greedy packing: reserve all side-neighbors of each placed domino.
  for (const [i, j] of rng.shuffle(edges)) {
    if (blocked.has(i) || blocked.has(j)) continue;
    witness[i] = witness[j] = 'ink';
    for (const k of [...adj[i]!, ...adj[j]!]) blocked.add(k);
    if (++regionCount === goal) break;
  }

  // Each consecutive path segment is connected. Cut between every second and
  // third ink cell, irrespective of which domino each half originally belonged to.
  const path = randomPath(n, rng);
  const inkAt = path.flatMap((cell, i) => witness[cell] === 'ink' ? [i] : []);
  const regions: number[] = Array(count);
  let start = 0;
  const sizes = [];
  for (let r = 0; r < regionCount; r++) {
    const end = r + 1 === regionCount ? count : rng.int(inkAt[2 * r + 1]! + 1, inkAt[2 * r + 2]!);
    for (let j = start; j < end; j++) regions[path[j]!] = r;
    sizes.push(end - start);
    start = end;
  }
  // Favor a two-cell foothold, moderate district sizes, and at least one pair
  // that crosses a boundary. Scoring selects boards; it is not a uniqueness test.
  const straddles = edges.some(([a, b]) => witness[a] === 'ink' && witness[b] === 'ink' && regions[a] !== regions[b]);
  const penalty = (sizes.includes(2) ? 0 : 8) + Math.max(0, Math.max(...sizes) - 9) + (straddles ? 0 : 5);
  return { puzzle: { size: n, regions, regionCount }, witness, penalty };
}

export function generateNorinori(seed: string) {
  const rng = makeRng(`norinori:${seed}`);
  let best = candidate(6, rng);
  for (let attempt = 1; attempt < 12 && best.penalty > 0; attempt++) {
    const next = candidate(6, rng);
    if (next.penalty < best.penalty) best = next;
  }
  return { puzzle: best.puzzle, witness: best.witness };
}

export function emptyNorinori(puzzle: NorinoriPuzzle): NorinoriMark[] {
  return Array(puzzle.regions.length).fill('blank');
}

/** Press an ink/note a second time to remove it; the eraser always clears. */
export function markNorinori(board: NorinoriMark[], cell: number, brush: NorinoriMark): NorinoriMark[] {
  if (!Number.isInteger(cell) || cell < 0 || cell >= board.length) return board;
  const next = board[cell] === brush ? 'blank' : brush;
  if (board[cell] === next) return board;
  const copy = board.slice();
  copy[cell] = next;
  return copy;
}

/** Checks the player's ink only, never the generated witness. A finite graph
 * whose vertices all have degree one consists entirely of disjoint pairs. */
export function evaluateNorinori(puzzle: NorinoriPuzzle, board: readonly NorinoriMark[]) {
  const counts: number[] = Array(puzzle.regionCount).fill(0);
  const degree = Array<number>(puzzle.regions.length).fill(0);
  let valid = board.length === puzzle.regions.length;
  let ink = 0, singles = 0, crowded = 0;
  puzzle.regions.forEach((r, i) => {
    if (board[i] !== 'ink') {
      if (board[i] !== 'blank' && board[i] !== 'note') valid = false;
      return;
    }
    counts[r] = counts[r]! + 1;
    ink++;
    degree[i] = neighbors(i, puzzle.size).filter(j => board[j] === 'ink').length;
    if (degree[i] === 0) singles++;
    if (degree[i]! > 1) crowded++;
  });
  const solved = valid && singles === 0 && crowded === 0 && counts.every(c => c === 2);
  return { solved, counts, ink, degree, singles, crowded };
}
