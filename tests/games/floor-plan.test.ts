import { describe, expect, it } from "vitest";
import { FLOOR_PLAN_LEVELS, createFloorPlanBoard, evaluateFloorPlan, type FloorPlanLevel } from "~/games/floor-plan";

// Witnesses live only in tests. A commission is a set of requirements, not a stencil.
const witnesses: Record<string, [string, Record<string, string>]> = {
  "corner-teahouse": ["TTTP/STTP/STPP/STTP", { T: "seating", P: "brew", S: "nook" }],
  "night-shift": ["BBLL/BBLL/HHLL/HHWW", { B: "bed", L: "living", H: "hall", W: "laundry" }],
  "print-studio": ["DDRSS/DDRSS/DWRSS/WWRRR/WWWEE", { D: "paper", R: "gallery", S: "wash", W: "press", E: "entry" }],
  "baking-class": ["PPBBS/PPBBS/TTBSS/TTBSS/TTDDD", { P: "pantry", B: "bench", S: "oven", T: "table", D: "pickup" }],
  "writers-house": ["AABBCC/AABBCC/AABCCC/EEBFFF/EEDFFF/EEDDDD", { A: "bed", B: "hall", C: "kitchen", D: "study", E: "living", F: "bath" }],
};
function witness(level: FloorPlanLevel, pattern?: string) {
  const [layout, key] = witnesses[level.id];
  return [...(pattern ?? layout).replaceAll("/", "")].map(letter => key[letter]);
}
const tea = FLOOR_PLAN_LEVELS[0];

describe("floor-plan commissions", () => {
  it("progresses from 4×4 to 6×6 through distinct commissions", () => {
    const sizes = FLOOR_PLAN_LEVELS.map(l => l.size);
    expect(sizes).toEqual([...sizes].sort((a, b) => a - b));
    expect(new Set(sizes)).toEqual(new Set([4, 5, 6]));
    expect(FLOOR_PLAN_LEVELS.length).toBeGreaterThanOrEqual(4);
    expect(new Set(FLOOR_PLAN_LEVELS.map(l => l.id)).size).toBe(sizes.length);
  });

  it.each(FLOOR_PLAN_LEVELS)("$title has coherent clues and at least one legal layout", level => {
    const { size, rooms } = level;
    const ids = new Set(rooms.map(r => r.id));
    expect(ids.size).toBe(rooms.length);
    expect(rooms.every(r => Number.isInteger(r.area) && r.area > 0)).toBe(true);
    expect(rooms.reduce((sum, r) => sum + r.area, 0)).toBe(size ** 2);
    expect(level.windows.length).toBeGreaterThan(0);
    expect(new Set(level.windows.map(w => `${w.cell}:${w.side}`)).size).toBe(level.windows.length);
    for (const { cell, side } of level.windows) {
      expect(cell).toBeGreaterThanOrEqual(0);
      expect(cell).toBeLessThan(size ** 2);
      expect(Number.isInteger(cell)).toBe(true);
      expect({ N: cell < size, E: cell % size === size - 1, S: cell >= size * (size - 1), W: cell % size === 0 }[side]).toBe(true);
    }
    for (const f of level.fixtures) {
      expect(ids.has(f.room) && Number.isInteger(f.cell) && f.cell >= 0 && f.cell < size ** 2 && !!f.label).toBe(true);
    }
    for (const [a, b] of [...level.mustShare, ...level.mustSeparate]) {
      expect(ids.has(a) && ids.has(b) && a !== b).toBe(true);
    }
    const layout = Object.freeze(witness(level));
    const result = evaluateFloorPlan(level, layout);
    expect(result.filled).toBe(size ** 2);
    expect(result.solved).toBe(true);
  });

  it("accepts a different, nonrectangular layout for the same client brief", () => {
    const other = witness(tea, "TTTP/STPP/STTP/STTP");
    expect(other).not.toEqual(witness(tea));
    expect(evaluateFloorPlan(tea, other).solved).toBe(true);
  });
});

describe("floor-plan live progress", () => {
  it("starts empty with independent boards; no fixture is implicitly assigned", () => {
    const empty = createFloorPlanBoard(tea);
    expect(empty).toEqual(Array(16).fill(null));
    empty[15] = "brew";
    const blank = evaluateFloorPlan(tea, createFloorPlanBoard(tea));
    expect(blank).toMatchObject({
      solved: false, validInput: true, filled: 0, fixturesOK: [false],
      mustShareOK: [false, false], mustSeparateOK: [true],
      rooms: { nook: { count: 0, areaOK: false, connected: false, windowOK: true } },
    });
    expect(evaluateFloorPlan(tea, empty)).toMatchObject({
      solved: false, validInput: true, filled: 1, fixturesOK: [true],
      rooms: { brew: { count: 1, areaOK: false, connected: true, windowOK: false } },
    });
  });

  it("requires a marked segment on the specified compass edge, not any perimeter or corner cell", () => {
    const level = { ...tea, windows: [{ cell: 3, side: "E" as const }, { cell: 1, side: "N" as const }] };
    const board = createFloorPlanBoard(level);
    board[3] = "seating"; // NE corner, but window faces east, not north
    board[0] = "seating"; // north wall without a window
    expect(evaluateFloorPlan(level, board).rooms.seating.windowOK).toBe(false);
    board[1] = "seating";
    expect(evaluateFloorPlan(level, board).rooms.seating.windowOK).toBe(true);
  });

  it("does not bridge room islands across a corner or a row boundary", () => {
    const board = createFloorPlanBoard(tea);
    for (const cell of [3, 4, 9]) board[cell] = "nook";
    expect(evaluateFloorPlan(tea, board).rooms.nook).toMatchObject({ areaOK: true, connected: false });
    board[3] = null;
    board[8] = "nook";
    expect(evaluateFloorPlan(tea, board).rooms.nook).toMatchObject({ count: 3, areaOK: true, connected: true });
  });

  it("treats diagonal or wrapped contact differently from sharing any length of wall", () => {
    const board = createFloorPlanBoard(tea);
    board[4] = "brew";
    board[3] = board[9] = "nook";
    board[1] = "seating";
    expect(evaluateFloorPlan(tea, board)).toMatchObject({ mustSeparateOK: [true], mustShareOK: [false, false] });
    board[5] = "nook";
    expect(evaluateFloorPlan(tea, board)).toMatchObject({ mustSeparateOK: [false], mustShareOK: [false, true] });
  });

  it("exposes live oversize and wrongly assigned fixtures on otherwise well-formed input", () => {
    const full = witness(tea);
    full[15] = "seating";
    expect(evaluateFloorPlan(tea, full)).toMatchObject({
      validInput: true, solved: false, filled: 16, fixturesOK: [false],
      rooms: { seating: { count: 9, areaOK: false }, brew: { count: 4, areaOK: false } },
    });
  });

  it("cannot win by satisfying just a subset of the posted rules", () => {
    const layout = witness(tea);
    // Each specification changes only a single satisfied requirement to an unsatisfied one.
    expect(evaluateFloorPlan({ ...tea, fixtures: [{ cell: 0, room: "brew", label: "茶爐" }] }, layout).solved).toBe(false);
    expect(evaluateFloorPlan({ ...tea, mustShare: [["brew", "nook"]] }, layout).solved).toBe(false);
    expect(evaluateFloorPlan({ ...tea, mustSeparate: [["seating", "brew"]] }, layout).solved).toBe(false);
    expect(evaluateFloorPlan({ ...tea, windows: [] }, layout).solved).toBe(false);
    const wrongAreas = [...layout];
    wrongAreas[0] = "nook";
    expect(evaluateFloorPlan(tea, wrongAreas)).toMatchObject({
      solved: false, filled: 16, fixturesOK: [true], mustShareOK: [true, true], mustSeparateOK: [true],
      rooms: { nook: { areaOK: false, connected: true }, seating: { areaOK: false, connected: true, windowOK: true } },
    });
    const islands = witness(tea, "STTP/TTTP/STPP/STTP");
    expect(evaluateFloorPlan(tea, islands)).toMatchObject({
      solved: false, filled: 16, fixturesOK: [true], mustShareOK: [true, true], mustSeparateOK: [true],
      rooms: { nook: { areaOK: true, connected: false } },
    });
  });

  it("rejects malformed boards rather than winning or throwing; counts only real assignments", () => {
    for (const bad of [undefined, null, {}, "seating", new Array(16), [], [...witness(tea), null], witness(tea).slice(1)]) {
      expect(evaluateFloorPlan(tea, bad)).toMatchObject({ solved: false, validInput: false });
    }
    const holes = Object.setPrototypeOf(new Array(16), witness(tea));
    expect(evaluateFloorPlan(tea, holes)).toMatchObject({ solved: false, validInput: false, filled: 0, fixturesOK: [false] });
    for (const badId of [undefined, "", "__proto__", "constructor", true, 42, {}]) {
      const bad: unknown[] = witness(tea);
      bad[0] = badId;
      expect(evaluateFloorPlan(tea, bad)).toMatchObject({ solved: false, validInput: false, filled: 15 });
    }
  });
});
