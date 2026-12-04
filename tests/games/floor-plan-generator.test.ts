import { describe, expect, it } from 'vitest';
import { createFloorPlanBoard, evaluateFloorPlan } from '~/games/floor-plan';
import { generateFloorPlan } from '~/games/floor-plan-generator';

/** Geometry fingerprint invariant under renaming rooms and all eight symmetries
 * of the square. Distinct fingerprints cannot come from rotating a template. */
function fingerprint(witness: string[], n: number) {
  const variants: string[] = [];
  for (let mirror = 0; mirror <= 1; mirror++) for (let rot = 0; rot < 4; rot++) {
    const names = new Map<string, number>();
    variants.push(witness.map((_, i) => {
      let y = Math.floor(i / n), x = mirror ? n - 1 - i % n : i % n;
      for (let j = 0; j < rot; j++) [x, y] = [n - 1 - y, x];
      const room = witness[y * n + x]!;
      if (!names.has(room)) names.set(room, names.size);
      return names.get(room);
    }).join(''));
  }
  return variants.sort()[0]!;
}

describe('endless floor-plan commissions', () => {
  it('replays the whole commission and its witness from the exact round key', () => {
    for (const seed of ['', '冬日渡口:1', '冬日渡口:2', 'other:1500']) {
      const first = generateFloorPlan(seed);
      const second = generateFloorPlan(seed);
      expect(second).toEqual(first);
      first.witness.fill('oops');
      first.level.rooms.length = 0;
      expect(generateFloorPlan(seed)).toEqual(second);
    }
  });

  it('constructs playable, non-template partitions with coherent clues across 360 rounds', () => {
    const sizes = new Set<number>(), shapes = new Set<string>(), directions = new Set<string>();
    for (let stream = 0; stream < 12; stream++) for (let round = 1; round <= 30; round++) {
      const seed = `house-${stream}:${round}`;
      const { level: l, witness } = generateFloorPlan(seed);
      sizes.add(l.size); shapes.add(fingerprint(witness, l.size));
      expect(evaluateFloorPlan(l, witness).solved, seed).toBe(true);
      expect(evaluateFloorPlan(l, createFloorPlanBoard(l)).solved).toBe(false);
      expect(l.rooms.length).toBeGreaterThanOrEqual(5);
      expect(l.rooms.every(r => r.area >= 2 && r.area <= 10)).toBe(true);
      expect(new Set(l.rooms.map(r => r.name)).size).toBe(l.rooms.length);
      expect(l.rooms.filter(r => r.window).length).toBeGreaterThanOrEqual(2);
      expect(l.fixtures.length).toBeGreaterThanOrEqual(2);
      expect(new Set(l.fixtures.map(f => f.cell)).size).toBe(l.fixtures.length);
      expect(l.mustShare.length).toBeGreaterThanOrEqual(2);
      expect(l.mustSeparate.length).toBeGreaterThanOrEqual(1);
      expect(new Set(l.windows.map(w => `${w.cell}/${w.side}`)).size).toBe(l.windows.length);
      for (const w of l.windows) {
        directions.add(w.side);
        expect({ N: w.cell < l.size, S: w.cell >= l.size * (l.size - 1), E: w.cell % l.size === l.size - 1, W: w.cell % l.size === 0 }[w.side]).toBe(true);
      }
    }
    expect(sizes).toEqual(new Set([4, 5, 6]));
    expect(directions).toEqual(new Set(['N', 'E', 'S', 'W']));
    expect(shapes.size).toBeGreaterThan(320);
  });

  it('grades generated briefs by the public constraints rather than the construction witness', () => {
    let alternate = false;
    for (let round = 1; round <= 12 && !alternate; round++) {
      const { level, witness } = generateFloorPlan(`alternatives:${round}`);
      for (let a = 0; a < witness.length && !alternate; a++) for (let b = 0; b < a && !alternate; b++) {
        if (witness[a] === witness[b]) continue;
        const board = witness.slice();
        [board[a], board[b]] = [board[b]!, board[a]!];
        alternate = evaluateFloorPlan(level, board).solved;
      }
    }
    expect(alternate).toBe(true);
  });
});
