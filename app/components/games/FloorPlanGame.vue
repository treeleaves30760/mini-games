<script setup lang="ts">
import {
  FLOOR_PLAN_LEVELS as levels, createFloorPlanBoard, evaluateFloorPlan,
  type FloorPlanBoard as Board, type WindowSide as Side,
} from '~/games/floor-plan';
import { generateFloorPlan } from '~/games/floor-plan-generator';
import { edgeNeighbors } from '~/utils/gridWalk';

const direction: Record<Side, string> = { N: '北', E: '東', S: '南', W: '西' };
const washes = ['#e8cfac', '#bedad2', '#c6d6ea', '#e7c6c4', '#d8d1e7', '#d4dfb8', '#e4dbaf'];
type Mode = 'curated' | 'random';
const mode = ref<Mode>('curated');
const levelIndex = ref(0);
const { seed, round, ready, next: advanceRound } = useEndlessRound();
const randomLevel = computed(() => generateFloorPlan(seed.value).level);
const level = computed(() => mode.value === 'random' ? randomLevel.value : levels[levelIndex.value]!);
const size = computed(() => level.value.size);
const requirements = ref<HTMLDialogElement>();
const requirementsButton = ref<HTMLButtonElement>();
const requirementsHeading = useId();
const projectHeading = ref<HTMLElement>();
const sheetNo = computed(() => mode.value === 'random' ? `R${round.value}` : String(levelIndex.value + 1).padStart(2, '0'));
const board = ref<Board>(createFloorPlanBoard(level.value));
const brush = ref<string | null>(level.value.rooms[0]!.id);
const history = shallowRef<Board[]>([]);
const boardEl = ref<HTMLElement>();
const cursor = ref(0);
const keyHint = useId();
const report = computed(() => evaluateFloorPlan(level.value, board.value));
const solved = computed(() => report.value.solved);
const filled = computed(() => report.value.filled);
const roomById = computed(() => new Map(level.value.rooms.map((r, n) => [r.id, { ...r, tint: washes[n % washes.length]! }])));
const locationOf = (i: number) => `第 ${Math.floor(i / size.value) + 1} 行第 ${i % size.value + 1} 列`;

const rooms = computed(() => level.value.rooms.map(room => {
  const r = report.value, score = r.rooms[room.id]!;
  const checks = [
    { text: `面積恰為 ${room.area} m²`, ok: score.areaOK },
    { text: '所有格子共邊連通', ok: score.connected },
  ];
  if (room.window) checks.push({ text: `接到${direction[room.window]}向的窗`, ok: score.windowOK });
  for (const [i, fixture] of level.value.fixtures.entries()) {
    if (fixture.room === room.id) checks.push({ text: `包含${fixture.label}（${locationOf(fixture.cell)}）`, ok: r.fixturesOK[i]! });
  }
  for (const [pairs, flags, required] of [
    [level.value.mustShare, r.mustShareOK, true],
    [level.value.mustSeparate, r.mustSeparateOK, false],
  ] as const) {
    pairs.forEach(([a, b], i) => {
      if (a !== room.id && b !== room.id) return;
      const other = roomById.value.get(a === room.id ? b : a)!;
      checks.push({ text: `${required ? '必須' : '不可'}與${other.name}共牆`, ok: flags[i]! });
    });
  }
  return { ...roomById.value.get(room.id)!, count: score.count, checks };
}));
const activeRoom = computed(() => rooms.value.find(r => r.id === brush.value));
const completeRooms = computed(() => rooms.value.filter(r => r.checks.every(c => c.ok)).length);
// Annotate each edge-connected island once, on an actual cell near its centroid.
const islandAreas = computed(() => {
  const anchors = new Map<number, number>(), seen = new Set<number>();
  const fixtures = new Set(level.value.fixtures.map(f => f.cell));
  const n = size.value, plan = board.value;
  plan.forEach((id, start) => {
    if (id === null || seen.has(start)) return;
    const island = [start];
    seen.add(start);
    let sumX = 0, sumY = 0;
    for (const i of island) {
      const x = i % n, y = Math.floor(i / n);
      sumX += x; sumY += y;
      for (const j of edgeNeighbors(i, n)) {
        if (plan[j] === id && !seen.has(j)) { seen.add(j); island.push(j); }
      }
    }
    const distance = (i: number) => (i % n - sumX / island.length) ** 2 + (Math.floor(i / n) - sumY / island.length) ** 2;
    const clear = island.filter(i => !fixtures.has(i));
    const anchor = (clear.length ? clear : island).reduce((a, b) => distance(a) <= distance(b) ? a : b);
    anchors.set(anchor, island.length);
  });
  return anchors;
});
const cells = computed(() => board.value.map((id, i) => {
  const n = size.value;
  const rightEdge = i % n === n - 1, bottomEdge = i >= n * (n - 1);
  const room = id === null ? null : roomById.value.get(id);
  const fixture = level.value.fixtures.find(f => f.cell === i);
  const windows = level.value.windows.filter(w => w.cell === i).map(w => w.side);
  const label = [locationOf(i), room?.name ?? '尚未配置', ...windows.map(s => `${direction[s]}窗`)];
  if (fixture) label.push(`固定設施：${fixture.label}，需配置為${roomById.value.get(fixture.room)!.name}`);
  return {
    i, label: label.join('，'), short: room?.name ?? '', tint: room?.tint ?? 'transparent',
    islandArea: islandAreas.value.get(i), fixture: fixture?.label, windows,
    walls: { 'wall-e': !rightEdge && id !== board.value[i + 1], 'wall-s': !bottomEdge && id !== board.value[i + n], 'edge-e': rightEdge, 'edge-s': bottomEdge },
  };
}));

// A drag is one undo entry; keyboard and assistive clicks are each a single stroke.
let stroke: { pointer: number; before: Board; last: { x: number; y: number } } | null = null;
function paint(i: number) {
  if (board.value[i] === brush.value) return;
  if (!stroke || stroke.before === board.value) {
    const previous = mode.value === 'random' ? history.value.slice(-127) : history.value;
    history.value = [...previous, board.value];
  }
  const next = board.value.slice();
  next[i] = brush.value;
  board.value = next;
}
function finishStroke() {
  const old = stroke;
  stroke = null;
  if (old && boardEl.value?.hasPointerCapture(old.pointer)) boardEl.value.releasePointerCapture(old.pointer);
}
function gridPoint(event: PointerEvent) {
  const node = boardEl.value!, rect = node.getBoundingClientRect();
  return {
    x: (event.clientX - rect.left - node.clientLeft) * size.value / (rect.width - 2 * node.clientLeft),
    y: (event.clientY - rect.top - node.clientTop) * size.value / (rect.height - 2 * node.clientTop),
  };
}
function startStroke(event: PointerEvent) {
  if (!event.isPrimary || event.button !== 0 || stroke) return;
  // Touch hit adjustment may target a nearby button even outside the grid.
  const point = gridPoint(event), n = size.value;
  if (!(point.x >= 0 && point.y >= 0 && point.x < n && point.y < n)) return;
  const i = Math.floor(point.y) * n + Math.floor(point.x);
  event.preventDefault();
  boardEl.value!.querySelector<HTMLButtonElement>(`[data-cell="${i}"]`)?.focus({ preventScroll: true });
  stroke = { pointer: event.pointerId, before: board.value, last: point };
  boardEl.value!.setPointerCapture(event.pointerId);
  paint(i);
}
function extendStroke(event: PointerEvent) {
  if (!stroke || event.pointerId !== stroke.pointer) return;
  const to = gridPoint(event), n = size.value;
  const outside = Math.min(to.x, to.y) < 0 || Math.max(to.x, to.y) >= n;
  const from = stroke.last;
  if (outside) {
    // A fast swipe may deliver its next sample beyond the paper. Finish the
    // visible part at the first crossed edge, not at the last pointer sample.
    let t = 1;
    for (const axis of ['x', 'y'] as const) {
      if (to[axis] < 0 || to[axis] >= n) {
        const edge = to[axis] < 0 ? 0 : n - 1e-7;
        t = Math.min(t, (edge - from[axis]) / (to[axis] - from[axis]));
      }
    }
    to.x = Math.max(0, Math.min(n - 1e-7, from.x + t * (to.x - from.x)));
    to.y = Math.max(0, Math.min(n - 1e-7, from.y + t * (to.y - from.y)));
  }
  let c = Math.floor(from.x), r = Math.floor(from.y);
  const endC = Math.floor(to.x), endR = Math.floor(to.y);
  const dx = to.x - from.x, dy = to.y - from.y;
  // Cross grid boundaries in travel order; on an exact diagonal take one axis
  // first so the resulting stroke stays edge-connected, even after dropped frames.
  while (c !== endC || r !== endR) {
    const crossX = c === endC ? Infinity : (c + (dx > 0 ? 1 : 0) - from.x) / dx;
    const crossY = r === endR ? Infinity : (r + (dy > 0 ? 1 : 0) - from.y) / dy;
    if (crossX <= crossY) c += Math.sign(dx);
    else r += Math.sign(dy);
    paint(r * n + c);
  }
  paint(endR * n + endC);
  // Lift the brush at the edge. Re-entering needs a new pointer-down.
  if (outside) finishStroke();
  else stroke.last = to;
}
function endStroke(event: PointerEvent) {
  if (stroke?.pointer !== event.pointerId) return;
  if (event.type === 'pointerup') extendStroke(event);
  finishStroke();
}
function activateCell(event: MouseEvent, i: number) {
  // Pointer strokes already painted on down. Native keyboard and assistive
  // activations have no pointer click count, and each should create one edit.
  if (!stroke && event.detail === 0) paint(i);
}
function moveCursor(event: KeyboardEvent, i: number) {
  const n = size.value, r = Math.floor(i / n), c = i % n;
  const next: Record<string, number> = {
    ArrowUp: Math.max(0, r - 1) * n + c, ArrowDown: Math.min(n - 1, r + 1) * n + c,
    ArrowLeft: r * n + Math.max(0, c - 1), ArrowRight: r * n + Math.min(n - 1, c + 1),
  };
  if (!(event.key in next)) return;
  event.preventDefault();
  boardEl.value?.querySelector<HTMLButtonElement>(`[data-cell="${next[event.key]}"]`)?.focus();
}
function undo() {
  finishStroke();
  const prev = history.value.at(-1);
  if (!prev) return;
  board.value = prev;
  history.value = history.value.slice(0, -1);
}
function reset() {
  finishStroke();
  board.value = createFloorPlanBoard(level.value);
  history.value = [];
  brush.value = level.value.rooms[0]!.id;
  cursor.value = 0;
}
// Keep the five original sheets, but never archive a completed/skipped random
// round. A single current random draft may be parked while browsing the collection.
const snapshot = () => ({ board: board.value, history: history.value, brush: brush.value });
const drafts = new Map<string, ReturnType<typeof snapshot>>();
let parked: { id: string; draft: ReturnType<typeof snapshot> } | null = null;
watch(() => level.value.id, (id, previous) => {
  finishStroke();
  if (!previous.startsWith('random:')) drafts.set(previous, snapshot());
  else if (mode.value === 'curated') parked = { id: previous, draft: snapshot() };
  const draft = mode.value === 'curated' ? drafts.get(id) : parked?.id === id ? parked.draft : null;
  if (mode.value === 'random') parked = null;
  reset();
  if (draft) { board.value = draft.board; history.value = draft.history; brush.value = draft.brush; }
  if (projectHeading.value && document.activeElement !== document.body) nextTick(() => projectHeading.value?.focus());
}, { flush: 'sync' });

function openLevel(index: number) {
  if (index >= 0 && index < levels.length) levelIndex.value = index;
}
function nextCommission() {
  if (mode.value === 'random') advanceRound();
  else openLevel(levelIndex.value + 1);
}
// Only readiness and the URL's seed choose a mode. Switching modes by hand,
// advancing a round, or changing unrelated query fields leaves that choice alone.
const route = useRoute();
watch([ready, () => route.query.seed], ([isReady, querySeed]) => {
  if (isReady) mode.value = typeof querySeed === 'string' && querySeed.length > 0 ? 'random' : 'curated';
}, { immediate: true });
onBeforeUnmount(finishStroke);
</script>

<template>
  <div class="game-page studio">
    <GameTopbar title="格局設計師" title-en="Floor Plan Studio">
      <template #guide>
        <section><h3>繪圖操作</h3><p>選房間後點按或拖曳格子即可著色。用橡皮擦清除格子；「復原一筆」會還原整段筆畫。點「委託需求」查看本案條件。</p><p>鍵盤：Tab 進入圖面，方向鍵移格，Enter 或空白鍵落筆。</p></section>
      </template>
    </GameTopbar>
    <main v-if="!ready" class="desk" aria-busy="true">
      <p class="notes" role="status">正在準備設計委託…</p>
    </main>
    <main v-else class="desk">
      <section class="drawing" aria-label="格局設計繪圖桌">
        <div class="commission-bar">
          <div class="seg commission-mode" role="group" aria-label="委託模式">
            <button :aria-pressed="mode === 'curated'" @click="mode = 'curated'">精選委託</button>
            <button :aria-pressed="mode === 'random'" @click="mode = 'random'">隨機委託</button>
          </div>
          <button ref="requirementsButton" type="button" class="btn requirements-trigger" aria-haspopup="dialog"
            :aria-label="`委託需求：${completeRooms} / ${rooms.length} 室符合`" @click="requirements?.showModal()">
            委託需求 <span>{{ completeRooms }}/{{ rooms.length }}</span>
          </button>
        </div>
        <header class="project">
          <h2 ref="projectHeading" tabindex="-1">{{ level.title }}</h2>
          <nav v-if="mode === 'curated'" aria-label="切換設計委託" class="pager">
            <button aria-label="上一關" :disabled="levelIndex === 0" @click="openLevel(levelIndex - 1)">‹</button>
            <span>{{ levelIndex + 1 }} / {{ levels.length }}</span>
            <button aria-label="下一關" :disabled="levelIndex === levels.length - 1" @click="openLevel(levelIndex + 1)">›</button>
          </nav>
          <div v-else class="round-picker">
            <span>第 {{ round }} 案</span>
            <button class="btn" @click="nextCommission">下一份委託 →</button>
          </div>
        </header>
        <div class="tools">
          <div role="group" aria-label="房間畫筆與橡皮擦" class="palette">
            <button v-for="room in rooms" :key="room.id" class="paint" :style="{ '--tint': room.tint }" :aria-pressed="brush === room.id" @click="brush = room.id">
              <i aria-hidden="true" />{{ room.name }}
            </button>
            <button class="paint erase" :aria-pressed="brush === null" @click="brush = null"><i aria-hidden="true" />橡皮擦</button>
          </div>
        </div>
        <div class="paper">
          <div class="paper-head"><span>{{ activeRoom ? `${activeRoom.name} · ${activeRoom.count} / ${activeRoom.area} m²` : '橡皮擦' }}</span><span>FP–{{ sheetNo }}</span></div>
          <div class="plot">
            <span class="compass north" aria-hidden="true">▲ 北 N</span>
            <span class="compass east" aria-hidden="true">東 E</span>
            <span class="compass south" aria-hidden="true">南 S</span>
            <span class="compass west" aria-hidden="true">西 W</span>
            <div ref="boardEl" class="plan" role="group" aria-label="設計格紙" :aria-describedby="keyHint" :style="{ '--cols': size, '--rows': size }"
              @pointerdown="startStroke" @pointermove="extendStroke" @pointerup="endStroke" @pointercancel="endStroke" @lostpointercapture="endStroke">
              <button v-for="cell in cells" :key="cell.i" type="button" class="plan-cell" :class="cell.walls" :style="{ '--wash': cell.tint }"
                :data-cell="cell.i" :aria-label="cell.label" :tabindex="cursor === cell.i ? 0 : -1" @focus="cursor = cell.i"
                @keydown="moveCursor($event, cell.i)" @click="activateCell($event, cell.i)">
                <span v-if="cell.islandArea" class="cell-room" aria-hidden="true">{{ cell.short }}<small>{{ cell.islandArea }} m²</small></span>
                <span v-if="cell.fixture" class="fixture">{{ cell.fixture }}</span>
                <i v-for="side in cell.windows" :key="side" aria-hidden="true" class="window" :class="'w-' + side" />
              </button>
            </div>
          </div>
          <div class="title-block"><span class="window-key"><i aria-hidden="true" /> 窗</span><span>1 格＝1 m²</span></div>
        </div>
        <div class="drawing-actions">
          <div><button class="btn" :disabled="!history.length" @click="undo">復原一筆</button> <button class="btn" @click="reset">本關重畫</button></div>
          <span class="progress">已配置 <b>{{ filled }}</b> / {{ cells.length }} 格</span>
        </div>
        <span :id="keyHint" class="sr-only">方向鍵移格，Enter 或空白鍵落筆。</span>
        <div role="status" aria-live="polite" class="result" :class="{ approved: solved }">
          <template v-if="solved"><strong>✓ 圖面核准</strong></template>
          <template v-else-if="filled === cells.length">圖面已填滿，請查看「委託需求」調整未達條件。</template>
        </div>
        <button v-if="solved && (mode === 'random' || levelIndex < levels.length - 1)" class="btn btn--accent next" @click="nextCommission">{{ mode === 'random' ? '承接下一份委託' : '承接下一關' }} →</button>
      </section>
      <dialog ref="requirements" class="inspection" :aria-labelledby="requirementsHeading" @click.self="requirements?.close()" @close="requirementsButton?.focus({ preventScroll: true })">
        <header class="inspection-title">
          <div><p class="eyebrow">{{ level.title }} · {{ completeRooms }} / {{ rooms.length }} 室符合</p><h2 :id="requirementsHeading">委託需求</h2></div>
          <button type="button" class="btn" autofocus @click="requirements?.close()">關閉</button>
        </header>
        <div class="inspection-body">
          <p class="brief">{{ level.brief }}</p>
          <p class="notes">✓ 已符合　○ 待完成</p>
          <article v-for="room in rooms" :key="room.id" class="room-check" :style="{ '--tint': room.tint }">
            <h3><i aria-hidden="true" />{{ room.name }}<span>{{ room.count }} / {{ room.area }} m²</span></h3>
            <ul><li v-for="check in room.checks" :key="check.text" :class="{ met: check.ok }"><span aria-hidden="true">{{ check.ok ? '✓' : '○' }}</span><span class="sr-only">{{ check.ok ? '已符合：' : '待完成：' }}</span>{{ check.text }}</li></ul>
          </article>
        </div>
      </dialog>
    </main>
  </div>
</template>

<style scoped>
.studio { --accent: #e6bc87; --draft-ink: #293d43; }
.desk { width: min(100%, 40rem); margin-inline: auto; padding: clamp(.7rem, 2.5vw, 1.5rem); }
.commission-bar { padding-bottom: .65rem; border-bottom: 1px solid var(--line-strong); }
.commission-mode button, .round-picker .btn, .requirements-trigger, .inspection-title .btn { min-height: 44px; }
.requirements-trigger span { font: .8rem ui-monospace, monospace; color: var(--accent); }
.project { margin: .65rem 0; }
.commission-mode button { padding-inline: .85rem; white-space: nowrap; }
.round-picker { display: flex; align-items: center; gap: .65rem; color: var(--text-dim); font-size: .85rem; }
.commission-bar, .project, .inspection-title, .drawing-actions, .paper-head, .title-block { display: flex; align-items: center; justify-content: space-between; gap: .5rem; flex-wrap: wrap; }
.project h2, .inspection h2 { font-family: var(--font-display); font-weight: 400; }
.project h2 { font-size: clamp(1.4rem, 3vw, 1.95rem); }
.eyebrow { color: var(--accent); font-size: .78rem; }
.paper-head span:last-child, .title-block span:last-child { font: .73rem/1.5 ui-monospace, monospace; letter-spacing: .06em; }
.pager { display: flex; align-items: center; gap: .35rem; font: .85rem ui-monospace, monospace; }
.pager button { width: 2.75rem; height: 2.75rem; border: 1px solid var(--line-strong); border-radius: var(--r-sm); font: 1.6rem/1 sans-serif; }
.pager button:disabled { opacity: .35; cursor: default; }
.notes { color: var(--text-dim); font-size: .85rem; }
.brief { margin-bottom: .6rem; }
.tools { margin-bottom: .75rem; }
.palette { display: flex; flex-wrap: wrap; gap: .35rem; }
.paint { display: inline-flex; align-items: center; gap: .35rem; min-height: 44px; padding: .35rem .64rem; border: 1px solid var(--line-strong); border-radius: var(--r-sm); background: var(--ink-800); font-size: .92rem; }
.paint[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 -3px var(--accent); background: var(--ink-700); }
.paint i, .room-check h3 i { width: .78rem; height: .78rem; border: 1px solid rgb(255 255 255 / .35); background: var(--tint); border-radius: 2px; }
.erase i { background: repeating-linear-gradient(-45deg, transparent 0 2px, #ada79b 2px 3px); }
.paper { background-color: #f4efdf; color: var(--draft-ink); background-image: linear-gradient(#9babac24 1px, transparent 1px), linear-gradient(90deg, #9babac24 1px, transparent 1px); background-size: 13px 13px; border: 1px solid #c1b9a8; border-radius: 3px; padding: .7rem clamp(.6rem, 2vw, 1.35rem); box-shadow: 0 7px 0 -4px #a9a191, var(--shadow-2); }
.paper-head, .title-block { border-color: #85908b; font-size: .8rem; }
.paper-head { border-bottom: 1px solid; padding-bottom: .3rem; font-weight: 650; }
.title-block { border-top: 1px solid; padding-top: .35rem; }
.window-key { display: inline-flex; gap: .35rem; align-items: center; }
.window-key i { width: 1.2rem; height: 5px; border-block: 1.5px solid #156575; background: #edfffa; }
.plot { max-width: 32rem; margin: 0 auto; padding: 1.8rem 1.6rem; position: relative; }
.compass { position: absolute; font: 600 .7rem/1 ui-monospace, sans-serif; white-space: nowrap; }
.north, .south { left: 50%; transform: translateX(-50%); }
.north { top: .55rem; } .south { bottom: .55rem; }
.east, .west { top: 50%; writing-mode: vertical-rl; transform: translateY(-50%); }
.east { right: .35rem; } .west { left: .35rem; }
.plan { display: grid; position: relative; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); grid-template-rows: repeat(var(--rows), minmax(0, 1fr)); aspect-ratio: var(--cols) / var(--rows); border: 3px solid var(--draft-ink); background: #f8f5eb; touch-action: none; user-select: none; -webkit-user-select: none; }
.plan-cell { padding: 0; position: relative; display: flex; flex-direction: column; justify-content: center; align-items: center; min-width: 0; min-height: 0; line-height: 1.15; background: var(--wash); color: #203237; border-right: 1px dotted #8c9791; border-bottom: 1px dotted #8c9791; border-radius: 0; }
.plan-cell.wall-e { border-right: 2px solid var(--draft-ink); } .plan-cell.wall-s { border-bottom: 2px solid var(--draft-ink); }
.plan-cell.edge-e { border-right: none; } .plan-cell.edge-s { border-bottom: none; }
.plan-cell:focus-visible { z-index: 2; outline: 3px solid #663f95; outline-offset: -4px; border-radius: 0; }
@media (hover:hover) { .plan-cell:hover { box-shadow: inset 0 0 0 2px #475f69; } }
.cell-room { font-size: clamp(.75rem, 1.8vw, 1.05rem); font-weight: 650; }
.cell-room small { display: block; margin-top: .12em; font: 500 clamp(.65rem, 1.3vw, .82rem)/1.1 ui-monospace, monospace; }
@media (max-width: 440px) { .cell-room:has(+ .fixture) small { display: none; } }
.fixture { font-size: clamp(.65rem, 1.4vw, .85rem); color: #263a40; padding: 1px 3px; border: 1px dashed #5c6662; background: #ffffffb8; border-radius: 2px; }
.window { pointer-events: none; position: absolute; z-index: 1; background: #f1fffc; border: 1px solid #176a77; }
.w-N, .w-S { left: 14%; width: 72%; height: 5px; }
.w-N { top: -4px; } .w-S { bottom: -4px; }
.w-W, .w-E { top: 14%; height: 72%; width: 5px; }
.w-W { left: -4px; } .w-E { right: -4px; }
.drawing-actions { margin: 1rem 0 .4rem; }
.drawing-actions .btn { min-height: 44px; }
.progress { color: var(--text-dim); font-size: .9rem; } .progress b { color: var(--accent); }
.result:not(:empty) { margin-top: .65rem; padding: .6rem .8rem; border-left: 3px solid var(--accent); background: var(--ink-800); }
.result.approved { border-color: #92cfba; } .approved strong { color: #abe3ca; margin-right: .4rem; }
.next { margin-top: .65rem; }
.inspection { position: fixed; inset: 0; margin: auto; padding: 0; width: min(29rem, calc(100% - 2rem)); max-height: 82dvh; overflow-y: auto; overscroll-behavior: contain; color: var(--text); border: 1px solid var(--line-strong); background: var(--ink-800); border-radius: var(--r-lg); box-shadow: var(--shadow-3); }
.inspection::backdrop { background: rgb(0 0 0 / .65); }
.inspection-title { position: sticky; top: 0; padding: .85rem 1.1rem; background: var(--ink-800); border-bottom: 1px solid var(--line-strong); }
.inspection h2 { font-size: 1.3rem; }
.inspection-body { padding: .9rem 1.1rem 1.1rem; }
.room-check h3 span { color: var(--text-dim); font-size: .82rem; font-weight: 400; }
.room-check { border-top: 1px solid var(--line-strong); margin-top: .85rem; padding-top: .75rem; }
.room-check h3 { display: flex; gap: .45rem; align-items: center; font-size: 1rem; }
.room-check h3 span { margin-left: auto; }
.room-check ul { list-style: none; margin-top: .28rem; }
.room-check li { display: flex; align-items: baseline; gap: .5rem; color: var(--text); font-size: .91rem; }
.room-check li > span:first-child { color: var(--accent); font-family: monospace; } .room-check li.met > span:first-child { color: #9adbbe; }
@media (max-width: 440px) { .commission-mode button { padding-inline: .55rem; } .requirements-trigger { padding-inline: .55rem; } .desk { padding-inline: .65rem; } .plot { padding-inline: 1.05rem; } .east { right: .05rem; } .west { left: .05rem; } .paper { padding-inline: .45rem; } .title-block { font-size: .69rem; } .title-block span:last-child { font-size: .65rem; } }
</style>
