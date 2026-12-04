import { LibraryDB } from './db'

/** The one library database for this browser. Tests create their own LibraryDB instead. */
export const db = new LibraryDB()
