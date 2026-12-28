// Database tests: load schema.sql into a throwaway in-memory Postgres (PGlite) and check every Board,
// sync and admin function, especially that nobody can see what they shouldn't.
// Supabase's auth.uid() is stood in for by a session setting, so "signing in" is `as('Name')`.
import { describe, it, expect, beforeAll } from 'vitest'
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'fs'

const SCHEMA = readFileSync(new URL('./schema.sql', import.meta.url), 'utf8')
const NAMES = ['Ann', 'Bob', 'Cat', 'Dan', 'Eve', 'Fay']
const U = Object.fromEntries(NAMES.map((n, i) => [n, `00000000-0000-0000-0000-00000000000${i + 1}`]))
const nameOf = Object.fromEntries(Object.entries(U).map(([n, id]) => [id, n]))

let db
let cid = 1
const as = async who => who ? db.exec(`set test.uid = '${U[who]}'`) : db.exec('reset test.uid')
const q = async (sql, params) => (await db.query(sql, params)).rows
const add = async (who, date, { n = 1, type = 'beer', note = null, deleted = false } = {}) => {
  for (let i = 0; i < n; i++) await db.query(
    'insert into drinks (user_id, client_id, type, description, timestamp, effective_date, deleted_at) values ($1,$2,$3,$4,$5,$6,$7)',
    [U[who], cid++, type, note, `${date}T23:00:00Z`, date, deleted ? new Date().toISOString() : null])
}
const byName = rows => Object.fromEntries(rows.map(r => [nameOf[r.user_id], r]))

// Today is Fri Dec 25 2026 for every test: this week is Mon Dec 21 – today, last week Dec 14–20.
const TODAY = '2026-12-25'

beforeAll(async () => {
  db = new PGlite()
  await db.exec(`create role anon; create role authenticated; create schema auth;
    create table auth.users (id uuid primary key, email text);
    create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;`)
  await db.exec(SCHEMA)
  for (const n of NAMES) {
    await db.query('insert into auth.users values ($1, $2)', [U[n], `${n.toLowerCase()}@x.test`])
    await db.query('insert into profiles (id, display_name) values ($1, $2)', [U[n], n])
  }
  await db.query('update profiles set last_seen = $2 where id = $1', [U.Bob, '2026-12-25T15:00:00Z'])
  await db.query('update profiles set last_seen = $2 where id = $1', [U.Cat, '2026-12-20T15:00:00Z'])
  await db.query('update profiles set last_seen = $2 where id = $1', [U.Fay, '2026-12-24T15:00:00Z'])
  await db.query('insert into admins (user_id) values ($1)', [U.Ann])

  // Ann: big last week (champ), drank yesterday and today (streak 2), 13 this week.
  await add('Ann', '2026-12-14', { n: 10 }); await add('Ann', '2026-12-21', { n: 7 }); await add('Ann', '2026-12-24', { n: 1, note: 'secret note' })
  await add('Ann', '2026-12-25', { n: 4 }); await add('Ann', '2026-12-25', { type: 'shot' }); await add('Ann', '2026-12-26', { n: 20 }) // tomorrow: ignored
  // Bob: first drink Nov 2, last drank Mon Dec 21 (dry 3), still opens the app.
  await add('Bob', '2026-11-02'); await add('Bob', '2026-12-15', { n: 2 }); await add('Bob', '2026-12-21')
  // Cat: on a break since Oct 1 but opened the app Dec 20.
  await add('Cat', '2026-10-01')
  // Dan: quit in October, never opened the updated app.
  await add('Dan', '2026-10-01', { n: 3 })
  // Eve: only a deleted drink tonight.
  await add('Eve', '2026-12-25', { type: 'wine', n: 2, deleted: true })
  // Fay: drank 35 days ago, opened yesterday.
  await add('Fay', '2026-11-20')
})

describe('signed out', () => {
  it('every Board and admin function returns nothing', async () => {
    await as(null)
    for (const sql of [
      `select * from get_leaderboard('2026-12-21', '2026-12-27')`,
      `select * from get_board_extras('${TODAY}')`,
      `select * from get_board_extras_v2('${TODAY}')`,
      `select * from get_board_tonight('${TODAY}')`,
      `select * from get_sober_weeks('2026-01-01', '2026-12-20')`,
      `select * from admin_drinks('2026-01-01')`,
      `select * from get_hall_of_fame_v2('${TODAY}')`,
    ]) expect(await q(sql), sql).toEqual([])
    expect((await q('select is_admin() a'))[0].a).toBe(false)
  })

  it('API roles can only call functions as a signed-in user, never anonymously', async () => {
    for (const fn of ['get_board_extras_v2(date)', 'get_board_tonight(date)', 'get_sober_weeks(date, date)', 'mark_seen()', 'set_weekly_limit(int)', 'admin_drinks(date)', 'is_admin()', 'get_hall_of_fame_v2(date)']) {
      expect((await q(`select has_function_privilege('anon', 'public.${fn}', 'execute') e`))[0].e, `anon ${fn}`).toBe(false)
      expect((await q(`select has_function_privilege('authenticated', 'public.${fn}', 'execute') e`))[0].e, `authenticated ${fn}`).toBe(true)
    }
  })
})

describe('Week board', () => {
  it('Tonight: counts by type, no deleted or other-day drinks, and nothing but counts', async () => {
    await as('Bob')
    const rows = await q(`select * from get_board_tonight('${TODAY}')`)
    expect(rows.map(r => `${nameOf[r.user_id]} ${r.type} ${r.n}`).sort()).toEqual(['Ann beer 4', 'Ann shot 1'])
    expect(Object.keys(rows[0]).sort()).toEqual(['n', 'type', 'user_id'])
  })

  it('extras v2: streaks, champ, dry days and active', async () => {
    await as('Bob')
    const ex = byName(await q(`select * from get_board_extras_v2('${TODAY}')`))
    const pick = n => [ex[n].streak, ex[n].last_week_champ, ex[n].dry_days, ex[n].active]
    expect(pick('Ann')).toEqual([2, true, 0, true])
    expect(pick('Bob')).toEqual([0, false, 3, true])
    expect(pick('Cat')).toEqual([0, false, 84, true])   // on a break, still opens the app
    expect(pick('Dan')).toEqual([0, false, 84, false])  // quit: not active
    expect(pick('Eve')).toEqual([0, false, 0, false])   // signed up, nothing logged, never opened the updated app
    expect(pick('Fay')).toEqual([0, false, 34, true])   // opened yesterday
    expect(Object.keys(ex.Ann)).not.toContain('last_seen')
    expect(Object.keys(ex.Ann)).not.toContain('weekly_limit')
  })

  it('old extras function still works for phones that have not updated', async () => {
    await as('Bob')
    expect(byName(await q(`select * from get_board_extras('${TODAY}')`)).Ann).toMatchObject({ streak: 2, last_week_champ: true })
  })
})

describe('Hall of Fame v2', () => {
  const top = async () => {
    await as('Bob')
    const rows = await q(`select * from get_hall_of_fame_v2('${TODAY}')`)
    const by = {}
    for (const r of rows) (by[r.record] ??= []).push([nameOf[r.user_id], r.value, r.rank])
    return { rows, by }
  }

  it('top 3 per record, one person can hold several spots, ties go to whoever set it first', async () => {
    const { by } = await top()
    expect(by.week).toEqual([['Ann', 33, 1], ['Ann', 10, 2], ['Dan', 3, 3]])
    expect(by.day).toEqual([['Ann', 20, 1], ['Ann', 10, 2], ['Ann', 7, 3]])
    expect(by.beer[0]).toEqual(['Ann', 20, 1])
    expect(by.shots).toEqual([['Ann', 1, 1]])
    expect(by.wine).toBeUndefined() // Eve's only wine was deleted
    expect(by.drink_streak[0]).toEqual(['Ann', 3, 1])
    expect(by.dry_streak).toEqual([['Bob', 42, 1], ['Ann', 6, 2], ['Bob', 5, 3]])
  })

  it('crowns: finished weeks only, ties broken by who got there first', async () => {
    const { by } = await top()
    expect(by.crowns).toEqual([['Dan', 1, 1], ['Bob', 1, 2], ['Fay', 1, 3]])
  })

  it('jump: from the previous week (0 if dry), never someone\'s first week', async () => {
    const { rows, by } = await top()
    expect(by.jump).toEqual([['Ann', 23, 1], ['Bob', 2, 2]])
    expect(rows.find(r => r.record === 'jump' && r.rank === 1).extra).toBe(10)
  })

  it('no dry-days-in-a-year record', async () => {
    const { by } = await top()
    expect(by.dry_year).toBeUndefined()
  })
})

describe('weekly limits', () => {
  it('set_weekly_limit only touches your own row and ignores bad values', async () => {
    await as('Ann'); await q('select set_weekly_limit(12)')
    await as('Bob'); await q('select set_weekly_limit(1)'); await q('select set_weekly_limit(0)'); await q('select set_weekly_limit(5000)'); await q('select set_weekly_limit(null)')
    await as(null); await q('select set_weekly_limit(3)')
    const limits = Object.fromEntries((await q('select display_name, weekly_limit from profiles')).map(r => [r.display_name, r.weekly_limit]))
    expect(limits).toMatchObject({ Ann: 12, Bob: 1, Cat: null })
  })

  it('over_limit is strictly above the limit, this week only; no saved limit means no flag', async () => {
    await as('Cat')
    const ex = byName(await q(`select * from get_board_extras_v2('${TODAY}')`))
    expect(ex.Ann.over_limit).toBe(true)   // 13 this week > 12
    expect(ex.Bob.over_limit).toBe(false)  // 1 this week, limit 1: at, not over
    expect(ex.Dan.over_limit).toBe(false)  // no limit saved
    await as('Ann'); await q('select set_weekly_limit(13)'); await as('Cat')
    expect(byName(await q(`select * from get_board_extras_v2('${TODAY}')`)).Ann.over_limit).toBe(false) // exactly 13
    await as('Ann'); await q('select set_weekly_limit(12)')
  })
})

describe('sober weeks', () => {
  it('weeks with 0 drinks, after the first drink and up to the last time they were around', async () => {
    await as('Bob')
    const sw = Object.fromEntries((await q(`select * from get_sober_weeks('2026-01-01', '2026-12-20')`)).map(r => [r.display_name, Number(r.weeks)]))
    // Bob: weeks starting Nov 9 … Dec 14 except Dec 14 (2 drinks) = 5. Cat: Oct 5 … Dec 14 = 11.
    // Fay: first drink Fri Nov 20, opened yesterday: Nov 23 … Dec 14 = 4. Dan: quit, never opened: 0.
    expect(sw).toEqual({ Ann: 0, Bob: 5, Cat: 11, Dan: 0, Eve: 0, Fay: 4 })
  })
})

describe('last opened', () => {
  it('mark_seen stamps server time on your own row only', async () => {
    await as('Dan'); await q('select mark_seen()')
    const rows = Object.fromEntries((await q('select display_name, last_seen from profiles')).map(r => [r.display_name, r.last_seen]))
    expect(Math.abs(new Date(rows.Dan) - Date.now())).toBeLessThan(60000)
    expect(rows.Eve).toBeNull()
    await db.query('update profiles set last_seen = null where id = $1', [U.Dan])
  })
})

describe('admin', () => {
  it('only admins get anything, and the admins list is locked from the app', async () => {
    for (const who of ['Bob', 'Cat', 'Dan']) {
      await as(who)
      expect(await q(`select * from admin_drinks('2026-01-01')`), who).toEqual([])
      expect((await q('select is_admin() a'))[0].a, who).toBe(false)
    }
    for (const role of ['anon', 'authenticated']) {
      const p = (await q(`select has_table_privilege('${role}', 'public.admins', 'select') s, has_table_privilege('${role}', 'public.admins', 'insert') i`))[0]
      expect(p, role).toEqual({ s: false, i: false })
    }
  })

  it('the admin sees everyone this year, with notes, minus deleted drinks', async () => {
    await as('Ann')
    expect((await q('select is_admin() a'))[0].a).toBe(true)
    const rows = await q(`select display_name, client_id, description from admin_drinks('2026-01-01')`)
    expect(new Set(rows.map(r => r.display_name))).toEqual(new Set(NAMES))
    expect(rows.some(r => r.description === 'secret note')).toBe(true)
    expect(rows.find(r => r.display_name === 'Eve').client_id).toBeNull() // only deleted drinks: listed, no rows
  })
})
