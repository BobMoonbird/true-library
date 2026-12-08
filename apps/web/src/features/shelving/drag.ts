import { edgeSpeed, type Gap, gapLabel, gapsFor, pickGap, type Rect } from './gaps'

/**
 * The drag engine (UX spec §6), for every pointer type. Plain DOM, installed once: it picks up
 * any element with `data-record-id` and drops on the nearest `[data-drop]` zone, so screens only
 * mark up their records and zones and never re-render while a record moves.
 *
 * - Mouse: the drag starts after the pointer moves 6 px.
 * - Touch/pen: press and hold 330 ms, then drag. Moving 9 px before that scrolls instead.
 *
 * Zones (`data-drop`): `shelf` and `shelfgrid` (with `data-shelf`), `stack` (gaps), `stack-end`,
 * `table`, `player`. Records inside a zone that has gaps must be descendants with
 * `data-record-id`; their `aria-label` or `data-title` names them in the label.
 */

export type DropKind = 'shelf' | 'shelfgrid' | 'stack' | 'stack-end' | 'table' | 'player'
export type DragSource = 'shelf' | 'shelfgrid' | 'stack' | 'table' | 'other'

export interface Drop {
  recordId: string
  source: DragSource
  kind: DropKind
  shelfId?: string
  /** Gap index for shelf, shelfgrid and stack (the dragged record is left out). */
  index?: number
}

export interface DragOptions {
  onDrop(drop: Drop): void
  /** Name of a shelf, for "first on Late Night". */
  shelfName(shelfId: string): string
}

const HOLD_MS = 330
const MOUSE_SLOP = 6
const TOUCH_SLOP = 9
const H_EDGE = 44
const V_EDGE = 56
const EDGE_WAIT = 280

interface Pending {
  id: string
  el: HTMLElement
  source: DragSource
  x: number
  y: number
  touch: boolean
  timer?: number
}

interface Target {
  kind: DropKind
  zone: HTMLElement
  shelfId?: string
  gap: Gap | null
  label: string
}

interface Active extends Pending {
  target: Target | null
  hEdge: number
  vEdge: number
  raf: number
}

const GAP_KINDS: DropKind[] = ['shelf', 'shelfgrid', 'stack']

function sourceOf(el: HTMLElement): DragSource {
  const zone = el.closest<HTMLElement>('[data-drop]')?.dataset.drop
  if (zone === 'shelf' || zone === 'shelfgrid' || zone === 'stack' || zone === 'table') return zone
  return 'other'
}

const nameOf = (el: Element) =>
  (el as HTMLElement).dataset.title ?? el.getAttribute('aria-label')?.replace(/ by .*$/, '') ?? ''

const rectOf = (el: Element): Rect => {
  const r = el.getBoundingClientRect()
  return { left: r.left, right: r.right, top: r.top, bottom: r.bottom }
}

function scrollParent(el: Element | null, axis: 'x' | 'y'): HTMLElement | null {
  for (let n = el as HTMLElement | null; n && n !== document.body; n = n.parentElement) {
    const style = getComputedStyle(n)
    const o = axis === 'x' ? style.overflowX : style.overflowY
    const can = axis === 'x' ? n.scrollWidth > n.clientWidth + 1 : n.scrollHeight > n.clientHeight + 1
    if (can && (o === 'auto' || o === 'scroll')) return n
  }
  return null
}

function vibrate(ms: number) {
  try {
    navigator.vibrate?.(ms)
  } catch {
    /* not supported */
  }
}

/** Install the engine on the document. Returns an uninstall function. */
export function installDrag(opts: DragOptions): () => void {
  let pending: Pending | null = null
  let drag: Active | null = null
  let suppressClickUntil = 0

  const ghost = document.createElement('div')
  ghost.className = 'tl-drag-ghost'
  const caret = document.createElement('div')
  caret.className = 'tl-drag-caret'
  const where = document.createElement('div')
  where.className = 'tl-drag-where'
  where.setAttribute('role', 'status')
  document.body.append(ghost, caret, where)

  const clearPending = () => {
    if (pending?.timer) clearTimeout(pending.timer)
    pending = null
  }

  function start(p: Pending) {
    drag = { ...p, target: null, hEdge: 0, vEdge: 0, raf: 0 }
    const art = p.el.querySelector('img')
    ghost.replaceChildren()
    if (art) {
      const img = document.createElement('img')
      img.src = art.src
      img.alt = ''
      ghost.append(img)
    } else {
      ghost.textContent = nameOf(p.el)
    }
    ghost.classList.toggle('touch', p.touch)
    ghost.style.display = 'block'
    p.el.classList.add('tl-drag-src')
    document.documentElement.dataset.dragging = ''
    if (p.touch) vibrate(12)
    over(p.x, p.y)
    drag.raf = requestAnimationFrame(autoScroll)
  }

  function targetAt(x: number, y: number): Target | null {
    if (!drag) return null
    const el = document.elementFromPoint(x, y)
    const zone = el?.closest<HTMLElement>('[data-drop]')
    if (!zone) return null
    const kind = zone.dataset.drop as DropKind
    const shelfId = zone.dataset.shelf
    const t: Target = { kind, zone, gap: null, label: '', ...(shelfId ? { shelfId } : {}) }
    if (GAP_KINDS.includes(kind)) {
      const sel = kind === 'stack' ? '[data-record-id]' : ':scope > [data-record-id]'
      const kids = [...zone.querySelectorAll(sel)].filter(
        (k) => (k as HTMLElement).dataset.recordId !== drag?.id,
      )
      const prev = drag.target?.zone === zone ? (drag.target.gap?.index ?? null) : null
      t.gap = pickGap(gapsFor(kids.map(rectOf), rectOf(zone)), x, y, prev, kind === 'shelfgrid')
      const names = kids.map(nameOf)
      const index = t.gap?.index ?? 0
      if (kind === 'stack') t.label = `number ${index + 1} · ${gapLabel(names, index, 'in the stack')}`
      else t.label = gapLabel(names, index, `on ${shelfId ? opts.shelfName(shelfId) : 'the shelf'}`)
    } else if (kind === 'player') t.label = 'play it now'
    else if (kind === 'table')
      t.label = drag.source === 'stack' ? 'take it off Play next' : 'back to New in collection'
    else if (kind === 'stack-end') t.label = 'add to the end of the stack'
    return t
  }

  function over(x: number, y: number) {
    if (!drag) return
    drag.x = x
    drag.y = y
    ghost.style.transform = `translate(${x}px, ${y}px)`
    const prev = drag.target
    for (const z of document.querySelectorAll('.tl-drop-over')) z.classList.remove('tl-drop-over')
    const t = targetAt(x, y)
    drag.target = t
    caret.style.display = 'none'
    if (!t) {
      where.style.display = 'none'
      return
    }
    if (!t.gap) t.zone.classList.add('tl-drop-over')
    if (t.gap) {
      // Clip the caret to what is visible of the zone and its scrolling containers.
      let top = t.gap.top
      let bottom = t.gap.top + t.gap.height
      for (let n: HTMLElement | null = t.zone; n && n !== document.body; n = n.parentElement) {
        const style = getComputedStyle(n)
        if (n === t.zone || style.overflowY !== 'visible' || style.overflowX !== 'visible') {
          const r = n.getBoundingClientRect()
          top = Math.max(top, r.top)
          bottom = Math.min(bottom, r.bottom)
        }
      }
      if (bottom > top) {
        caret.style.display = 'block'
        caret.style.transform = `translate(${t.gap.x}px, ${top}px)`
        caret.style.height = `${bottom - top}px`
      }
    }
    where.textContent = t.label
    where.style.display = 'block'
    const ax = t.gap ? t.gap.x : x
    const ay = t.gap ? t.gap.top : y - 90
    const w = where.offsetWidth
    where.style.transform = `translate(${Math.max(8, Math.min(innerWidth - w - 8, ax - w / 2))}px, ${Math.max(8, ay - 38)}px)`
    if (drag.touch && t.gap && (t.gap.index !== prev?.gap?.index || t.zone !== prev?.zone)) vibrate(4)
  }

  function autoScroll(now: number) {
    if (!drag) return
    const el = document.elementFromPoint(drag.x, drag.y)
    let moved = false
    const h = scrollParent(el, 'x')
    if (h) {
      const r = h.getBoundingClientRect()
      const e = edgeSpeed(drag.x, r.left, r.right, H_EDGE)
      if (e) {
        drag.hEdge ||= now
        if (now - drag.hEdge > EDGE_WAIT) {
          h.scrollLeft += e * 9
          moved = true
        }
      } else drag.hEdge = 0
    } else drag.hEdge = 0
    const v = scrollParent(el, 'y')
    if (v) {
      const r = v.getBoundingClientRect()
      const e = edgeSpeed(drag.y, r.top, r.bottom, V_EDGE)
      if (e) {
        drag.vEdge ||= now
        if (now - drag.vEdge > EDGE_WAIT) {
          v.scrollTop += e * 10
          moved = true
        }
      } else drag.vEdge = 0
    } else drag.vEdge = 0
    if (moved) over(drag.x, drag.y)
    drag.raf = requestAnimationFrame(autoScroll)
  }

  function end(commit: boolean) {
    if (!drag) return
    const d = drag
    drag = null
    cancelAnimationFrame(d.raf)
    ghost.style.display = 'none'
    caret.style.display = 'none'
    where.style.display = 'none'
    d.el.classList.remove('tl-drag-src')
    for (const z of document.querySelectorAll('.tl-drop-over')) z.classList.remove('tl-drop-over')
    delete document.documentElement.dataset.dragging
    suppressClickUntil = performance.now() + 350
    const t = d.target
    if (!commit || !t) return
    opts.onDrop({
      recordId: d.id,
      source: d.source,
      kind: t.kind,
      ...(t.shelfId ? { shelfId: t.shelfId } : {}),
      ...(t.gap ? { index: t.gap.index } : {}),
    })
  }

  const onPointerDown = (e: PointerEvent) => {
    if (e.button > 0 || drag) return
    const el = (e.target as Element).closest<HTMLElement>('[data-record-id]')
    if (!el || el.closest('[data-no-drag]')) return
    const id = el.dataset.recordId
    if (!id) return
    const touch = e.pointerType !== 'mouse'
    clearPending()
    pending = { id, el, source: sourceOf(el), x: e.clientX, y: e.clientY, touch }
    if (touch) {
      const p = pending
      p.timer = window.setTimeout(() => {
        if (pending === p) {
          pending = null
          start(p)
        }
      }, HOLD_MS)
    }
  }
  const onPointerMove = (e: PointerEvent) => {
    if (drag) {
      if (!drag.touch) over(e.clientX, e.clientY)
      return
    }
    if (!pending) return
    const dist = Math.hypot(e.clientX - pending.x, e.clientY - pending.y)
    if (!pending.touch && dist > MOUSE_SLOP) {
      const p = pending
      pending = null
      start(p)
      over(e.clientX, e.clientY)
    } else if (pending.touch && dist > TOUCH_SLOP) clearPending()
  }
  const onPointerUp = () => {
    clearPending()
    if (drag && !drag.touch) end(true)
  }
  const onPointerCancel = () => {
    clearPending()
  }
  // Touch: once the hold starts a drag, stop the page from scrolling and follow the finger.
  const onTouchMove = (e: TouchEvent) => {
    if (!drag?.touch) return
    e.preventDefault()
    const t = e.touches[0]
    if (t) over(t.clientX, t.clientY)
  }
  const onTouchEnd = () => {
    if (drag?.touch) end(true)
  }
  const onTouchCancel = () => end(false)
  const onClick = (e: MouseEvent) => {
    // A click right after a drag is ignored.
    if (performance.now() < suppressClickUntil) {
      e.preventDefault()
      e.stopPropagation()
    }
  }
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape' && drag) end(false)
  }
  const onContextMenu = (e: Event) => {
    if ((e.target as Element).closest?.('[data-record-id]')) e.preventDefault()
  }
  const onDragStart = (e: Event) => {
    if ((e.target as Element).closest?.('[data-record-id]')) e.preventDefault()
  }

  document.addEventListener('pointerdown', onPointerDown)
  window.addEventListener('pointermove', onPointerMove)
  window.addEventListener('pointerup', onPointerUp)
  window.addEventListener('pointercancel', onPointerCancel)
  window.addEventListener('touchmove', onTouchMove, { passive: false })
  window.addEventListener('touchend', onTouchEnd)
  window.addEventListener('touchcancel', onTouchCancel)
  document.addEventListener('click', onClick, true)
  window.addEventListener('keydown', onKey)
  document.addEventListener('contextmenu', onContextMenu)
  document.addEventListener('dragstart', onDragStart)

  return () => {
    clearPending()
    end(false)
    document.removeEventListener('pointerdown', onPointerDown)
    window.removeEventListener('pointermove', onPointerMove)
    window.removeEventListener('pointerup', onPointerUp)
    window.removeEventListener('pointercancel', onPointerCancel)
    window.removeEventListener('touchmove', onTouchMove)
    window.removeEventListener('touchend', onTouchEnd)
    window.removeEventListener('touchcancel', onTouchCancel)
    document.removeEventListener('click', onClick, true)
    window.removeEventListener('keydown', onKey)
    document.removeEventListener('contextmenu', onContextMenu)
    document.removeEventListener('dragstart', onDragStart)
    ghost.remove()
    caret.remove()
    where.remove()
  }
}
