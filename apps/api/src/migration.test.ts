import { readFileSync } from 'node:fs'
import { ChangeLogEntry, tableSchemas, User } from '@tl/core'
import { expect, test } from 'vitest'

const sql = readFileSync(new URL('../migrations/0001_schema_v1.sql', import.meta.url), 'utf8')

function columns(table: string): string[] {
  const m = sql.match(new RegExp(`CREATE TABLE ${table} \\(([\\s\\S]*?)\\n\\);`))
  if (!m?.[1]) throw new Error(`table ${table} missing from migration`)
  return m[1]
    .split('\n')
    .map((l) => l.trim())
    .filter((l) => l && !l.startsWith('--') && !l.startsWith('PRIMARY KEY'))
    .map((l) => l.split(/\s+/)[0] as string)
}

test('the D1 migration has a column for every field of every core schema', () => {
  const schemas = { ...tableSchemas, user: User, change_log: ChangeLogEntry }
  for (const [table, schema] of Object.entries(schemas)) {
    const cols = columns(table)
    for (const field of Object.keys(schema.shape)) expect(cols, `${table}.${field}`).toContain(field)
  }
})

test('every per-user table is keyed by user_id', () => {
  for (const table of Object.keys(tableSchemas).filter((t) => t !== 'catalog_record')) {
    expect(columns(table), table).toContain('user_id')
  }
})

test('CHECK constraints allow every value of the core enums', async () => {
  const { RecordStatus } = await import('@tl/core')
  const check = sql.match(/status\s+TEXT NOT NULL CHECK \(status IN \(([^)]*)\)\)/)?.[1] ?? ''
  for (const v of RecordStatus.options) expect(check).toContain(`'${v}'`)
})
