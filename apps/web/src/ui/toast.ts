import { create } from 'zustand'

export interface Toast {
  id: number
  text: string
  /** When set, the toast shows Undo and stays 5 s (UX spec §7); otherwise 2.2 s. */
  undo?: () => void | Promise<void>
}

interface ToastState {
  toasts: Toast[]
  show(text: string, undo?: Toast['undo']): void
  dismiss(id: number): void
}

let next = 1

export const useToasts = create<ToastState>((set, get) => ({
  toasts: [],
  show(text, undo) {
    const id = next++
    const toast: Toast = undo ? { id, text, undo } : { id, text }
    set({ toasts: [...get().toasts.slice(-2), toast] })
    setTimeout(() => get().dismiss(id), undo ? 5000 : 2200)
  },
  dismiss: (id) => set({ toasts: get().toasts.filter((t) => t.id !== id) }),
}))

export const toast = (text: string, undo?: Toast['undo']) => useToasts.getState().show(text, undo)
