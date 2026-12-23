import { useState, useCallback, useEffect } from 'react'
import LogScreen from './components/LogScreen.jsx'
import HistoryScreen from './components/HistoryScreen.jsx'
import SettingsScreen from './components/SettingsScreen.jsx'
import ReportsScreen from './components/ReportsScreen.jsx'
import LeaderboardScreen from './components/LeaderboardScreen.jsx'
import { headerStats } from './utils/headerStats.js'
import { useSync } from './sync/useSync.js'
import { recordDeletion } from './sync/sync.js'

const HEADER_STAT_KEY = 'sip_header_stat'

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

  // Header stat rotates: a different one each time the app opens, and tapping it cycles.
  const stats = headerStats(drinks)
  const [statPick, setStatPick] = useState(() => Number(localStorage.getItem(HEADER_STAT_KEY) || -1) + 1)
  useEffect(() => { localStorage.setItem(HEADER_STAT_KEY, String(statPick)) }, [statPick])
  const statIndex = statPick % stats.length
  const stat = stats[statIndex]
  const nextStat = () => setStatPick(i => i + 1)

  const sync = useSync(drinks, setDrinks)

  const addDrink = (drink) => setDrinks(prev => [...prev, { id: Date.now(), timestamp: new Date().toISOString(), ...drink }])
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
        <button onClick={nextStat} aria-label="Show another stat" style={{ all: 'unset', display: 'block', width: '100%', cursor: 'pointer' }}>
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
      </header>

      <main style={{ flex: 1, overflowY: 'auto', overflowX: 'hidden' }}>
        <Screen drinks={drinks} settings={settings} setSettings={setSettings} addDrink={addDrink} deleteDrink={deleteDrink} sync={sync} setDrinks={setDrinks} />
      </main>

      <nav style={{ display: 'grid', gridTemplateColumns: `repeat(${NAV.length}, 1fr)`, borderTop: '1px solid var(--border)', background: 'var(--bg2)', flexShrink: 0, height: 'var(--nav-height)', paddingBottom: 'env(safe-area-inset-bottom)' }}>
        {NAV.map(n => (
          <button key={n.id} onClick={() => setTab(n.id)} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 3, border: 'none', background: 'none', cursor: 'pointer', padding: '8px 4px', color: tab === n.id ? 'var(--gold)' : 'var(--text3)', transition: 'color 0.2s', position: 'relative' }}>
            {tab === n.id && <div style={{ position: 'absolute', top: 0, left: '50%', transform: 'translateX(-50%)', width: 32, height: 2, background: 'var(--gold)', borderRadius: '0 0 2px 2px' }} />}
            <span style={{ fontSize: 18 }}>{n.icon}</span>
            <span style={{ fontSize: 9, fontWeight: 500 }}>{n.label}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}