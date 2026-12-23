import { describe, it, expect, vi, beforeEach } from 'vitest'

// A fake Supabase that keeps rows in memory and can pretend the tz_offset column doesn't exist yet.
const db = { rows: [], hasTz: true, upserts: [] }
const result = data => Promise.resolve({ data, error: null })
const noTz = () => Promise.resolve({ data: null, error: { message: 'column drinks.tz_offset does not exist' } })
function from() {
  const q = { cols: '' }
  const api = {
    select(cols) { q.cols = cols; return api },
    eq() { return api }, order() { return api }, in() { return api }, is() { return result([]) },
    update() { return api },
    range(a, b) {
      if (!db.hasTz && q.cols.includes('tz_offset')) return noTz()
      return result(db.rows.slice(a, b + 1).map(r => ({ ...r, ...(db.hasTz ? {} : { tz_offset: undefined }) })))
    },
    upsert(rows) {
      if (!db.hasTz && rows.some(r => 'tz_offset' in r)) return noTz()
      db.upserts.push(...rows); db.rows.push(...rows); return result(null)
    },
  }
  return api
}
vi.mock('../lib/supabase', () => ({ supabase: { from } }))

const store = {}
globalThis.localStorage = { getItem: k => store[k] ?? null, setItem: (k, v) => { store[k] = String(v) }, removeItem: k => { delete store[k] } }

const { syncDrinks } = await import('./sync')
const run = async local => { let out = local; await syncDrinks('u1', () => local, f => { out = f(out) }); return out }

beforeEach(() => { db.rows = []; db.hasTz = true; db.upserts = []; for (const k of Object.keys(store)) delete store[k] })

describe('sync carries each drink\'s time zone', () => {
  it('uploads the offset, and the night by the drink\'s own clock', async () => {
    await run([{ id: 1, type: 'beer', description: '', timestamp: '2026-12-28T20:30:00Z', tzOffset: -330 }]) // 2am Dec 29 in India
    expect(db.upserts[0]).toMatchObject({ client_id: 1, tz_offset: -330, effective_date: '2026-12-28' })
  })
  it('uploads old drinks with no offset as null, with a New York night', async () => {
    await run([{ id: 2, type: 'beer', description: '', timestamp: '2026-12-21T01:00:00Z' }])
    expect(db.upserts[0]).toMatchObject({ client_id: 2, tz_offset: null, effective_date: '2026-12-20' })
  })
  it('brings the offset down to another phone', async () => {
    db.rows = [{ client_id: 3, type: 'wine', description: null, timestamp: '2026-12-28T15:30:00Z', deleted_at: null, tz_offset: -330 }]
    const out = await run([])
    expect(out).toEqual([{ id: 3, type: 'wine', description: '', timestamp: '2026-12-28T15:30:00.000Z', tzOffset: -330 }])
  })
  it('keeps old server rows without an offset as plain drinks', async () => {
    db.rows = [{ client_id: 4, type: 'beer', description: null, timestamp: '2026-12-21T01:00:00Z', deleted_at: null, tz_offset: null }]
    const out = await run([])
    expect(out[0]).not.toHaveProperty('tzOffset')
  })
})

describe('sync still works before the database has the new column', () => {
  it('falls back to syncing without the offset instead of failing', async () => {
    db.hasTz = false
    db.rows = [{ client_id: 5, type: 'beer', description: null, timestamp: '2026-12-20T01:00:00Z', deleted_at: null }]
    const out = await run([{ id: 6, type: 'shot', description: '', timestamp: '2026-12-28T15:30:00Z', tzOffset: -330 }])
    expect(out.map(d => d.id).sort()).toEqual([5, 6])
    expect(db.upserts[0]).not.toHaveProperty('tz_offset')
    expect(db.upserts[0]).toMatchObject({ client_id: 6, effective_date: '2026-12-28' })
  })
})
