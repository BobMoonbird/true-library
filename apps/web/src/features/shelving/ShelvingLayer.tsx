import { liveQuery } from 'dexie'
import { useEffect } from 'react'
import { db } from '../../data/db-instance'
import { toast } from '../../ui/toast'
import { type Drop, installDrag } from './drag'
import { stackPlay } from './extensions'
import { backToTable, place, undoLatest } from './ops'
import './shelving.css'

/** Shelf names for drag labels, kept in sync without a React subscription per move. */
const names = new Map<string, string>()

export async function handleDrop(d: Drop): Promise<void> {
  const sp = stackPlay()
  switch (d.kind) {
    case 'shelf':
    case 'shelfgrid':
      if (d.shelfId) await place(d.recordId, d.shelfId, d.index ?? 0)
      return
    case 'table':
      if (d.source === 'stack') {
        if (sp) await sp.takeOffStack(d.recordId)
        return
      }
      if ((await db.records.get(d.recordId))?.shelf_id) await backToTable(d.recordId)
      return
    case 'stack':
    case 'stack-end':
      if (sp) await sp.addToStack(d.recordId, d.kind === 'stack' ? (d.index ?? null) : null)
      else toast('The Stack arrives soon')
      return
    case 'player':
      if (sp) await sp.playNow(d.recordId)
      else toast('Playing arrives soon')
      return
  }
}

/**
 * Mounted once in the shell: the drag engine (ghost, caret, label) and Ctrl/Cmd+Z undo.
 */
export function ShelvingLayer() {
  useEffect(() => {
    const sub = liveQuery(() => db.shelves.toArray()).subscribe((all) => {
      names.clear()
      for (const s of all) names.set(s.id, s.name)
    })
    const uninstall = installDrag({
      onDrop: (d) => {
        void handleDrop(d).catch((e) => toast(e instanceof Error ? e.message : String(e)))
      },
      shelfName: (id) => names.get(id) ?? 'the shelf',
    })
    const onKey = (e: KeyboardEvent) => {
      if (!(e.metaKey || e.ctrlKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return
      const t = e.target as HTMLElement | null
      if (t?.closest('input, textarea, [contenteditable="true"]')) return
      e.preventDefault()
      void undoLatest()
    }
    window.addEventListener('keydown', onKey)
    return () => {
      uninstall()
      window.removeEventListener('keydown', onKey)
      sub.unsubscribe()
    }
  }, [])
  return null
}
