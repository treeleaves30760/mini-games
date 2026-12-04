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
const dragMode = ref(false);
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
let stroke: { pointer: number; before: Board; last: { x: number; y: number } | null } | null = null;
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
    x: (event.clientX - rect.left - node.clientLeft) * size.value / node.clientWidth,
    y: (event.clientY - rect.top - node.clientTop) * size.value / node.clientHeight,
  };
}
function startStroke(event: PointerEvent) {
  if (!dragMode.value || !event.isPrimary || event.button !== 0 || stroke) return;
  const cell = (event.target as Element).closest<HTMLButtonElement>('button[data-cell]');
  if (!cell) return;
  event.preventDefault();
  cell.focus({ preventScroll: true });
  const i = Number(cell.dataset.cell);
  stroke = { pointer: event.pointerId, before: board.value, last: gridPoint(event) };
  boardEl.value!.setPointerCapture(event.pointerId);
  paint(i);
}
function extendStroke(event: PointerEvent) {
  if (!stroke || event.pointerId !== stroke.pointer) return;
  const to = gridPoint(event), n = size.value;
  const outside = Math.min(to.x, to.y) < 0 || Math.max(to.x, to.y) >= n;
  if (outside) {
    if (!stroke.last) return;
    // A fast swipe may deliver its next sample beyond the paper. Finish the
    // visible part at the first crossed edge, not at the last pointer sample.
    const from = stroke.last;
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
  const from = stroke.last ?? to;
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
  stroke.last = outside ? null : to;
}
function endStroke(event: PointerEvent) {
  if (stroke?.pointer !== event.pointerId) return;
  if (event.type === 'pointerup') extendStroke(event);
  finishStroke();
}
function activateCell(event: MouseEvent, i: number) {
  // A tap is a native click, so a scroll gesture can cancel it. In drag mode
  // ignore the compatibility click; native keyboard and AT clicks still work.
  if (!stroke && (!dragMode.value || event.detail === 0)) paint(i);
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
    <GameTopbar title="格局設計師" title-en="Floor Plan Studio" />
    <main v-if="!ready" class="desk" aria-busy="true">
      <p class="notes" role="status">正在準備設計委託…</p>
    </main>
    <main v-else class="desk">
      <section class="drawing" aria-label="格局設計繪圖桌">
        <div class="seg commission-mode" role="group" aria-label="委託模式">
          <button :aria-pressed="mode === 'curated'" @click="mode = 'curated'">精選委託</button>
          <button :aria-pressed="mode === 'random'" @click="mode = 'random'">隨機委託</button>
        </div>
        <header class="project">
          <div>
            <p class="eyebrow">設計委託 <span>/ PROJECT {{ sheetNo }}</span></p>
            <h2 ref="projectHeading" tabindex="-1">{{ level.title }}</h2>
          </div>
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
        <p v-if="mode === 'random'" class="notes random-note">每份委託都是新格局。承接下一份會換圖；重畫則保留本案條件。</p>
        <p class="brief">{{ level.brief }}</p>
        <div class="tools">
          <div class="tool-heading"><h3>房間畫筆</h3><span>選房間，再點格子著色</span></div>
          <div role="group" aria-label="房間畫筆與橡皮擦" class="palette">
            <button v-for="room in rooms" :key="room.id" class="paint" :style="{ '--tint': room.tint }" :aria-pressed="brush === room.id" @click="brush = room.id">
              <i aria-hidden="true" />{{ room.name }}
            </button>
            <button class="paint erase" :aria-pressed="brush === null" @click="brush = null"><i aria-hidden="true" />橡皮擦</button>
          </div>
          <div class="brush-settings">
            <details v-if="activeRoom" class="brush-brief">
              <summary>{{ activeRoom.name }}：{{ activeRoom.count }} / {{ activeRoom.area }} m² · 條件</summary>
              <ul><li v-for="c in activeRoom.checks" :key="c.text">{{ c.ok ? '✓' : '○' }} {{ c.text }}<span class="sr-only">（{{ c.ok ? '已符合' : '待完成' }}）</span></li></ul>
            </details>
            <span v-else class="notes">橡皮擦：清除格子，不移除固定設施。</span>
            <label class="drag-mode"><input v-model="dragMode" type="checkbox" /> 拖曳連畫</label>
          </div>
        </div>
        <div class="paper">
          <div class="paper-head"><span>建築平面配置圖</span><span>FP–{{ sheetNo }} ／ 平面</span></div>
          <div class="plot">
            <span class="compass north" aria-hidden="true">▲ 北 N</span>
            <span class="compass east" aria-hidden="true">東 E</span>
            <span class="compass south" aria-hidden="true">南 S</span>
            <span class="compass west" aria-hidden="true">西 W</span>
            <div ref="boardEl" class="plan" :class="{ 'drag-mode-on': dragMode }" role="group" aria-label="設計格紙" :aria-describedby="keyHint" :style="{ '--cols': size, '--rows': size }"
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
          <div class="title-block"><span class="window-key"><i aria-hidden="true" /> 雙線＝窗</span><span>1 格＝1 m²</span><span>圖號 A–{{ sheetNo }}</span></div>
        </div>
        <div class="drawing-actions">
          <div><button class="btn" :disabled="!history.length" @click="undo">復原一筆</button> <button class="btn" @click="reset">本關重畫</button></div>
          <span class="progress">已配置 <b>{{ filled }}</b> / {{ cells.length }} 格</span>
        </div>
        <p :id="keyHint" class="notes">勾選「拖曳連畫」可一筆畫多格。鍵盤可用 Tab 進入圖面、方向鍵移格，Enter 或空白鍵落筆。</p>
        <div role="status" aria-live="polite" class="result" :class="{ approved: solved }">
          <template v-if="solved"><strong>✓ 圖面核准</strong> 全部房間與委託條件皆已通過。</template>
          <template v-else-if="filled === cells.length">圖面已填滿，仍有條件待調整；請查看需求核對表。</template>
        </div>
        <button v-if="solved && (mode === 'random' || levelIndex < levels.length - 1)" class="btn btn--accent next" @click="nextCommission">{{ mode === 'random' ? '承接下一份委託' : '承接下一關' }} →</button>
      </section>
      <aside class="inspection" aria-label="各房間需求與即時核對結果">
        <div class="inspection-title"><div><p class="eyebrow">設計審查 <span>/ SCHEDULE</span></p><h2>需求核對表</h2></div><span class="count">{{ completeRooms }} / {{ rooms.length }} 室</span></div>
        <p class="notes">✓ 已符合　○ 待完成。共用一段牆才算相鄰。</p>
        <article v-for="room in rooms" :key="room.id" class="room-check" :style="{ '--tint': room.tint }">
          <h3><i aria-hidden="true" />{{ room.name }}<span>{{ room.count }} / {{ room.area }} m²</span></h3>
          <ul><li v-for="check in room.checks" :key="check.text" :class="{ met: check.ok }"><span aria-hidden="true">{{ check.ok ? '✓' : '○' }}</span><span class="sr-only">{{ check.ok ? '已符合：' : '待完成：' }}</span>{{ check.text }}</li></ul>
        </article>
      </aside>
    </main>
  </div>
</template>

<style scoped>
.studio { --accent: #e6bc87; --draft-ink: #293d43; }
.desk { width: min(100%, 70rem); margin-inline: auto; padding: clamp(.8rem, 3vw, 2rem); display: grid; grid-template-columns: minmax(0, 1.75fr) minmax(17rem, 1fr); gap: clamp(1rem, 3vw, 2.4rem); align-items: start; }
.drawing, .inspection { min-width: 0; }
.commission-mode { width: fit-content; margin-bottom: .9rem; }
.commission-mode button, .round-picker .btn { min-height: 44px; }
.commission-mode button { padding-inline: .85rem; white-space: nowrap; }
.round-picker { display: flex; align-items: center; gap: .65rem; color: var(--text-dim); font-size: .85rem; }
.random-note { margin: .45rem 0; }
.project, .inspection-title, .drawing-actions, .tool-heading, .paper-head, .title-block { display: flex; align-items: center; justify-content: space-between; gap: .5rem; flex-wrap: wrap; }
.project h2, .inspection h2 { font-family: var(--font-display); font-weight: 400; }
.project h2 { font-size: clamp(1.4rem, 3vw, 1.95rem); }
.eyebrow { color: var(--accent); font-size: .78rem; }
.eyebrow span, .paper-head span:last-child, .title-block span:last-child { font: .73rem/1.5 ui-monospace, monospace; letter-spacing: .06em; }
.pager { display: flex; align-items: center; gap: .35rem; font: .85rem ui-monospace, monospace; }
.pager button { width: 2.75rem; height: 2.75rem; border: 1px solid var(--line-strong); border-radius: var(--r-sm); font: 1.6rem/1 sans-serif; }
.pager button:disabled { opacity: .35; cursor: default; }
.brief, .notes, .tool-heading span { color: var(--text-dim); font-size: .9rem; }
.brief { margin: .3rem 0 .95rem; }
.tools { margin-bottom: .75rem; }
.tool-heading { justify-content: flex-start; margin-bottom: .45rem; }
.tool-heading h3 { font-size: .95rem; }
.palette { display: flex; flex-wrap: wrap; gap: .35rem; }
.paint { display: inline-flex; align-items: center; gap: .35rem; min-height: 44px; padding: .35rem .64rem; border: 1px solid var(--line-strong); border-radius: var(--r-sm); background: var(--ink-800); font-size: .92rem; }
.paint[aria-pressed="true"] { border-color: var(--accent); box-shadow: inset 0 -3px var(--accent); background: var(--ink-700); }
.paint i, .room-check h3 i { width: .78rem; height: .78rem; border: 1px solid rgb(255 255 255 / .35); background: var(--tint); border-radius: 2px; }
.erase i { background: repeating-linear-gradient(-45deg, transparent 0 2px, #ada79b 2px 3px); }
.brush-settings { display: flex; flex-wrap: wrap; align-items: baseline; justify-content: space-between; column-gap: .6rem; margin-top: .35rem; }
.brush-brief, .drag-mode { font-size: .87rem; }
.brush-brief summary, .drag-mode { cursor: pointer; min-height: 44px; padding-block: .58rem; }
.brush-brief summary { color: var(--accent); }
.brush-brief ul { list-style: none; padding: .15rem .4rem .5rem; color: var(--text-dim); }
.drag-mode input { accent-color: var(--accent); vertical-align: middle; }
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
.plan { display: grid; position: relative; grid-template-columns: repeat(var(--cols), minmax(0, 1fr)); grid-template-rows: repeat(var(--rows), minmax(0, 1fr)); aspect-ratio: var(--cols) / var(--rows); border: 3px solid var(--draft-ink); background: #f8f5eb; touch-action: manipulation; user-select: none; -webkit-user-select: none; }
.plan.drag-mode-on { touch-action: none; }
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
.inspection { padding: 1.1rem; border: 1px solid var(--line-strong); background: var(--ink-800); border-radius: var(--r-lg); }
.inspection-title { align-items: end; } .inspection h2 { font-size: 1.3rem; }
.count, .room-check h3 span { color: var(--text-dim); font-size: .82rem; font-weight: 400; }
.inspection .notes { margin-top: .3rem; font-size: .84rem; }
.room-check { border-top: 1px solid var(--line-strong); margin-top: .85rem; padding-top: .75rem; }
.room-check h3 { display: flex; gap: .45rem; align-items: center; font-size: 1rem; }
.room-check h3 span { margin-left: auto; }
.room-check ul { list-style: none; margin-top: .28rem; }
.room-check li { display: flex; align-items: baseline; gap: .5rem; color: var(--text); font-size: .91rem; }
.room-check li > span:first-child { color: var(--accent); font-family: monospace; } .room-check li.met > span:first-child { color: #9adbbe; }
@media (max-width: 760px) { .desk { grid-template-columns: minmax(0, 1fr); } .inspection { padding: .85rem; } }
@media (max-width: 440px) { .desk { padding-inline: .65rem; } .plot { padding-inline: 1.05rem; } .east { right: .05rem; } .west { left: .05rem; } .paper { padding-inline: .45rem; } .title-block { font-size: .69rem; } .title-block span:last-child { font-size: .65rem; } }
</style>
