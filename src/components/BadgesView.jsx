import { useMemo, useState } from 'react'
import { format } from 'date-fns'
import { badgesForYear, pastYears, FIRST_SEASON } from '../utils/badges'
import { effectiveDay } from '../utils/dayBoundary'

const sectionLabel = { fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', margin: '14px 0 8px' }
const row = { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', marginBottom: 6, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }
const small = { fontSize: 11, color: 'var(--text3)' }

function Track({ t }) {
  const goal = t.next ?? t.levels[t.levels.length - 1][0]
  const pct = Math.min(100, (t.value / goal) * 100)
  return (
    <div style={{ ...row, flexDirection: 'column', alignItems: 'stretch', gap: 4 }}>
      <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
        <span style={{ fontSize: 18 }}>{t.emoji}</span>
        <span style={{ fontSize: 14, color: 'var(--text)', flex: 1 }}>
          {t.name} <span style={{ color: t.level ? 'var(--gold)' : 'var(--text3)', fontWeight: 700 }}>{t.level ? `Lvl ${t.level}` : 'Lvl 0'}</span>
        </span>
        <span style={{ ...small, fontFamily: 'var(--font-mono)' }}>
          {t.best ? 'best ' : ''}{t.value.toLocaleString()}{t.next ? ` / ${t.next.toLocaleString()}` : ' · max'}
        </span>
      </div>
      <div style={{ background: 'var(--bg3)', borderRadius: 99, height: 4, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--gold)', borderRadius: 99 }} />
      </div>
      <div style={small}>{t.caption ? `"${t.caption}"` : `${goal.toLocaleString()} ${t.unit} for Lvl 1`}</div>
    </div>
  )
}

function Badge({ b }) {
  const hidden = b.secret && !b.earned
  return (
    <div style={{ ...row, opacity: b.earned ? 1 : 0.55, borderColor: b.earned ? 'var(--gold)' : 'var(--border)' }}>
      <span style={{ width: 24, textAlign: 'center', fontSize: 18 }}>{hidden ? '❓' : b.earned ? b.emoji : '🔒'}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ fontSize: 14, color: 'var(--text)' }}>{b.name}</div>
        <div style={small}>
          {hidden ? '???' : b.unknown && !b.earned ? `${b.how} · sign in to track` : b.how}
        </div>
        {b.earned && <div style={{ ...small, color: 'var(--text2)', fontStyle: 'italic' }}>"{b.caption}"</div>}
      </div>
      {b.earned && <span style={{ ...small, whiteSpace: 'nowrap' }}>{format(b.earned, 'MMM d')}</span>}
    </div>
  )
}

export default function BadgesView({ drinks, limit, kingWeeks }) {
  const [showShelf, setShowShelf] = useState(false)
  const year = effectiveDay(new Date()).getFullYear()
  const current = useMemo(() => badgesForYear(drinks, year, { limit, kingWeeks }), [drinks, year, limit, kingWeeks])
  const shelf = useMemo(
    () => pastYears(drinks).map(y => badgesForYear(drinks, y, { limit, kingWeeks })),
    [drinks, limit, kingWeeks],
  )
  const oneTime = current.badges.filter(b => !b.secret)
  const secret = current.badges.filter(b => b.secret)
  const count = list => list.filter(b => b.earned).length

  return (
    <>
      {year < FIRST_SEASON
        ? <div style={{ ...sectionLabel, marginTop: 0 }}>{year} preseason · real season starts Jan 1</div>
        : <div style={{ ...sectionLabel, marginTop: 0 }}>{year} tracks</div>}
      {current.tracks.map(t => <Track key={t.id} t={t} />)}

      <div style={sectionLabel}>One-time · {count(oneTime)} of {oneTime.length}</div>
      {[...oneTime].sort((a, b) => (b.earned ? 1 : 0) - (a.earned ? 1 : 0)).map(b => <Badge key={b.id} b={b} />)}

      <div style={sectionLabel}>Secret · {count(secret)} of {secret.length}</div>
      {[...secret].sort((a, b) => (b.earned ? 1 : 0) - (a.earned ? 1 : 0)).map(b => <Badge key={b.id} b={b} />)}

      <button onClick={() => setShowShelf(s => !s)} style={{ background: 'none', border: 'none', color: 'var(--text3)', fontSize: 12, cursor: 'pointer', padding: '10px 0 0' }}>
        {showShelf ? 'Trophy shelf ▴' : 'Trophy shelf ▾'}
      </button>
      {showShelf && (shelf.length ? shelf.map(s => (
        <div key={s.year} style={{ ...row, flexWrap: 'wrap', gap: 6 }}>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 15, color: 'var(--gold)', marginRight: 4 }}>{s.year}</span>
          {s.tracks.map(t => <span key={t.id} style={small}>{t.emoji} {t.level ? `Lvl ${t.level}` : '—'}</span>)}
          <span style={{ ...small, width: '100%' }}>
            {s.badges.filter(b => b.earned).map(b => b.emoji).join(' ') || 'No badges'} · {count(s.badges)} badge{count(s.badges) === 1 ? '' : 's'}
          </span>
        </div>
      )) : <div style={{ ...small, marginTop: 6 }}>Past years land here after Jan 1.</div>)}
      <div style={{ ...small, marginTop: 10 }}>Badges reset every Jan 1 · only you see yours</div>
    </>
  )
}
