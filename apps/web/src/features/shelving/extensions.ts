import { create } from 'zustand'

/**
 * Stack and playback actions that shelving surfaces (record sheet buttons, drops on the Stack,
 * the table and the player) but that build-plan step 9 owns. Step 9 registers them once at start
 * with `registerStackPlay`; until then those buttons stay hidden and those drops do nothing.
 *
 * Contract:
 * - addToStack(recordId, index): put the record in the Stack at `index` (null = at the end). If it
 *   is already there, move it (that is how the Stack rack reorders). Resolve to its 0-based index.
 * - takeOffStack(recordId): remove it from the Stack; the record stays on its shelf.
 * - playNow(recordId): start playing it (and take it off the Stack, UX spec §10).
 * Use `tracked()` from ./ops for undo so Ctrl/Cmd+Z covers Stack changes too.
 */
export interface StackPlayActions {
  addToStack(recordId: string, index: number | null): Promise<number>
  takeOffStack(recordId: string): Promise<void>
  playNow(recordId: string): Promise<void>
}

export const useStackPlay = create<{ actions: StackPlayActions | null }>(() => ({ actions: null }))

export function registerStackPlay(actions: StackPlayActions): void {
  useStackPlay.setState({ actions })
}

export const stackPlay = (): StackPlayActions | null => useStackPlay.getState().actions
