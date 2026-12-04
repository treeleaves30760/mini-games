import { onBeforeUnmount } from 'vue'

type Point = { x: number; y: number }
type CellBox = { index: number; left: number; right: number; top: number; bottom: number }
type Options = {
  onTap: (i: number) => void
  onBegin: (start: number) => void
  onCell: (i: number) => void
  onEnd?: () => void
  /** Selection follows the finger back; paint normally visits each cell only once. */
  revisit?: boolean
}

// Walk the actual button rectangles (also works with Futoshiki's clue gutters).
// Segment clipping catches cells skipped between pointer events; merely grazing
// a corner doesn't paint the tiles on either side of a diagonal stroke.
export function crossedCells(from: Point, to: Point, cells: CellBox[]): number[] {
  const hits: [number, number][] = []
  for (const c of cells) {
    let enter = 0, exit = 1
    for (const [a,b,lo,hi] of [[from.x,to.x,c.left,c.right],[from.y,to.y,c.top,c.bottom]] as const) {
      if (a === b) { if (a < lo || a >= hi) { exit = -1; break } }
      else {
        const t1 = (lo-a)/(b-a), t2 = (hi-a)/(b-a)
        enter = Math.max(enter, Math.min(t1,t2)); exit = Math.min(exit, Math.max(t1,t2))
      }
    }
    if (enter < exit) hits.push([enter, c.index])
  }
  return hits.sort((a,b) => a[0]-b[0]).map(h => h[1])
}

/** Bind events to the board; give each cell button a numeric data-cell. Taps
 * (including keyboard/AT activation) always use the native click, never a timer
 * or dblclick. Pointer moves become a single independent paint/selection stroke. */
export function useGridStroke(options: Options) {
  let active: {
    id: number; button: HTMLElement; root: HTMLElement; start: number; origin: Point; previous: Point;
    boxes: CellBox[]; seen: Set<number>; last: number; dragging: boolean
  } | null = null
  let suppressClick = false
  function finish() {
    const s = active
    if (!s) return
    active = null
    if (s.button.hasPointerCapture(s.id)) s.button.releasePointerCapture(s.id)
    if (s.dragging) options.onEnd?.()
  }
  function cancel() { if (active) suppressClick = true; finish() }
  function target(e: Event) { return (e.target as Element).closest<HTMLElement>('button[data-cell]') }
  function down(e: PointerEvent) {
    if (!e.isPrimary || e.button !== 0 || active) return
    suppressClick = false
    const button = target(e), root = e.currentTarget as HTMLElement
    if (!button || button.matches(':disabled,[aria-disabled="true"]')) return
    // Chrome may retarget touch input in a clue gutter to a nearby button.
    // Don't let that compatibility click select a cell the finger never hit.
    if (e.pointerType === 'touch') {
      const b = button.getBoundingClientRect()
      if (e.clientX < b.left || e.clientX >= b.right || e.clientY < b.top || e.clientY >= b.bottom) {
        e.preventDefault(); suppressClick = true; return
      }
    }
    const rect = root.getBoundingClientRect()
    const origin = {x:e.clientX-rect.left, y:e.clientY-rect.top}
    const boxes = Array.from(root.querySelectorAll<HTMLElement>('button[data-cell]'), el => {
      const b=el.getBoundingClientRect()
      return {index:Number(el.dataset.cell), left:b.left-rect.left, right:b.right-rect.left, top:b.top-rect.top, bottom:b.bottom-rect.top}
    })
    active = {id:e.pointerId, button, root, start:Number(button.dataset.cell), origin, previous:origin, boxes, seen:new Set(), last:-1, dragging:false}
    // Commit focus with the tap or stroke, not on down: an off-board release
    // must not change Futoshiki's number-entry target.
    e.preventDefault()
    button.setPointerCapture(e.pointerId)
  }
  function move(e: PointerEvent) {
    const s=active
    if (!s || s.id !== e.pointerId) return
    const rect=s.root.getBoundingClientRect(), point={x:e.clientX-rect.left, y:e.clientY-rect.top}
    const path=crossedCells(s.previous,point,s.boxes)
    s.previous=point
    if (!s.dragging) {
      if (Math.hypot(point.x-s.origin.x,point.y-s.origin.y)<5 || !path.some(i=>i!==s.start)) return
      s.dragging=true; suppressClick=true
      s.button.focus({ preventScroll: true })
      options.onBegin(s.start); path.unshift(s.start)
    }
    for (const i of path) {
      if (i === s.last || (!options.revisit && s.seen.has(i))) continue
      s.last=i; s.seen.add(i); options.onCell(i)
    }
  }
  function up(e: PointerEvent) {
    const s = active
    if (!s || s.id !== e.pointerId) return
    move(e)
    // Releasing off-board is not a tap on the captured button.
    if (!s.dragging && !s.root.contains(document.elementFromPoint(e.clientX,e.clientY))) suppressClick=true
    finish()
  }
  function interrupted(e: PointerEvent) { if (active?.id===e.pointerId) cancel() }
  function click(e: MouseEvent) {
    const button=target(e)
    if (!button || button.matches(':disabled,[aria-disabled="true"]') || (e.detail !== 0 && suppressClick)) return
    if (active) cancel() // keyboard/AT edit while a pointer is held: separate undo step
    button.focus({ preventScroll: true })
    options.onTap(Number(button.dataset.cell))
  }
  onBeforeUnmount(cancel)
  return {events:{pointerdown:down, pointermove:move, pointerup:up, pointercancel:interrupted, lostpointercapture:interrupted, click}, cancel}
}
