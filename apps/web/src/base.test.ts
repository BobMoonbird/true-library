import { expect, test } from 'vitest'
import { PROD_BASE } from '../vite.config'

test('production base matches the registered GitHub Pages redirect URI', () => {
  expect(`https://bobmoonbird.github.io${PROD_BASE}`).toBe('https://bobmoonbird.github.io/true-library/')
})
