import { create } from 'zustand'

export type DockTab = 'table' | 'stack'
/** The shelf view is stored on the room now (Style sheet, #58). */
export type { ShelfLayout } from '@tl/core'

/** What is open in the sheet (right drawer on desktop, bottom sheet on phone). One at a time. */
export type SheetState =
  | { kind: 'record'; recordId: string }
  | { kind: 'place'; recordId: string }
  | { kind: 'shelf'; shelfId: string }
  | { kind: 'new-shelf' }
  | { kind: 'style' }
  | { kind: 'no-device' }

interface UiState {
  dock: { open: boolean; tab: DockTab }
  roomQuery: string
  sheet: SheetState | null
  openDock(tab: DockTab): void
  /** Tapping the active tab collapses the dock (UX spec §4). */
  toggleDockTab(tab: DockTab): void
  collapseDock(): void
  setRoomQuery(q: string): void
  openSheet(sheet: SheetState): void
  closeSheet(): void
}

export const useUi = create<UiState>((set, get) => ({
  dock: { open: false, tab: 'table' },
  roomQuery: '',
  sheet: null,
  openDock: (tab) => set({ dock: { open: true, tab } }),
  toggleDockTab: (tab) => {
    const { dock } = get()
    set({ dock: dock.open && dock.tab === tab ? { ...dock, open: false } : { open: true, tab } })
  },
  collapseDock: () => set((s) => ({ dock: { ...s.dock, open: false } })),
  setRoomQuery: (roomQuery) => set({ roomQuery }),
  openSheet: (sheet) => set({ sheet }),
  closeSheet: () => set({ sheet: null }),
}))
