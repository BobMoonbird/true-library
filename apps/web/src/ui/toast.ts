import { create } from 'zustand'

export interface Toast {
  id: number
  text: string
  /** When set, the toast shows Undo and stays 5 s (UX spec §7); otherwise 2.2 s. */
  undo?: () => void | Promise<void>
  /** Any other single action (e.g. "Open Spotify"); shown like Undo, with its own label. */
  action?: { label: string; run: () => void }
}

interface ToastState {
  toasts: Toast[]
  show(text: string, undo?: Toast['undo'], action?: Toast['action']): void
  dismiss(id: number): void
}

let next = 1

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  show(text, undo, action) {
    const id = next++
    const toast: Toast = { id, text, ...(undo ? { undo } : {}), ...(action ? { action } : {}) }
    set({ toasts: [...get().toasts.slice(-2), toast] })
    setTimeout(() => get().dismiss(id), undo || action ? 5000 : 2200)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = (text: string, undo?: Toast['undo']) => useToasts.getState().show(text, undo)

/** A toast with one action button, such as "Open Spotify". */
export const toastAction = (text: string, label: string, run: () => void) =>
  useToasts.getState().show(text, undefined, { label, run })
