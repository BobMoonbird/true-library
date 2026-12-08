import { expect, type Page, test } from '@playwright/test'

/** Step 8, shelving (UX spec §5–8). Runs on the demo library: 4 shelves of 5, 4 on the table. */

const rec = (n: number) => `[data-record-id="spotify:album:demo${String(n).padStart(3, '0')}"]`
const shelf = (page: Page, name: string) =>
  page.locator('[data-shelf-id]').filter({ has: page.getByRole('button', { name, exact: true }) })
const titlesOn = (page: Page, name: string) =>
  shelf(page, name)
    .locator('[data-drop="shelf"] > [data-record-id]')
    .evaluateAll((els) => els.map((e) => e.getAttribute('aria-label')?.replace(/ by .*/, '')))
const counts = (page: Page) => page.getByText(/\d+ records · \d+ shelves · \d+ new in collection/)
const sheet = (page: Page) => page.getByRole('dialog')

/** In the room the collapsed dock is hidden: the table object opens it. */
async function openTable(page: Page) {
  const tab = page.getByRole('tab', { name: /New in collection/ })
  if (!(await tab.isVisible())) await page.getByRole('button', { name: /^New in collection, / }).click()
  else if ((await tab.getAttribute('aria-selected')) !== 'true') await tab.click()
  await expect(tab).toHaveAttribute('aria-selected', 'true')
}

/** Validate the library's invariants straight from IndexedDB after an action. */
async function expectValid(page: Page) {
  const problems = await page.evaluate(async () => {
    const open = indexedDB.open('true-library')
    const db: IDBDatabase = await new Promise((ok, err) => {
      open.onsuccess = () => ok(open.result)
      open.onerror = () => err(open.error)
    })
    const all = <T>(name: string) =>
      new Promise<T[]>((ok) => {
        const r = db.transaction(name).objectStore(name).getAll()
        r.onsuccess = () => ok(r.result as T[])
      })
    const shelves = await all<{ id: string }>('shelves')
    const records = await all<{ id: string; shelf_id: string | null; status: string; position: string }>(
      'records',
    )
    db.close()
    const ids = new Set(shelves.map((s) => s.id))
    const out: string[] = []
    const seen = new Map<string, string>()
    for (const r of records) {
      if (r.status === 'removed') continue
      if (r.shelf_id && !ids.has(r.shelf_id)) out.push(`${r.id} on a missing shelf`)
      const key = `${r.shelf_id ?? ''}|${r.position}`
      if (seen.has(key)) out.push(`${r.id} shares a position with ${seen.get(key)}`)
      seen.set(key, r.id)
    }
    return out
  })
  expect(problems).toEqual([])
}

test.beforeEach(async ({ page }) => {
  await page.goto('./?demo=reset#/room')
  await expect(counts(page)).toHaveText(/24 records · 4 shelves · 4 new in collection/)
})

test('shelve the whole table by sheet, then undo the last one', async ({ page }) => {
  await openTable(page)
  for (const [title, i] of [
    ['Carrie & Lowell', 0],
    ['Dummy', 1],
    ['Discovery', 2],
    ['Abbey Road', 3],
  ] as const) {
    await page.locator('[data-drop="table"]').getByRole('button', { name: title }).first().click()
    await sheet(page).getByRole('button', { name: 'Give it a place' }).click()
    await sheet(page)
      .getByRole('button', { name: /Late Night/ })
      .click()
    // Pick the first gap so the order is predictable.
    await sheet(page)
      .getByRole('button', { name: /^First on the shelf/ })
      .click()
    await expect(page.getByTestId('slot-line')).toHaveText(/^First on the shelf/)
    await sheet(page).getByRole('button', { name: 'Place it here' }).click()
    await expect(page.getByRole('status').getByText(`${title} → Late Night, 1 of ${6 + i}`)).toBeVisible()
    await expectValid(page)
  }
  await expect(counts(page)).toHaveText(/0 new in collection/)
  expect((await titlesOn(page, 'Late Night')).slice(0, 4)).toEqual([
    'Abbey Road',
    'Discovery',
    'Dummy',
    'Carrie & Lowell',
  ])

  await page.getByRole('status').getByRole('button', { name: 'Undo' }).last().click()
  await expect(counts(page)).toHaveText(/1 new in collection/)
  expect((await titlesOn(page, 'Late Night'))[0]).toBe('Discovery')
  await expectValid(page)
})

test('the record sheet tells where a record lives and sends it back to the table', async ({ page }) => {
  await page.locator(rec(1)).click() // Kind of Blue, 2nd on Late Night
  await expect(page.getByTestId('record-place')).toHaveText(
    'Late Night, 2 of 5 · next to Blue and Getz/Gilberto',
  )
  await sheet(page).getByRole('button', { name: 'Back to the table' }).click()
  await expect(counts(page)).toHaveText(/5 new in collection/)
  await expectValid(page)
})

test('drag a record between shelves with the gap label, then Ctrl+Z', async ({ page, isMobile }) => {
  test.skip(isMobile, 'mouse drag; touch press-and-hold is checked on a real device')
  const from = page.locator(rec(5)) // Homogenic, Sunday Morning
  const to = shelf(page, 'Late Night').locator(rec(1)) // Kind of Blue
  await from.scrollIntoViewIfNeeded()
  const a = await from.boundingBox()
  if (!a) throw new Error('no source')
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2)
  await page.mouse.down()
  await page.mouse.move(a.x + a.width / 2 + 10, a.y + a.height / 2 + 10, { steps: 3 })
  await to.scrollIntoViewIfNeeded()
  const b = await to.boundingBox()
  if (!b) throw new Error('no target')
  // Just left of Kind of Blue: the gap between Blue and Kind of Blue.
  await page.mouse.move(b.x + 2, b.y + b.height / 3, { steps: 12 })
  await expect(page.locator('.tl-drag-where')).toHaveText('after Blue · before Kind of Blue')
  await expect(page.locator('.tl-drag-caret')).toBeVisible()
  await page.mouse.up()
  await expect(page.getByRole('status').getByText('Homogenic → Late Night, 2 of 6')).toBeVisible()
  // The toast follows the write; the shelf re-renders from IndexedDB a moment later.
  await expect
    .poll(async () => (await titlesOn(page, 'Late Night')).slice(0, 3))
    .toEqual(['Blue', 'Homogenic', 'Kind of Blue'])
  await expectValid(page)

  // The click that ends a drag doesn't open the record sheet.
  await expect(sheet(page)).toHaveCount(0)

  await page.keyboard.press('ControlOrMeta+z')
  await expect.poll(() => titlesOn(page, 'Sunday Morning')).toContain('Homogenic')
  expect(await titlesOn(page, 'Late Night')).not.toContain('Homogenic')
  await expectValid(page)
})

test('create, rename, lock, reorder and remove shelves', async ({ page }) => {
  await page.getByRole('button', { name: '+ New shelf' }).click()
  await sheet(page).getByLabel('Shelf name').fill('Rainy Days')
  await sheet(page).getByRole('button', { name: 'Add the shelf' }).click()
  await expect(counts(page)).toHaveText(/5 shelves/)
  await expect(shelf(page, 'Rainy Days')).toBeInViewport()

  // Rename and move up, from the shelf sheet.
  await page.getByRole('button', { name: 'Rainy Days', exact: true }).click()
  await sheet(page).getByLabel('Shelf name').fill('Rain')
  await expect(page.getByRole('button', { name: 'Rain', exact: true })).toBeAttached()
  await sheet(page)
    .getByRole('button', { name: /Move shelf up/ })
    .click()
  await page.keyboard.press('Escape')
  const names = () =>
    page
      .locator('[data-shelf-id] [data-drop="shelf"] + div > button')
      .evaluateAll((els) => els.map((e) => e.textContent?.trim()))
  await expect.poll(names).toEqual(['Late Night', 'Sunday Morning', 'Jazz', 'Rain', 'Loud'])

  // Locked shelves refuse moves (Place sheet disables them).
  await page.getByRole('button', { name: 'Jazz', exact: true }).click()
  await sheet(page).getByText('Locked', { exact: true }).click()
  await page.keyboard.press('Escape')
  await page.locator(rec(0)).click()
  await sheet(page).getByRole('button', { name: 'Move to another place' }).click()
  await expect(sheet(page).getByRole('button', { name: /Jazz/ })).toBeDisabled()
  await page.keyboard.press('Escape')

  // Remove Loud: its 5 records go back to the table, none deleted.
  await page.getByRole('button', { name: 'Loud', exact: true }).click()
  await sheet(page).getByRole('button', { name: 'Remove shelf' }).click()
  await sheet(page).getByRole('button', { name: 'Yes, remove Loud' }).click()
  await expect(counts(page)).toHaveText(/24 records · 4 shelves · 9 new in collection/)
  await expectValid(page)
})

test('tidy a shelf once by artist and reorder it in the shelf sheet', async ({ page }) => {
  await page.getByRole('button', { name: 'Late Night', exact: true }).click()
  await sheet(page).getByRole('button', { name: 'Artist', exact: true }).click()
  await expect
    .poll(() => titlesOn(page, 'Late Night'))
    .toEqual(['Blue', 'Kind of Blue', 'Punisher', 'In Rainbows', 'Getz/Gilberto'])
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).last().click()
  await expect
    .poll(() => titlesOn(page, 'Late Night'))
    .toEqual(['Blue', 'Kind of Blue', 'Getz/Gilberto', 'Punisher', 'In Rainbows'])
  await expectValid(page)
})

test('remove a record from the library, then undo', async ({ page }) => {
  await page.locator(rec(3)).click() // Punisher
  await sheet(page).getByRole('button', { name: 'Remove from library…' }).click()
  await expect(sheet(page).getByText('It stays saved on Spotify.', { exact: false })).toBeVisible()
  await sheet(page).getByRole('button', { name: 'Remove', exact: true }).click()
  await expect(page.getByRole('status').getByText('Punisher removed from your library')).toBeVisible()
  await expect(counts(page)).toHaveText(/23 records/)
  await expect(page.locator(rec(3))).toHaveCount(0)
  await page.getByRole('status').getByRole('button', { name: 'Undo' }).last().click()
  await expect(counts(page)).toHaveText(/24 records/)
  expect(await titlesOn(page, 'Late Night')).toContain('Punisher')
  await expectValid(page)
})
