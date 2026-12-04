/** 格局設計師 — each row-major cell is 1 m². North is the top of the board.
 * The commissions below are specifications, not stored answer layouts. */
export type WindowSide = "N" | "E" | "S" | "W";
export type RoomPair = [string, string];
export type FloorPlanBoard = (string | null)[];

export interface FloorPlanRoom {
  id: string;
  name: string;
  area: number;
  /** Occupy a cell with at least one marked window on this side. */
  window?: WindowSide;
}
export interface FloorPlanLevel {
  id: string;
  title: string;
  brief: string;
  size: number;
  rooms: FloorPlanRoom[];
  windows: { cell: number; side: WindowSide }[];
  fixtures: { cell: number; room: string; label: string }[];
  mustShare: RoomPair[];
  mustSeparate: RoomPair[];
}

export const FLOOR_PLAN_LEVELS: FloorPlanLevel[] = [
  {
    id: "corner-teahouse", title: "街角茶屋", size: 4,
    brief: "茶師想在北窗旁招呼客人；備茶的聲響不要打擾一旁的閱讀角。",
    rooms: [
      { id: "seating", name: "客席", area: 8, window: "N" },
      { id: "brew", name: "備茶間", area: 5, window: "E" },
      { id: "nook", name: "閱讀角", area: 3 },
    ],
    windows: [{ cell: 1, side: "N" }, { cell: 11, side: "E" }],
    fixtures: [{ cell: 15, room: "brew", label: "茶爐" }],
    mustShare: [["seating", "brew"], ["seating", "nook"]],
    mustSeparate: [["brew", "nook"]],
  },
  {
    id: "night-shift", title: "夜班人的家", size: 4,
    brief: "屋主常在白天補眠，希望西窗留給臥室。回家先從玄關進洗衣間，不要讓洗衣機貼著床頭牆。",
    rooms: [
      { id: "bed", name: "臥室", area: 4, window: "W" },
      { id: "living", name: "起居室", area: 6, window: "E" },
      { id: "hall", name: "玄關", area: 4 },
      { id: "laundry", name: "洗衣間", area: 2 },
    ],
    windows: [{ cell: 4, side: "W" }, { cell: 7, side: "E" }, { cell: 14, side: "S" }],
    fixtures: [{ cell: 12, room: "hall", label: "入戶門" }, { cell: 15, room: "laundry", label: "洗衣機" }],
    mustShare: [["hall", "laundry"], ["hall", "living"], ["bed", "living"]],
    mustSeparate: [["bed", "laundry"]],
  },
  {
    id: "print-studio", title: "版畫家的展間", size: 5,
    brief: "版畫家把舊店面改成工作室。客人從入口走進展間；沖版的水槽要離紙庫遠一點。",
    rooms: [
      { id: "paper", name: "紙庫", area: 5 },
      { id: "gallery", name: "展間", area: 6, window: "N" },
      { id: "wash", name: "沖版間", area: 6, window: "E" },
      { id: "press", name: "壓印室", area: 6, window: "S" },
      { id: "entry", name: "入口", area: 2 },
    ],
    windows: [{ cell: 2, side: "N" }, { cell: 9, side: "E" }, { cell: 19, side: "E" }, { cell: 21, side: "S" }],
    fixtures: [{ cell: 8, room: "wash", label: "水槽" }, { cell: 23, room: "entry", label: "店門" }],
    mustShare: [["entry", "gallery"], ["paper", "press"], ["press", "gallery"]],
    mustSeparate: [["paper", "wash"], ["entry", "wash"]],
  },
  {
    id: "baking-class", title: "巷口烘焙課", size: 5,
    brief: "老師在工作檯示範，再把麵包送進爐房。試吃區要能看到西窗，但不能和熱烤爐共牆。",
    rooms: [
      { id: "pantry", name: "材料庫", area: 4 },
      { id: "bench", name: "示範間", area: 6, window: "N" },
      { id: "oven", name: "爐房", area: 6, window: "E" },
      { id: "table", name: "試吃區", area: 6, window: "W" },
      { id: "pickup", name: "取貨間", area: 3 },
    ],
    windows: [{ cell: 2, side: "N" }, { cell: 4, side: "N" }, { cell: 14, side: "E" }, { cell: 15, side: "W" }],
    fixtures: [{ cell: 0, room: "pantry", label: "麵粉櫃" }, { cell: 13, room: "oven", label: "烤爐" }, { cell: 24, room: "pickup", label: "取貨門" }],
    mustShare: [["bench", "pantry"], ["bench", "oven"], ["bench", "table"], ["pickup", "table"]],
    mustSeparate: [["table", "oven"], ["pantry", "pickup"]],
  },
  {
    id: "writers-house", title: "渡口作家宅", size: 6,
    brief: "屋主想在南窗下寫作，書房要與門廳相鄰。廚房與浴室共用管線牆，但別讓浴室貼著臥室。",
    rooms: [
      { id: "bed", name: "臥室", area: 6, window: "N" },
      { id: "hall", name: "門廳", area: 6 },
      { id: "kitchen", name: "廚房", area: 7, window: "N" },
      { id: "bath", name: "浴室", area: 6, window: "E" },
      { id: "study", name: "書房", area: 5, window: "S" },
      { id: "living", name: "客廳", area: 6, window: "W" },
    ],
    windows: [{ cell: 1, side: "N" }, { cell: 5, side: "N" }, { cell: 5, side: "E" }, { cell: 29, side: "E" }, { cell: 33, side: "S" }, { cell: 24, side: "W" }],
    fixtures: [{ cell: 2, room: "hall", label: "大門" }, { cell: 10, room: "kitchen", label: "爐灶" }, { cell: 22, room: "bath", label: "浴缸" }],
    mustShare: [["hall", "study"], ["hall", "bed"], ["hall", "living"], ["hall", "kitchen"], ["kitchen", "bath"]],
    mustSeparate: [["bed", "bath"], ["living", "bath"], ["bed", "study"]],
  },
];

export function createFloorPlanBoard(level: FloorPlanLevel): FloorPlanBoard {
  return Array(level.size * level.size).fill(null);
}

export interface RoomProgress {
  count: number;
  areaOK: boolean;
  connected: boolean;
  windowOK: boolean;
}

export interface FloorPlanProgress {
  solved: boolean;
  filled: number;
  /** False for malformed input, not for an unfinished or constraint-breaking layout. */
  validInput: boolean;
  rooms: Record<string, RoomProgress>;
  fixturesOK: boolean[];
  mustShareOK: boolean[];
  mustSeparateOK: boolean[];
}

function neighbors(cell: number, size: number): number[] {
  const result: number[] = [];
  if (cell >= size) result.push(cell - size);
  if (cell % size < size - 1) result.push(cell + 1);
  if (cell < size * (size - 1)) result.push(cell + size);
  if (cell % size > 0) result.push(cell - 1);
  return result;
}

/** Reports the current state of each *visible* rule, including on partial boards.
 * Null means unassigned. Unknown room IDs, holes and wrong lengths cannot win.
 * Adjacent means sharing an edge, never a corner or a wrap across two rows. */
export function evaluateFloorPlan(level: FloorPlanLevel, board: unknown): FloorPlanProgress {
  const { size } = level;
  const cells = Array.isArray(board) ? board : [];
  const groups = new Map(level.rooms.map(room => [room.id, new Set<number>()]));
  let validInput = cells.length === size * size;
  let filled = 0;
  for (let i = 0; i < size * size; i++) {
    const id = Object.hasOwn(cells, i) ? cells[i] : undefined;
    if (id === null) continue;
    const group = groups.get(id);
    if (!group) { validInput = false; continue; }
    group.add(i);
    filled++;
  }

  const rooms: Record<string, RoomProgress> = Object.create(null);
  for (const room of level.rooms) {
    const group = groups.get(room.id)!;
    const remaining = new Set(group);
    const stack = group.size ? [group.values().next().value!] : [];
    while (stack.length) {
      const cell = stack.pop()!;
      if (remaining.delete(cell)) stack.push(...neighbors(cell, size));
    }
    rooms[room.id] = {
      count: group.size,
      areaOK: group.size === room.area,
      connected: group.size > 0 && remaining.size === 0,
      windowOK: !room.window || level.windows.some(w => w.side === room.window && group.has(w.cell)),
    };
  }

  const adjacent = ([a, b]: RoomPair) => {
    for (const cell of groups.get(a)!) {
      if (neighbors(cell, size).some(i => groups.get(b)!.has(i))) return true;
    }
    return false;
  };
  const fixturesOK = level.fixtures.map(f => groups.get(f.room)!.has(f.cell));
  const mustShareOK = level.mustShare.map(adjacent);
  const mustSeparateOK = level.mustSeparate.map(pair => !adjacent(pair));
  const solved = validInput && filled === size * size
    && Object.values(rooms).every(room => room.areaOK && room.connected && room.windowOK)
    && fixturesOK.every(Boolean) && mustShareOK.every(Boolean) && mustSeparateOK.every(Boolean);
  return { solved, filled, validInput, rooms, fixturesOK, mustShareOK, mustSeparateOK };
}
