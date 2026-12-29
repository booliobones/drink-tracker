import { useState, useCallback, useEffect, useRef, lazy, Suspense } from 'react'
import LogScreen from './components/LogScreen.jsx'
import HistoryScreen from './components/HistoryScreen.jsx'
import SettingsScreen from './components/SettingsScreen.jsx'
// Reports carries the chart library (about a quarter of the app's code), so it loads separately:
// opening the app doesn't wait for it, and it's fetched in the background shortly after.
const loadReports = () => import('./components/ReportsScreen.jsx')
const ReportsScreen = lazy(loadReports)
import LeaderboardScreen from './components/LeaderboardScreen.jsx'
import { headerStats } from './utils/headerStats.js'
import { WHATS_NEW, LATEST_ID } from './utils/whatsNew.js'
import { useSync, useShareLimit } from './sync/useSync.js'
import { useHasNewBadges } from './utils/badgeSeen.js'
import { recordDeletion } from './sync/sync.js'
import WeeklyRecap, { RECAP_SEEN_KEY } from './components/WeeklyRecap.jsx'
import { recapDue, recapWeek } from './utils/recap.js'

const HEADER_STAT_KEY = 'sip_header_stat'
const WHATS_NEW_SEEN_KEY = 'sip_whats_new_seen'

const NAV = [
  { id: 'log', label: 'Log', icon: '🥂' },
  { id: 'reports', label: 'Reports', icon: '📈' },
  { id: 'leaderboard', label: 'Board', icon: '🏆' },
  { id: 'history', label: 'History', icon: '📅' },
  { id: 'settings', label: 'Settings', icon: '⚙️' },
]

function useLocalStorage(key, defaultVal) {
  const [val, setVal] = useState(() => {
    try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : defaultVal } catch { return defaultVal }
  })
  // Accepts an updater so async sync merges against the latest state instead of a stale copy.
  const save = useCallback((v) => {
    setVal(prev => {
      const next = typeof v === 'function' ? v(prev) : v
      localStorage.setItem(key, JSON.stringify(next))
      return next
    })
  }, [key])
  return [val, save]
}

export default function App() {
  const [tab, setTab] = useState('log')
  const [drinks, setDrinks] = useLocalStorage('sip_drinks', [])
  const [settings, setSettings] = useLocalStorage('sip_settings', { weeklyLimit: 20, weekView: 'count' })
  const hasNewBadges = useHasNewBadges(drinks, settings.weeklyLimit)

  // Header stat rotates: a different one each time the app opens, and tapping it cycles.
  const stats = headerStats(drinks)
  const [statPick, setStatPick] = useState(() => Number(localStorage.getItem(HEADER_STAT_KEY) || -1) + 1)
  useEffect(() => { localStorage.setItem(HEADER_STAT_KEY, String(statPick)) }, [statPick])
  const statIndex = statPick % stats.length
  const stat = stats[statIndex]
  const nextStat = () => setStatPick(i => i + 1)

  const [showWhatsNew, setShowWhatsNew] = useState(false)
  const [showOlderNews, setShowOlderNews] = useState(false)
  const [whatsNewSeen, setWhatsNewSeen] = useState(() => localStorage.getItem(WHATS_NEW_SEEN_KEY))
  // Bottom sheet on phones, centered dialog on wider screens (desktop browsers).
  const [wideScreen, setWideScreen] = useState(false)
  const openWhatsNew = () => {
    setWideScreen(window.matchMedia('(min-width: 600px)').matches)
    setShowWhatsNew(true)
    localStorage.setItem(WHATS_NEW_SEEN_KEY, LATEST_ID)
    setWhatsNewSeen(LATEST_ID)
  }

  const sync = useSync(drinks, setDrinks)
  // Warm up Reports in the background once the first screen is up, so the tab opens instantly.
  useEffect(() => { const t = setTimeout(() => { loadReports().catch(() => {}) }, 3000); return () => clearTimeout(t) }, [])
  useShareLimit(sync.userId, settings.weeklyLimit)

  // Weekly recap: shows itself once per week per phone, a moment after the app opens or comes back
  // to the front (so a phone left open over the weekend still gets Monday's). Reopen it from the Board.
  const [showRecap, setShowRecap] = useState(false)
  const openRecap = useCallback(() => { localStorage.setItem(RECAP_SEEN_KEY, recapWeek().key); setShowRecap(true) }, [setShowRecap])
  const drinksRef = useRef(drinks)
  useEffect(() => { drinksRef.current = drinks }, [drinks])
  useEffect(() => {
    let t
    const check = () => {
      clearTimeout(t)
      t = setTimeout(() => { if (recapDue(drinksRef.current, localStorage.getItem(RECAP_SEEN_KEY))) openRecap() }, 2500)
    }
    const onVisible = () => { if (document.visibilityState === 'visible') check() }
    check()
    document.addEventListener('visibilitychange', onVisible)
    return () => { clearTimeout(t); document.removeEventListener('visibilitychange', onVisible) }
  }, [openRecap])

  // Each drink keeps the time-zone offset it was logged in, so travel never shifts its day or time.
  const addDrink = (drink) => setDrinks(prev => {
    const d = { id: Date.now(), timestamp: new Date().toISOString(), ...drink }
    return [...prev, { ...d, tzOffset: Number.isFinite(d.tzOffset) ? d.tzOffset : new Date(d.timestamp).getTimezoneOffset() }]
  })
  const deleteDrink = (id) => {
    recordDeletion(id)
    setDrinks(prev => prev.filter(d => d.id !== id))
  }

  const screens = { log: LogScreen, history: HistoryScreen, reports: ReportsScreen, leaderboard: LeaderboardScreen, settings: SettingsScreen }
  const Screen = screens[tab]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg)' }}>
      <header style={{
        padding: '12px 20px 10px',
        borderBottom: '1px solid var(--border)',
        background: 'var(--bg)',
        flexShrink: 0,
      }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 10 }}>
        <button onClick={nextStat} aria-label="Show another stat" style={{ all: 'unset', display: 'block', flex: 1, minWidth: 0, cursor: 'pointer' }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
            <span style={{
              fontFamily: 'var(--font-display)',
              fontSize: 36,
              fontWeight: 900,
              color: 'var(--gold)',
              lineHeight: 1,
            }}>{stat.value}</span>
            <span style={{
              fontSize: 11,
              color: 'var(--text3)',
              textTransform: 'uppercase',
              letterSpacing: '1px',
              lineHeight: 1,
            }}>{stat.unit}</span>
            <span style={{ marginLeft: 'auto', display: 'flex', gap: 4, alignSelf: 'center' }}>
              {stats.map((s, i) => (
                <span key={s.id} style={{ width: 5, height: 5, borderRadius: 99, background: i === statIndex ? 'var(--gold)' : 'var(--border)' }} />
              ))}
            </span>
          </div>
          <div style={{
            fontSize: 12,
            color: 'var(--text2)',
            marginTop: 4,
          }}>
            {stat.caption}
          </div>
        </button>
        <button onClick={openWhatsNew} aria-label="What's new" title="What's new" style={{
          all: 'unset', position: 'relative', cursor: 'pointer', fontSize: 15, lineHeight: 1,
          width: 30, height: 30, display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
          borderRadius: 99, background: 'var(--bg3)', border: '1px solid var(--text3)',
        }}>
          📣
          {whatsNewSeen !== LATEST_ID && (
            <span style={{ position: 'absolute', top: -2, right: -2, width: 8, height: 8, borderRadius: 99, background: 'var(--red)', border: '1px solid var(--bg)' }} />
          )}
        </button>
        </div>
      </header>

      {showWhatsNew && (
        <div onClick={() => setShowWhatsNew(false)} style={{ position: 'fixed', inset: 0, background: 'rgba(0,0,0,0.6)', zIndex: 50, display: 'flex', alignItems: wideScreen ? 'center' : 'flex-end', justifyContent: 'center', padding: wideScreen ? 20 : 0 }}>
          <div onClick={e => e.stopPropagation()} style={{
            background: 'var(--card)', border: '1px solid var(--border)', borderRadius: wideScreen ? 'var(--radius)' : 'var(--radius) var(--radius) 0 0',
            width: '100%', maxWidth: 480, maxHeight: '75vh', overflowY: 'auto', padding: '18px 20px 28px',
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <span style={{ fontFamily: 'var(--font-display)', fontSize: 18, color: 'var(--text)' }}>What's new</span>
              <button onClick={() => setShowWhatsNew(false)} aria-label="Close" style={{ background: 'none', border: 'none', color: 'var(--text3)', fontSize: 20, cursor: 'pointer' }}>✕</button>
            </div>
            {WHATS_NEW.slice(0, showOlderNews ? WHATS_NEW.length : 1).map(entry => (
              <div key={entry.id} style={{ marginBottom: 16 }}>
                <div style={{ fontSize: 11, color: 'var(--gold)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 6 }}>{entry.date}</div>
                {entry.items.map(item => (
                  <div key={item} style={{ fontSize: 13, color: 'var(--text2)', lineHeight: 1.5, marginBottom: 6 }}>{item}</div>
                ))}
              </div>
            ))}
            {WHATS_NEW.length > 1 && (
              <button onClick={() => setShowOlderNews(o => !o)} style={{ background: 'none', border: 'none', color: 'var(--text3)', fontSize: 12, cursor: 'pointer', padding: 0 }}>
                {showOlderNews ? 'Hide earlier updates ▴' : 'Earlier updates ▾'}
              </button>
            )}
          </div>
        </div>
      )}

      {showRecap && (
        <WeeklyRecap drinks={drinks} limit={settings.weeklyLimit} sync={sync}
          onClose={() => setShowRecap(false)} onSeeBoard={() => { setShowRecap(false); setTab('leaderboard') }} />
      )}

      <main style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
        <Suspense fallback={<div style={{ padding: 24, fontSize: 12, color: 'var(--text3)' }}>Loading…</div>}>
          <Screen drinks={drinks} settings={settings} setSettings={setSettings} addDrink={addDrink} deleteDrink={deleteDrink} sync={sync} setDrinks={setDrinks} openRecap={openRecap} />
        </Suspense>
      </main>

      <nav style={{ display: 'grid', gridTemplateColumns: `repeat(${NAV.length}, 1fr)`, borderTop: '1px solid var(--border)', background: 'var(--bg2)', flexShrink: 0, height: 'var(--nav-height)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {NAV.map(n => (
          <button key={n.id} onClick={() => setTab(n.id)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, border: 'none', background: 'none', cursor: 'pointer', padding: '8px 4px', color: tab === n.id ? 'var(--gold)' : 'var(--text3)', transition: 'color 0.2s', position: 'relative' }}>
            {tab === n.id && <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 32, height: 2, background: 'var(--gold)', borderRadius: '0 0 2px 2px' }} />}
            <span style={{ fontSize: 18, position: 'relative' }}>{n.icon}{n.id === 'leaderboard' && hasNewBadges && <span aria-label="new badge" style={{ position: 'absolute', top: -1, right: -5, width: 7, height: 7, borderRadius: 99, background: 'var(--gold)', boxShadow: '0 0 0 2px var(--bg2)' }} />}</span>
            <span style={{ fontSize: 9, fontWeight: 500 }}>{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}