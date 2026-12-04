/** Endless commissions: construct a connected partition, then commission a *set
 * of constraints* it satisfies. The construction isn't used to judge a drawing. */
import { makeRng, type Rng } from '~/utils/rng';
import { gridWalk, edgeNeighbors } from '~/utils/gridWalk';
import type { FloorPlanLevel, FloorPlanRoom, RoomPair, WindowSide } from './floor-plan';

// Text/fixtures describe occupations, not layouts. A theme can inhabit any partition.
const clients = [
  { title: '陶藝工坊', names: ['成形間', '窯房', '釉料室', '展廳', '教室', '包裝間'], fittings: ['拉坯機', '電窯', '釉料架', '展櫃', '示範桌', '包裝檯'] },
  { title: '家庭旅店', names: ['客房', '廚房', '餐廳', '浴室', '書房', '會客室'], fittings: ['床架', '爐灶', '餐桌', '浴缸', '書架', '沙發'] },
  { title: '花藝教室', names: ['溫室', '備料間', '花藝室', '展間', '茶室', '剪枝間'], fittings: ['育苗架', '水槽', '工作桌', '展示架', '茶爐', '工具櫃'] },
  { title: '社區書屋', names: ['閱覽室', '典藏室', '修書室', '講堂', '借閱室', '編輯室'], fittings: ['閱覽桌', '書櫃', '壓書機', '講臺', '借閱臺', '校稿桌'] },
];
const locations = ['港邊', '山麓', '石橋旁', '街角', '榕樹下', '小丘上'];
const compass: Record<WindowSide, string> = { N: '北', E: '東', S: '南', W: '西' };

/** Cut a randomized Hamiltonian walk into variable-area rooms. Each section is
 * connected by construction; no solver, retries or fallback templates needed. */
function partition(n: number, count: number, rng: Rng): number[][] {
  const total = n * n;
  const path = gridWalk(n, rng);

  const minimum = Math.max(2, Math.floor(total / count) - 2);
  const areas = Array<number>(count).fill(minimum);
  const slots = rng.shuffle(areas.flatMap((_, i) => Array<number>(5).fill(i)));
  for (const i of slots.slice(0, total - minimum * count)) areas[i]!++;
  let cursor = 0;
  return areas.map(length => { const start = cursor; cursor += length; return path.slice(start, cursor); });
}

export function generateFloorPlan(seed: string): { level: FloorPlanLevel; witness: string[] } {
  const rng = makeRng(`floor-plan:v1:${seed}`);
  const size = rng.int(4, 6);
  // Five or more regions ensure at least one non-neighbour pair in a planar subdivision.
  const count = size === 4 ? 5 : rng.int(5, 6);
  const regions = partition(size, count, rng);
  const client = rng.pick(clients);
  const jobs = rng.shuffle(client.names.map((_, i) => i)).slice(0, count);
  const rooms: FloorPlanRoom[] = regions.map((cells, i) => ({ id: `r${i}`, name: client.names[jobs[i]!]!, area: cells.length }));
  const witness = new Array<string>(size * size);
  regions.forEach((cells, i) => cells.forEach(cell => { witness[cell] = rooms[i]!.id; }));

  // Sample actual exterior segments; favour different orientations when possible.
  const perimeter: FloorPlanLevel['windows'] = [];
  for (let i = 0; i < size; i++) perimeter.push(
    { cell: i, side: 'N' }, { cell: i * size + size - 1, side: 'E' },
    { cell: size * (size - 1) + i, side: 'S' }, { cell: i * size, side: 'W' },
  );
  rng.shuffle(perimeter);
  const windows: FloorPlanLevel['windows'] = [];
  const usedSides = new Set<WindowSide>();
  for (const room of rng.shuffle([...rooms])) {
    const options = perimeter.filter(w => witness[w.cell] === room.id);
    if (!options.length) continue;
    const chosen = options.find(w => !usedSides.has(w.side)) ?? options[0]!;
    room.window = chosen.side;
    windows.push(chosen);
    usedSides.add(chosen.side);
    if (windows.length === count - 2) break;
  }
  // Not every segment needs to be used: placement is about orientation and area,
  // not matching every visible window to a single prescribed occupant.
  windows.push(...perimeter.filter(w => !windows.includes(w)).slice(0, 2));

  const fixtures = rng.shuffle(regions.map((_, i) => i)).slice(0, rng.int(2, 3)).map(i => ({
    cell: rng.pick(regions[i]!), room: rooms[i]!.id, label: client.fittings[jobs[i]!]!,
  }));
  const touching: RoomPair[] = [], apart: RoomPair[] = [];
  for (let a = 0; a < count; a++) for (let b = a + 1; b < count; b++) {
    const pair: RoomPair = [rooms[a]!.id, rooms[b]!.id];
    const neighbours = regions[a]!.some(cell => edgeNeighbors(cell, size).some(i => witness[i] === pair[1]));
    (neighbours ? touching : apart).push(pair);
  }
  const mustShare = rng.shuffle(touching).slice(0, rng.int(2, count - 1));
  const mustSeparate = rng.shuffle(apart).slice(0, rng.int(1, 2));
  const light = rooms.find(r => r.window)!;
  const [a, b] = mustShare[0]!;
  const roomName = (id: string) => rooms.find(r => r.id === id)!.name;
  const level: FloorPlanLevel = {
    id: `random:${seed}`, title: `${rng.pick(locations)}的${client.title}`, size,
    brief: `委託人想把${compass[light.window!]}向的窗留給${light.name}，並讓${roomName(a)}與${roomName(b)}共牆。其餘要求列在核對表；格局由你決定。`,
    // Don't reveal the walk order through the palette.
    rooms: rng.shuffle(rooms), windows, fixtures, mustShare, mustSeparate,
  };
  return { level, witness };
}
