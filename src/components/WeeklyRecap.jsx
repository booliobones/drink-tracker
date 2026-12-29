// Weekly recap: a once-a-week card about last Mon–Sun. Your own week is worked out on the phone;
// the group lists and Hall of Fame line take three small requests the Board already uses.
import { useState, useEffect, useMemo } from 'react'
import { format } from 'date-fns'
import { supabase } from '../lib/supabase'
import { withFreshAuth } from '../lib/freshAuth'
import { effectiveDay } from '../utils/dayBoundary'
import { DRINK_EMOJI } from '../utils/drinkTypes'
import { recapWeek, myWeek, secretsInWeek, groupLists, hofInWeek } from '../utils/recap'

export const RECAP_SEEN_KEY = 'sip_recap_seen'

const label = { fontSize: 10, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 6 }
const line = { fontSize: 13, color: 'var(--text2)', lineHeight: 1.6 }
const section = { borderTop: '1px solid var(--border)', paddingTop: 12, marginTop: 12 }

function People({ rows, medals, userId }) {
  if (!rows.length) return <div style={{ ...line, color: 'var(--text3)' }}>Nobody yet.</div>
  return (
    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px 14px' }}>
      {rows.map((r, i) => (
        <span key={r.user_id} style={{ ...line, color: r.user_id === userId ? 'var(--gold)' : 'var(--text)' }}>
          {medals[i]} {r.display_name} <span style={{ color: 'var(--text3)' }}>{r.total}</span>
        </span>
      ))}
    </div>
  )
}

export default function WeeklyRecap({ drinks, limit, sync, onClose, onSeeBoard }) {
  const week = useMemo(() => recapWeek(), [])
  const mine = useMemo(() => myWeek(drinks, week, limit), [drinks, week, limit])
  const secrets = useMemo(() => secretsInWeek(drinks, week, limit), [drinks, week, limit])
  const signedIn = sync?.enabled && sync?.session
  const [group, setGroup] = useState(null)
  const [hof, setHof] = useState(null)
  const [error, setError] = useState(null)

  useEffect(() => {
    if (!signedIn) return
    let cancelled = false
    const today = format(effectiveDay(new Date()), 'yyyy-MM-dd')
    Promise.all([
      withFreshAuth(() => supabase.rpc('get_leaderboard', { p_start: week.start, p_end: week.end })),
      withFreshAuth(() => supabase.rpc('get_board_extras_v2', { p_today: today })),
      withFreshAuth(() => supabase.rpc('get_hall_of_fame_v2', { p_today: today })),
    ]).then(([lb, ex, hf]) => {
      if (cancelled) return
      if (lb.error) { setError(lb.error.message); return }
      setGroup(groupLists(lb.data, ex.error ? [] : ex.data))
      setHof(hf.error ? [] : hofInWeek(hf.data, week))
    })
    return () => { cancelled = true }
  }, [signedIn, week])

  const diff = mine.usual == null ? null : mine.total - mine.usual
  const trend = diff == null ? null
    : diff > 0 ? `↑ ${diff} above your usual (${mine.usual})`
    : diff < 0 ? `↓ ${-diff} below your usual (${mine.usual})`
    : `Right on your usual (${mine.usual})`

  return (
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 55, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 20 }}>
      <div onClick={e => e.stopPropagation()} className="fade-up" style={{
        background: 'var(--card)', border: '1px solid var(--gold)', borderRadius: 'var(--radius)',
        width: '100%', maxWidth: 380, maxHeight: '85vh', overflowY: 'auto', padding: '18px 20px 20px',
        boxShadow: '0 12px 32px rgba(0,0,0,0.5)',
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--text)' }}>
            Week of {format(week.mon, 'MMM d')} – {format(week.sun, week.mon.getMonth() === week.sun.getMonth() ? 'd' : 'MMM d')}
          </span>
          <button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 'none', color: 'var(--text3)', fontSize: 20, cursor: 'pointer' }}>✕</button>
        </div>

        {signedIn && (
          error ? <div style={{ ...line, color: 'var(--text3)' }}>Couldn't load the group right now.</div>
          : !group ? <div style={{ ...line, color: 'var(--text3)' }}>Loading the group…</div>
          : <>
              <div style={label}>😈 Degenerates</div>
              <People rows={group.degenerates} medals={['👑', '🥈', '🥉']} userId={sync.userId} />
              <div style={{ ...label, marginTop: 10 }}>😇 Abstainers</div>
              <People rows={group.abstainers} medals={['🌿', '🥈', '🥉']} userId={sync.userId} />
            </>
        )}

        <div style={signedIn ? section : undefined}>
          <div style={label}>Your week</div>
          {mine.total === 0
            ? <div style={line}>🌿 A dry week. 0 drinks.</div>
            : <div style={line}>{mine.total} drink{mine.total === 1 ? '' : 's'} · {mine.nights} night{mine.nights === 1 ? '' : 's'} out</div>}
          {trend && <div style={{ ...line, color: diff > 0 ? 'var(--text)' : 'var(--text2)' }}>{trend}</div>}
          {limit > 0 && (
            <div style={{ ...line, color: mine.over ? 'var(--red)' : 'var(--text2)' }}>
              {mine.over ? `🔴 Over your limit (${limit})` : `✅ Within your limit (${limit})`}
            </div>
          )}
          {mine.total > 0 && <div style={line}>Mostly {DRINK_EMOJI[mine.topType]} · biggest: {mine.biggest.label} ({mine.biggest.n})</div>}
        </div>

        {(secrets.length > 0 || hof?.length > 0) && (
          <div style={section}>
            {secrets.map(b => <div key={b.id} style={line}>🤫 Secret badge: {b.emoji} {b.name}</div>)}
            {(hof || []).map(h => (
              <div key={h.id} style={{ ...line, color: h.user_id === sync?.userId ? 'var(--gold)' : 'var(--text2)' }}>
                {h.emoji} HOF: {h.name} set {h.title.charAt(0).toLowerCase() + h.title.slice(1)} ({h.value})
              </div>
            ))}
          </div>
        )}

        {signedIn && (
          <button onClick={onSeeBoard} style={{
            width: '100%', marginTop: 16, padding: '10px 0', borderRadius: 'var(--radius-sm)', cursor: 'pointer',
            background: 'var(--bg3)', border: '1px solid var(--border)', color: 'var(--text)', fontSize: 13,
          }}>See the Board</button>
        )}
      </div>
    </div>
  )
}
