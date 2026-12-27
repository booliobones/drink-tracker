import { useEffect, useMemo, useState } from 'react'
import { format, startOfWeek, startOfYear } from 'date-fns'
import { supabase } from '../lib/supabase'
import { withFreshAuth } from '../lib/freshAuth'
import { effectiveDay, wallClock, drinkOffset, HOME_TIME_ZONE } from '../utils/dayBoundary'
import { DRINK_EMOJI } from '../utils/drinkTypes'
import BadgesView from './BadgesView'

// Admin only: everyone's stats, badges and full drink log for this year. The server returns nothing
// unless the signed-in account is on the admins list (set in the SQL Editor), so this screen is just
// a viewer; it never changes anyone's data.

const card = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '18px 20px' }
const label = { fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }
const muted = { fontSize: 12, color: 'var(--text3)', lineHeight: 1.5 }
const rowBtn = { all: 'unset', display: 'block', boxSizing: 'border-box', width: '100%', cursor: 'pointer', padding: '10px 12px', marginBottom: 6, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }
const linkBtn = { background: 'none', border: 'none', color: 'var(--text3)', fontSize: 12, cursor: 'pointer', padding: '4px 0' }
const NIGHTS_PAGE = 10
// The server caps every response at 1,000 rows, so the year is fetched in pages, ordered by each
// row's unique key (person + drink) so no page can skip or repeat a row.
const ROWS_PAGE = 1000
async function fetchAllRows(since) {
  const rows = []
  for (let from = 0; ; from += ROWS_PAGE) {
    const { data, error } = await withFreshAuth(() => supabase.rpc('admin_drinks', { p_since: since })
      .order('user_id').order('client_id', { nullsFirst: true }).range(from, from + ROWS_PAGE - 1))
    if (error) throw error
    rows.push(...data)
    if (data.length < ROWS_PAGE) return rows
  }
}

function ago(ts) {
  if (!ts) return 'never opened the updated app'
  const mins = Math.round((Date.now() - new Date(ts).getTime()) / 60000)
  if (mins < 60) return `opened ${Math.max(mins, 1)}m ago`
  if (mins < 48 * 60) return `opened ${Math.round(mins / 60)}h ago`
  return `opened ${Math.round(mins / 1440)}d ago`
}

// Group the server rows into one entry per person, with drinks shaped like the app's own.
function toPeople(rows) {
  const byId = new Map()
  for (const r of rows) {
    if (!byId.has(r.user_id)) byId.set(r.user_id, { id: r.user_id, name: r.display_name, limit: r.weekly_limit ?? 20, lastSeen: r.last_seen, drinks: [] })
    if (r.client_id == null) continue
    byId.get(r.user_id).drinks.push({
      id: Number(r.client_id), type: r.type, description: r.description ?? '', timestamp: new Date(r.timestamp).toISOString(),
      ...(Number.isFinite(r.tz_offset) && { tzOffset: r.tz_offset }),
    })
  }
  const weekStart = startOfWeek(effectiveDay(new Date()), { weekStartsOn: 1 })
  return [...byId.values()].map(p => ({
    ...p,
    drinks: p.drinks.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp)),
    week: p.drinks.filter(d => effectiveDay(d) >= weekStart).length,
    nights: new Set(p.drinks.map(d => format(effectiveDay(d), 'yyyy-MM-dd'))).size,
  })).sort((a, b) => b.week - a.week || b.drinks.length - a.drinks.length || a.name.localeCompare(b.name))
}

function DrinkLog({ drinks }) {
  const [shown, setShown] = useState(NIGHTS_PAGE)
  const nights = useMemo(() => {
    const m = new Map()
    for (const d of drinks) {
      const k = format(effectiveDay(d), 'yyyy-MM-dd')
      if (!m.has(k)) m.set(k, { day: effectiveDay(d), list: [] })
      m.get(k).list.push(d)
    }
    return [...m.values()].sort((a, b) => b.day - a.day)
  }, [drinks])
  if (!nights.length) return <div style={muted}>No drinks logged this year.</div>
  return (
    <div>
      {nights.slice(0, shown).map(n => (
        <div key={n.day.toISOString()} style={{ marginBottom: 12 }}>
          <div style={{ fontSize: 12, color: 'var(--text2)', fontWeight: 600, marginBottom: 4 }}>
            {format(n.day, 'EEE MMM d')} <span style={{ color: 'var(--text3)', fontWeight: 400 }}>· {n.list.length} {n.list.length === 1 ? 'drink' : 'drinks'}</span>
          </div>
          {n.list.map(d => {
            const away = Number.isFinite(d.tzOffset) && d.tzOffset !== drinkOffset({ timestamp: d.timestamp })
            return (
              <div key={d.id} style={{ display: 'flex', gap: 8, fontSize: 13, color: 'var(--text2)', padding: '2px 0' }}>
                <span style={{ width: 62, color: 'var(--text3)', fontFamily: 'var(--font-mono)', fontSize: 12 }}>{format(wallClock(d), 'h:mm a')}</span>
                <span>{DRINK_EMOJI[d.type] ?? '🥤'}</span>
                <span style={{ flex: 1, minWidth: 0, fontStyle: d.description ? 'italic' : 'normal', color: d.description ? 'var(--text2)' : 'var(--text3)', overflowWrap: 'anywhere' }}>
                  {d.description || d.type}
                  {away && <span style={{ fontStyle: 'normal', color: 'var(--text3)', fontSize: 11 }}> · local time (UTC{d.tzOffset <= 0 ? '+' : '−'}{Math.abs(d.tzOffset / 60)})</span>}
                </span>
              </div>
            )
          })}
        </div>
      ))}
      {shown < nights.length && (
        <button onClick={() => setShown(s => s + NIGHTS_PAGE)} style={linkBtn}>Show {Math.min(NIGHTS_PAGE, nights.length - shown)} more nights ▾</button>
      )}
    </div>
  )
}

function Person({ p, onBack }) {
  return (
    <div>
      <button onClick={onBack} style={{ ...linkBtn, marginBottom: 8 }}>‹ Everyone</button>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>{p.name}</div>
      <div style={{ ...muted, marginTop: 4 }}>
        {p.week} this week · {p.drinks.length} this year · {p.nights} nights out · {ago(p.lastSeen)}
      </div>
      <div style={{ ...label, marginTop: 20 }}>Badges</div>
      <BadgesView drinks={p.drinks} limit={p.limit} kingWeeks={null} readOnly />
      <div style={{ ...muted, fontSize: 11, marginTop: 6 }}>King of the Hill isn't shown here.</div>
      <div style={{ ...label, marginTop: 20 }}>Drink log</div>
      <DrinkLog drinks={p.drinks} />
    </div>
  )
}

export default function AdminView() {
  const [open, setOpen] = useState(false)
  const [people, setPeople] = useState(null)
  const [error, setError] = useState(null)
  const [pickedId, setPickedId] = useState(null)

  useEffect(() => {
    if (!open || people) return
    let cancelled = false
    fetchAllRows(format(startOfYear(effectiveDay(new Date())), 'yyyy-MM-dd'))
      .then(rows => { if (!cancelled) setPeople(toPeople(rows)) }, e => { if (!cancelled) setError(e.message) })
    return () => { cancelled = true }
  }, [open, people])

  const picked = people?.find(p => p.id === pickedId)
  return (
    <div style={card}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <div style={{ ...label, marginBottom: 0 }}>🔑 Admin</div>
        <button onClick={() => { setOpen(o => !o); setPickedId(null) }} style={linkBtn}>{open ? 'Close ▴' : 'Open ▾'}</button>
      </div>
      {open && (
        <div style={{ marginTop: 14 }}>
          {error && <div style={{ fontSize: 12, color: 'var(--red)' }}>{error}</div>}
          {!error && !people && <div style={muted}>Loading…</div>}
          {picked ? <Person p={picked} onBack={() => setPickedId(null)} /> : people && (
            <>
              <div style={{ ...muted, fontSize: 11, marginBottom: 8 }}>This year · times are where each drink was logged ({HOME_TIME_ZONE.split('/')[1].replace('_', ' ')} unless noted)</div>
              {people.map(p => (
                <button key={p.id} onClick={() => setPickedId(p.id)} style={rowBtn}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: 8 }}>
                    <span style={{ fontSize: 15, color: 'var(--text)' }}>{p.name}</span>
                    <span style={{ fontSize: 12, color: 'var(--text3)' }}>{p.week} this week · {p.drinks.length} this year</span>
                  </div>
                  <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>{ago(p.lastSeen)}</div>
                </button>
              ))}
            </>
          )}
        </div>
      )}
    </div>
  )
}
