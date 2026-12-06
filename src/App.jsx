import { useState, useCallback } from 'react'
import LogScreen from './components/LogScreen.jsx'
import WeekScreen from './components/WeekScreen.jsx'
import HistoryScreen from './components/HistoryScreen.jsx'
import SettingsScreen from './components/SettingsScreen.jsx'
import ReportsScreen from './components/ReportsScreen.jsx'
import LeaderboardScreen from './components/LeaderboardScreen.jsx'
import { caloriesThisYear, caloriesToDaysOfFood } from './utils/calories.js'
import { useSync } from './sync/useSync.js'
import { recordDeletion } from './sync/sync.js'

const NAV = [
  { id: 'log', label: 'Log', icon: '🥂' },
  { id: 'week', label: 'This Week', icon: '📊' },
  { id: 'history', label: 'History', icon: '📅' },
  { id: 'reports', label: 'Reports', icon: '📈' },
  { id: 'leaderboard', label: 'Leaderboard', icon: '🏆' },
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

  const yearCalories = caloriesThisYear(drinks)
  const daysOfFood = caloriesToDaysOfFood(yearCalories)

  const sync = useSync(drinks, setDrinks)

  const addDrink = (drink) => setDrinks(prev => [...prev, { id: Date.now(), ...drink, timestamp: new Date().toISOString() }])
  const deleteDrink = (id) => {
    recordDeletion(id)
    setDrinks(prev => prev.filter(d => d.id !== id))
  }

  const screens = { log: LogScreen, week: WeekScreen, history: HistoryScreen, reports: ReportsScreen, leaderboard: LeaderboardScreen, settings: SettingsScreen }
  const Screen = screens[tab]

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', background: 'var(--bg)' }}>
      <header style={{
        padding: '12px 20px 10px',
        borderBottom: '1px solid var(--border)',
        background: 'var(--bg)',
        flexShrink: 0,
      }}>
        {/* Calories this year */}
        <div style={{ display: 'flex', alignItems: 'baseline', gap: 8 }}>
          <span style={{
            fontFamily: 'var(--font-display)',
            fontSize: 36,
            fontWeight: 900,
            color: 'var(--gold)',
            lineHeight: 1,
          }}>{yearCalories.toLocaleString()}</span>
          <span style={{
            fontSize: 11,
            color: 'var(--text3)',
            textTransform: 'uppercase',
            letterSpacing: '1px',
            lineHeight: 1,
          }}>cal this year</span>
        </div>
        <div style={{
          fontSize: 12,
          color: 'var(--red)',
          fontWeight: 600,
          marginTop: 3,
        }}>
          ⚠️ that's {daysOfFood.toFixed(1)} days of food, just from drinking
        </div>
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