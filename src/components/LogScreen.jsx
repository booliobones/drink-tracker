import { useState, useRef } from 'react'
import { createPortal } from 'react-dom'
import { startOfWeek, format, subHours } from 'date-fns'
import { effectiveDay } from '../utils/dayBoundary'
import WeekFrequencyTable from './WeekFrequencyTable'
import { newUnlocks } from '../utils/badges'
import { markSeen } from '../utils/badgeSeen'

const DRINK_TYPES = [
  { id: 'beer', label: 'Beer', emoji: '🍺', color: '#d4a017' },
  { id: 'wine', label: 'Wine', emoji: '🍷', color: '#8b2252' },
  { id: 'cocktail', label: 'Cocktail', emoji: '🍸', color: '#2980b9' },
  { id: 'shot', label: 'Shot', emoji: '🥃', color: '#c0392b' },
]

function getStatusMessage(remaining, limit) {
  const over = -remaining

  if (remaining > 3)   return { text: `${remaining} drinks remaining`, color: 'var(--text2)' }
  if (remaining === 3) return { text: `${remaining} drinks remaining — fun week huh?`, color: 'var(--text2)' }
  if (remaining === 2) return { text: `${remaining} drinks remaining — stopping now would be noble`, color: 'var(--text2)' }
  if (remaining === 1) return { text: `${remaining} drink remaining — I dare you to stop right here`, color: 'var(--amber)' }
  if (remaining === 0) return { text: `\u26a0\ufe0f Limit reached — you realize ${limit} isn't a goal`, color: 'var(--red)' }
  if (over === 1)      return { text: `${over} over limit — you'll regret this tomorrow`, color: 'var(--red)' }
  if (over === 2)      return { text: `${over} over limit — what's the point of setting a limit?`, color: 'var(--red)' }
  if (over === 3)      return { text: `${over} over limit — drinking isn't a personality trait`, color: 'var(--red)' }
  if (over === 4)      return { text: `${over} over limit — FUCKING STOP!`, color: 'var(--red)' }
  return               { text: `${over} over limit — you're going to die young and alone`, color: 'var(--red)' }
}

export default function LogScreen({ addDrink, drinks, settings, setSettings }) {
  const [selected, setSelected] = useState(null)
  const [description, setDescription] = useState('')
  const [logged, setLogged] = useState(false)
  const [earlier, setEarlier] = useState(false)
  const [when, setWhen] = useState('')
  const [unlocked, setUnlocked] = useState([])
  const unlockTimer = useRef(null)

  const pickedTime = earlier && when ? new Date(when) : null
  const isFuture = pickedTime && pickedTime > new Date()
  const canLog = selected && !logged && (!earlier || (pickedTime && !isFuture))
  const toInputValue = d => format(d, "yyyy-MM-dd'T'HH:mm")

  const weekView = settings.weekView === 'frequency' ? 'frequency' : 'count'
  const weekStart = startOfWeek(effectiveDay(new Date()), { weekStartsOn: 1 })

  const weekCount = drinks.filter(d => effectiveDay(d) >= weekStart).length
  const remaining = settings.weeklyLimit - weekCount
  const pct = Math.min((weekCount / settings.weeklyLimit) * 100, 100)
  const barColor = pct >= 90 ? 'var(--red)' : pct >= 65 ? 'var(--amber)' : 'var(--gold)'
  const status = getStatusMessage(remaining, settings.weeklyLimit)

  const handleLog = () => {
    if (!canLog) return
    const loggedAt = pickedTime || new Date()
    const drink = { id: Date.now(), timestamp: loggedAt.toISOString(), tzOffset: loggedAt.getTimezoneOffset(), type: selected, description: description.trim() }
    let found = []
    try { found = newUnlocks(drinks, drink, { limit: settings.weeklyLimit }) } catch { /* badges are a bonus; never block logging */ }
    addDrink(drink)
    if (found.length) {
      try { markSeen({ year: effectiveDay(drink).getFullYear(), keys: found.map(u => (u.level ? `${u.id}:${u.level}` : u.id)) }) } catch { /* ignore */ }
      setUnlocked(found)
      clearTimeout(unlockTimer.current)
      unlockTimer.current = setTimeout(() => setUnlocked([]), 6000)
    }
    setLogged(true)
    setTimeout(() => { setSelected(null); setDescription(''); setLogged(false); setEarlier(false) }, 1400)
  }

  return (
    <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }} className="fade-up">
      {/* On <body> so the screen's fade-in animation can't pin the banner to the page. */}
      {unlocked.length > 0 && createPortal(
        <button onClick={() => setUnlocked([])} className="fade-up" style={{
          position: 'fixed', top: 'calc(env(safe-area-inset-top, 0px) + 12px)', left: 16, right: 16, zIndex: 50,
          maxWidth: 440, margin: '0 auto', boxSizing: 'border-box', textAlign: 'left', cursor: 'pointer',
          background: 'var(--card)', border: '1px solid var(--gold)', borderRadius: 'var(--radius)',
          padding: '12px 16px', boxShadow: '0 8px 24px rgba(0,0,0,0.45)', fontFamily: 'var(--font-body)',
        }}>
          <div style={{ fontSize: 11, color: 'var(--gold)', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 700, marginBottom: 6 }}>
            🏅 {unlocked.length > 1 ? `${unlocked.length} badges unlocked` : 'Badge unlocked'}
          </div>
          {unlocked.slice(0, 3).map(u => (
            <div key={u.id} style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 4 }}>
              <span style={{ fontSize: 24 }}>{u.emoji}</span>
              <div>
                <div style={{ fontSize: 15, fontWeight: 600, color: 'var(--text)' }}>{u.title}</div>
                {u.how && <div style={{ fontSize: 12, color: 'var(--text2)' }}>{u.how}</div>}
                {u.caption && <div style={{ fontSize: 12, color: 'var(--text3)', fontStyle: 'italic' }}>{u.caption}</div>}
              </div>
            </div>
          ))}
          {unlocked.length > 3 && <div style={{ fontSize: 12, color: 'var(--text3)', marginTop: 6 }}>+{unlocked.length - 3} more on the Board → Badges</div>}
        </button>,
        document.body,
      )}
      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '18px 20px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: 10 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 15, color: 'var(--text2)' }}>This Week</span>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, color: 'var(--text)' }}>
              {weekCount}<span style={{ fontSize: 13, color: 'var(--text2)', marginLeft: 3 }}>/ {settings.weeklyLimit}</span>
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {['count', 'frequency'].map(mode => (
              <button key={mode} onClick={() => setSettings({ ...settings, weekView: mode })} style={{
                fontSize: 11, padding: '4px 10px', borderRadius: 999,
                border: '1px solid', borderColor: weekView === mode ? 'var(--gold)' : 'var(--border)',
                background: weekView === mode ? 'var(--gold)' : 'transparent',
                color: weekView === mode ? '#111' : 'var(--text3)',
                cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 600, textTransform: 'capitalize',
              }}>{mode}</button>
            ))}
          </div>
        </div>
        {weekView === 'frequency' ? (
          <WeekFrequencyTable drinks={drinks} compact />
        ) : (
          <>
            <div style={{ background: 'var(--bg3)', borderRadius: 99, height: 6, overflow: 'hidden' }}>
              <div style={{ width: `${pct}%`, height: '100%', background: barColor, borderRadius: 99, transition: 'width 0.5s ease' }} />
            </div>
            <div style={{ marginTop: 6, fontSize: 13, color: status.color }}>
              {status.text}
            </div>
          </>
        )}
      </div>

      <div>
        <p style={{ fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 14 }}>What are you having?</p>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          {DRINK_TYPES.map(drink => (
            <button key={drink.id} onClick={() => setSelected(drink.id)} style={{ background: selected === drink.id ? `${drink.color}22` : 'var(--card)', border: `2px solid ${selected === drink.id ? drink.color : 'var(--border)'}`, borderRadius: 'var(--radius)', padding: '14px 12px', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, transition: 'all 0.18s ease', transform: selected === drink.id ? 'scale(0.97)' : 'scale(1)' }}>
              <span style={{ fontSize: 30 }}>{drink.emoji}</span>
              <span style={{ fontSize: 14, fontWeight: 500, color: selected === drink.id ? drink.color : 'var(--text2)', fontFamily: 'var(--font-body)' }}>{drink.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div>
        <p style={{ fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 10 }}>Note (optional)</p>
        <input type="text" value={description} onChange={e => setDescription(e.target.value)} placeholder="e.g. IPA at The Crown, birthday toast..." maxLength={80} style={{ width: '100%', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '14px 16px', color: 'var(--text)', fontSize: 15, fontFamily: 'var(--font-body)', outline: 'none' }} />
      </div>

      <div>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: earlier ? 10 : 0 }}>
          <p style={{ fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px' }}>When</p>
          <div style={{ display: 'flex', gap: 6 }}>
            {[['now', 'Now'], ['earlier', 'Earlier']].map(([mode, text]) => {
              const active = (mode === 'earlier') === earlier
              return (
                <button key={mode} onClick={() => {
                  setEarlier(mode === 'earlier')
                  if (mode === 'earlier') setWhen(toInputValue(subHours(new Date(), 1)))
                }} style={{
                  fontSize: 11, padding: '4px 10px', borderRadius: 999,
                  border: '1px solid', borderColor: active ? 'var(--gold)' : 'var(--border)',
                  background: active ? 'var(--gold)' : 'transparent',
                  color: active ? '#111' : 'var(--text3)',
                  cursor: 'pointer', fontFamily: 'var(--font-body)', fontWeight: 600,
                }}>{text}</button>
              )
            })}
          </div>
        </div>
        {earlier && (
          <>
            <input type="datetime-local" value={when} max={toInputValue(new Date())} onChange={e => setWhen(e.target.value)}
              style={{ width: '100%', background: 'var(--card)', border: `1px solid ${isFuture ? 'var(--red)' : 'var(--border)'}`, borderRadius: 'var(--radius-sm)', padding: '14px 16px', color: 'var(--text)', fontSize: 15, fontFamily: 'var(--font-body)', outline: 'none', colorScheme: 'dark' }} />
            {isFuture && <div style={{ fontSize: 12, color: 'var(--red)', marginTop: 6 }}>That's in the future</div>}
          </>
        )}
      </div>

      <button onClick={handleLog} disabled={!canLog} style={{ width: '100%', padding: '17px', borderRadius: 'var(--radius)', border: 'none', background: logged ? 'var(--green)' : canLog ? 'linear-gradient(135deg, var(--gold), var(--amber))' : 'var(--bg3)', color: canLog || logged ? '#111' : 'var(--text3)', fontFamily: 'var(--font-display)', fontSize: 18, fontWeight: 700, cursor: canLog ? 'pointer' : 'default', transition: 'all 0.25s ease' }}>
        {logged ? '✓ Logged!' : pickedTime && !isFuture ? `Log for ${format(pickedTime, 'EEE h:mm a')}` : 'Log Drink'}
      </button>
    </div>
  )
}