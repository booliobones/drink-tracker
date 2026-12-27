import { useEffect, useMemo, useState } from 'react'
import { createPortal } from 'react-dom'
import { format } from 'date-fns'
import { badgesForYear, pastYears, FIRST_SEASON, almostThere, isInProgress, nowOf } from '../utils/badges'
import { effectiveDay } from '../utils/dayBoundary'
import { newKeys, markSeen } from '../utils/badgeSeen'

const sectionLabel = { fontSize: 11, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', margin: '14px 0 8px' }
const row = { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', marginBottom: 6, borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)' }
const small = { fontSize: 11, color: 'var(--text3)' }

// A level track as a small tile: emoji, level and a bar toward the next level. Tap for the ladder.
function Track({ t, onOpen, isNew }) {
  const goal = t.next ?? t.levels[t.levels.length - 1][0]
  const pct = Math.min(100, (t.value / goal) * 100)
  return (
    <button onClick={onOpen} aria-label={`${t.name}, level ${t.level}`} style={{
      position: 'relative', display: 'flex', flexDirection: 'column', gap: 5, padding: '9px 8px 8px', cursor: 'pointer', textAlign: 'left',
      background: 'transparent', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', fontFamily: 'var(--font-body)', minWidth: 0,
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 4, whiteSpace: 'nowrap' }}>
        <span style={{ fontSize: 16, lineHeight: 1 }}>{t.emoji}</span>
        <span style={{ fontSize: 12, fontWeight: 700, color: t.level ? 'var(--gold)' : 'var(--text3)', flex: 1 }}>Lvl {t.level}</span>
        <span style={{ fontSize: 8, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.3px' }}>{t.best ? 'Best' : 'Total'}</span>
      </div>
      <div style={{ background: 'var(--bg3)', borderRadius: 99, height: 4, overflow: 'hidden' }}>
        <div style={{ width: `${pct}%`, height: '100%', background: 'var(--gold)', borderRadius: 99 }} />
      </div>
      <span style={{ ...small, fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
        {t.value.toLocaleString()}{t.next ? ` / ${t.next.toLocaleString()}` : ' · max'}
      </span>
      {isNew && <span style={{ position: 'absolute', top: 4, right: 4, fontSize: 8, fontWeight: 700, letterSpacing: '0.5px', color: 'var(--bg)', background: 'var(--gold)', borderRadius: 4, padding: '1px 4px' }}>NEW</span>}
    </button>
  )
}

// Pop-up card centered on screen. Rendered on <body> so the page's fade-in animation can't pin it
// to the page instead of the screen. Tap anywhere to close.
export function Popup({ onClose, gold, green, children }) {
  return createPortal(
    <div onClick={onClose} style={{ position: 'fixed', inset: 0, zIndex: 60, background: 'rgba(0,0,0,0.6)', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 24 }}>
      <div className="fade-up" style={{ width: '100%', maxWidth: 320, background: 'var(--card)', border: `1px solid ${green ? 'var(--green)' : gold ? 'var(--gold)' : 'var(--border)'}`, borderRadius: 'var(--radius)', padding: '24px 20px 18px', textAlign: 'center', boxShadow: '0 12px 32px rgba(0,0,0,0.5)' }}>
        {children}
        <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 14 }}>Tap anywhere to close</div>
      </div>
    </div>,
    document.body,
  )
}

// A level track's full ladder. Captions for levels not reached yet stay hidden.
function TrackCard({ t, onClose }) {
  return (
    <Popup onClose={onClose} gold={t.level > 0}>
      <div style={{ fontSize: 44, lineHeight: 1 }}>{t.emoji}</div>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, color: 'var(--text)', marginTop: 10 }}>
        {t.name} <span style={{ color: t.level ? 'var(--gold)' : 'var(--text3)' }}>· Lvl {t.level}</span>
      </div>
      <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 6, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{t.how} · {t.best ? 'Best' : 'Total'} {t.value.toLocaleString()}</div>
      <div style={{ marginTop: 14, textAlign: 'left', display: 'flex', flexDirection: 'column', gap: 8 }}>
        {t.levels.map(([n, caption], i) => {
          const reached = i < t.level
          return (
            <div key={n} style={{ display: 'grid', gridTemplateColumns: '16px 44px 52px 1fr', gap: 6, alignItems: 'baseline', fontSize: 12, color: reached ? 'var(--text)' : 'var(--text3)' }}>
              <span style={{ color: 'var(--gold)' }}>{reached ? '✓' : ''}</span>
              <span style={{ fontWeight: 700 }}>Lvl {i + 1}</span>
              <span style={{ fontFamily: 'var(--font-mono)' }}>{n.toLocaleString()}</span>
              <span style={{ fontStyle: reached ? 'italic' : 'normal' }}>{reached ? `"${caption}"` : '???'}</span>
            </div>
          )
        })}
      </div>
    </Popup>
  )
}

function BadgeCard({ b, onClose }) {
  const hidden = b.secret && !b.earned
  return (
    <Popup onClose={onClose} green={!!b.earned}>
        <div style={{ fontSize: 52, lineHeight: 1, filter: b.earned ? 'none' : 'grayscale(1)', opacity: b.earned ? 1 : 0.45 }}>{hidden ? '❓' : b.emoji}</div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 20, fontWeight: 700, color: 'var(--text)', marginTop: 12 }}>{b.name}</div>
        <div style={{ fontSize: 14, color: 'var(--text2)', marginTop: 6 }}>
          {hidden ? 'Secret. Keep drinking to find out.' : b.unknown && !b.earned ? `${b.how} · sign in to track` : b.how}
        </div>
        {b.earned && <div style={{ fontSize: 13, color: 'var(--text3)', fontStyle: 'italic', marginTop: 8 }}>"{b.caption}"</div>}
        {!b.earned && !hidden && b.progress && (
          <div style={{ marginTop: 14, textAlign: 'left' }}>
            {b.progress.now > 0 ? (
              <>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12, color: 'var(--gold)', fontWeight: 700, marginBottom: 5 }}>
                  <span>In progress</span>
                  <span style={{ fontFamily: 'var(--font-mono)' }}>{b.progress.now} / {b.progress.goal}</span>
                </div>
                <div style={{ background: 'var(--bg3)', borderRadius: 99, height: 5, overflow: 'hidden' }}>
                  <div style={{ width: `${(b.progress.now / b.progress.goal) * 100}%`, height: '100%', background: 'var(--gold)', borderRadius: 99 }} />
                </div>
              </>
            ) : (
              <div style={{ fontSize: 12, color: 'var(--text3)' }}>Not in progress right now</div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11, color: 'var(--text3)', marginTop: 6 }}>
              <span>{b.progress.goal} {b.progress.unit}</span>
              {b.progress.value > 0 && <span>Best this year {b.progress.value}</span>}
            </div>
          </div>
        )}
        <div style={{ fontSize: 11, color: b.earned ? 'var(--green)' : 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700, marginTop: 14 }}>
          {b.earned ? `Earned ${format(b.earned, 'MMM d')}` : 'Locked'}
        </div>
    </Popup>
  )
}


// The 3 locked badges you could finish soonest: live progress only, most done first.
function AlmostThere({ list }) {
  const [open, setOpen] = useState(null)
  const close = almostThere(list)
  if (!close.length) return null
  const picked = close.find(b => b.id === open)
  return (
    <>
      <div style={sectionLabel}>Almost there</div>
      {close.map(b => (
        <button key={b.id} onClick={() => setOpen(b.id)} style={{ ...row, width: '100%', background: 'transparent', cursor: 'pointer', textAlign: 'left', fontFamily: 'var(--font-body)', gap: 8 }}>
          <span style={{ fontSize: [...b.emoji].length > 3 ? 13 : 20, lineHeight: 1, whiteSpace: 'nowrap', minWidth: 30, flexShrink: 0, textAlign: 'center' }}>{b.emoji}</span>
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', gap: 5 }}>
            <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
              <span style={{ fontSize: 14, color: 'var(--text)', flex: 1, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.name}</span>
              <span style={{ ...small, fontFamily: 'var(--font-mono)', whiteSpace: 'nowrap' }}>{b.progress.now.toLocaleString()} / {b.progress.goal.toLocaleString()}</span>
            </div>
            <div style={{ background: 'var(--bg3)', borderRadius: 99, height: 4, overflow: 'hidden' }}>
              <div style={{ width: `${nowOf(b) * 100}%`, height: '100%', background: 'var(--gold)', borderRadius: 99 }} />
            </div>
            <span style={{ ...small, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{b.progress.unit}</span>
          </div>
          <span style={{ color: 'var(--text3)', fontSize: 18, lineHeight: 1 }}>›</span>
        </button>
      ))}
      {picked && <BadgeCard b={picked} onClose={() => setOpen(null)} />}
    </>
  )
}

// Badges as a uniform grid: earned first (newest first) in color, locked greyed out, secret ones as ❓.
// Tap any tile for its details.
// Collapsed to `rows` rows of 3 until "Show all" is tapped.
function BadgeSection({ label, list, rows, fresh }) {
  const [open, setOpen] = useState(null)
  const [expanded, setExpanded] = useState(false)
  const earned = list.filter(b => b.earned).sort((a, b) => b.earned - a.earned)
  // Earned (newest first), then in progress, then locked, each easiest to hardest.
  const tiles = [...earned, ...list.filter(b => !b.earned && isInProgress(b, list)), ...list.filter(b => !b.earned && !isInProgress(b, list))]
  const picked = tiles.find(b => b.id === open)
  return (
    <>
      <div style={sectionLabel}>{label} · {earned.length} of {list.length}</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 8 }}>
        {(rows && !expanded ? tiles.slice(0, rows * 3) : tiles).map(b => {
          const hidden = b.secret && !b.earned
          const active = open === b.id
          const pct = nowOf(b), close = isInProgress(b, list), isNew = !!b.earned && fresh?.has(b.id)
          return (
            <button key={b.id} onClick={() => setOpen(o => (o === b.id ? null : b.id))} style={{
              position: 'relative', overflow: 'hidden',
              display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4, padding: '10px 4px 8px',
              cursor: 'pointer', borderRadius: 'var(--radius-sm)', fontFamily: 'var(--font-body)',
              background: active ? 'var(--bg3)' : 'transparent',
              border: `1px ${close && !active ? 'dashed' : 'solid'} ${active ? 'var(--text2)' : b.earned ? 'var(--green)' : close ? 'var(--gold)' : 'var(--border)'}`,
            }}>
              <span style={{ fontSize: 26, lineHeight: 1, whiteSpace: 'nowrap', filter: b.earned ? 'none' : 'grayscale(1)', opacity: b.earned ? 1 : close ? 0.65 : 0.4 }}>
                {hidden ? '❓' : b.emoji}
              </span>
              <span style={{
                fontSize: 11, lineHeight: 1.2, textAlign: 'center', color: b.earned ? 'var(--text)' : 'var(--text3)',
                display: '-webkit-box', WebkitLineClamp: 2, WebkitBoxOrient: 'vertical', overflow: 'hidden',
              }}>{b.name}</span>
              {close && <span style={{ position: 'absolute', left: 0, bottom: 0, height: 3, width: `${pct * 100}%`, background: 'var(--gold)' }} />}
              {isNew && <span style={{ position: 'absolute', top: 4, right: 4, fontSize: 8, fontWeight: 700, letterSpacing: '0.5px', color: 'var(--bg)', background: 'var(--gold)', borderRadius: 4, padding: '1px 4px' }}>NEW</span>}
            </button>
          )
        })}
      </div>
      {rows && tiles.length > rows * 3 && (
        <button onClick={() => setExpanded(e => !e)} style={{ width: '100%', background: 'none', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text2)', fontSize: 12, padding: '8px 0', cursor: 'pointer', fontFamily: 'var(--font-body)' }}>
          {expanded ? 'Show less ▴' : `Show all ${tiles.length} ▾`}
        </button>
      )}
      {picked && <BadgeCard b={picked} onClose={() => setOpen(null)} />}
    </>
  )
}

// readOnly: showing someone else's badges (admin view), so never touch this phone's new-badge dot.
export default function BadgesView({ drinks, limit, kingWeeks, readOnly = false }) {
  const [showShelf, setShowShelf] = useState(false)
  const [openTrack, setOpenTrack] = useState(null)
  const year = effectiveDay(new Date()).getFullYear()
  const current = useMemo(() => badgesForYear(drinks, year, { limit, kingWeeks }), [drinks, year, limit, kingWeeks])
  const shelf = useMemo(
    () => pastYears(drinks).map(y => badgesForYear(drinks, y, { limit, kingWeeks })),
    [drinks, limit, kingWeeks],
  )
  // What's new this visit stays tagged until you leave; opening the tab clears the dots.
  const [fresh] = useState(() => {
    if (readOnly) return new Set()
    try { return new Set(newKeys(drinks, limit)) } catch { return new Set() }
  })
  useEffect(() => {
    if (readOnly) return
    try { markSeen() } catch { /* badges are a bonus */ }
  }, [drinks, limit, readOnly])
  const oneTime = current.badges.filter(b => !b.secret)
  const secret = current.badges.filter(b => b.secret)
  const count = list => list.filter(b => b.earned).length

  return (
    <>
      {year < FIRST_SEASON && <div style={{ ...sectionLabel, marginTop: 0 }}>{year} preseason · real season starts Jan 1</div>}
      <AlmostThere list={oneTime} />

      <div style={sectionLabel}>Levels</div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8, marginBottom: 8 }}>
        {current.tracks.map(t => <Track key={t.id} t={t} isNew={!!t.level && fresh.has(`${t.id}:${t.level}`)} onOpen={() => setOpenTrack(t.id)} />)}
      </div>
      {openTrack && <TrackCard t={current.tracks.find(t => t.id === openTrack)} onClose={() => setOpenTrack(null)} />}

      <BadgeSection label="One-time" list={oneTime} rows={3} fresh={fresh} />
      <BadgeSection label="Secret" list={secret} fresh={fresh} />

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
