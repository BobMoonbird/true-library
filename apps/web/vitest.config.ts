import { defineProject } from 'vitest/config'

export default defineProject({
  test: {
    name: 'web',
    environment: 'node',
    include: ['src/**/*.test.ts'],
    // IndexedDB for Dexie, installed before any module captures it.
    setupFiles: ['fake-indexeddb/auto'],
  },
})
