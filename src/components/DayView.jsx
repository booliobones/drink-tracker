import { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { addDays, format, isSameDay } from 'date-fns'
import { effectiveDay, wallClock, DAY_CUTOFF_HOURS } from '../utils/dayBoundary'
import { DRINK_TYPES, DRINK_COLORS } from '../utils/drinkTypes'

const CUTOFF_LABEL = `${DAY_CUTOFF_HOURS % 12 || 12}${DAY_CUTOFF_HOURS < 12 ? 'am' : 'pm'}`

const TICK_HOURS = new Set([2, 8, 14, 20, 0])
const card = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }

const shortHour = h => h === 0 ? '12a' : h < 12 ? `${h}a` : h === 12 ? '12p' : `${h - 12}p`
const longHour = h => format(new Date(2000, 0, 1, h), 'h a')

// The axis runs from the 6am cutoff to the next 6am, so a night out stays on one chart.
function hourlyBuckets(dayDrinks) {
  const buckets = Array.from({ length: 24 }, (_, i) => {
    const hour = (DAY_CUTOFF_HOURS + i) % 24
    const b = { key: i, hour, tick: TICK_HOURS.has(hour) ? shortHour(hour) : '', total: 0 }
    DRINK_TYPES.forEach(t => { b[t] = 0 })
    return b
  })
  dayDrinks.forEach(d => {
    const b = buckets[(wallClock(d).getHours() - DAY_CUTOFF_HOURS + 24) % 24]
    b[d.type] = (b[d.type] || 0) + 1
    b.total++
  })
  return buckets
}

export function StackTooltip({ active, payload, title }) {
  if (!active || !payload?.length) return null
  const b = payload[0].payload
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, padding: '10px 14px', fontSize: 13 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 14, marginBottom: 6, color: 'var(--text)' }}>
        {title(b)}
      </div>
      {b.total === 0 ? (
        <div style={{ color: 'var(--text3)' }}>No drinks</div>
      ) : DRINK_TYPES.filter(t => b[t] > 0).map(t => (
        <div key={t} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, color: DRINK_COLORS[t] }}>
          <span style={{ textTransform: 'capitalize' }}>{t}</span>
          <span style={{ fontWeight: 600 }}>{b[t]}</span>
        </div>
      ))}
    </div>
  )
}

export default function DayView({ drinks }) {
  const today = effectiveDay(new Date())
  const [day, setDay] = useState(() => {
    const days = drinks.map(d => effectiveDay(d)).filter(d => d <= today)
    return days.length ? new Date(Math.max(...days)) : today
  })

  const dayDrinks = drinks
    .filter(d => isSameDay(effectiveDay(d), day))
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
  const data = hourlyBuckets(dayDrinks)
  const total = dayDrinks.length
  const canGoForward = day < today

  const first = total ? wallClock(dayDrinks[0]) : null
  const last = total ? wallClock(dayDrinks[total - 1]) : null
  const spanHours = total > 1 ? (new Date(dayDrinks[total - 1].timestamp) - new Date(dayDrinks[0].timestamp)) / 3600e3 : 0
  // Floor the span at an hour so a quick round of shots doesn't read as 20 drinks/hour.
  const pace = total > 1 ? (total / Math.max(spanHours, 1)).toFixed(1) : null

  const stats = [
    { label: 'Drinks', value: total },
    { label: 'Pace', value: pace ? `${pace}/hr` : '—' },
    { label: 'First', value: first ? format(first, 'h:mm a') : '—' },
    { label: 'Last', value: last ? format(last, 'h:mm a') : '—' },
  ]

  return (
    <>
      <div style={{ ...card, borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px' }}>
        <button onClick={() => setDay(d => addDays(d, -1))} style={{ background: 'none', border: 'none', color: 'var(--gold)', fontSize: 22, cursor: 'pointer', padding: '0 8px' }}>‹</button>
        {/* Tapping the label opens the native date picker (an invisible date input sits on top). */}
        <label style={{ position: 'relative', fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--text)', cursor: 'pointer' }}>
          {isSameDay(day, today) ? 'Today' : format(day, day.getFullYear() === today.getFullYear() ? 'EEE, MMM d' : 'EEE, MMM d, yyyy')}
          <span style={{ fontSize: 11, color: 'var(--gold)', marginLeft: 6 }}>▾</span>
          <input
            type="date"
            aria-label="Pick a day"
            onClick={e => { try { e.currentTarget.showPicker?.() } catch { /* not supported */ } }}
            value={format(day, 'yyyy-MM-dd')}
            max={format(today, 'yyyy-MM-dd')}
            onChange={e => {
              if (!e.target.value) return
              const [y, m, d] = e.target.value.split('-').map(Number)
              const picked = new Date(y, m - 1, d)
              setDay(picked > today ? today : picked)
            }}
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', opacity: 0, cursor: 'pointer' }}
          />
        </label>
        <button onClick={() => canGoForward && setDay(d => addDays(d, 1))} style={{ background: 'none', border: 'none', color: canGoForward ? 'var(--gold)' : 'var(--text3)', fontSize: 22, cursor: canGoForward ? 'pointer' : 'default', padding: '0 8px' }}>›</button>
      </div>

      <div style={{ ...card, padding: '20px 8px 12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginBottom: 16, paddingLeft: 12, paddingRight: 12 }}>
          <div style={{ fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px' }}>Drinks by Hour</div>
          <div style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'var(--font-mono)' }}>{CUTOFF_LABEL} – {CUTOFF_LABEL}</div>
        </div>
        <ResponsiveContainer width="100%" height={200}>
          <BarChart data={data} barCategoryGap="15%">
            <XAxis dataKey="key" tickFormatter={k => data[k].tick} interval={0}
              tick={{ fill: 'var(--text3)', fontSize: 10, fontFamily: 'DM Sans' }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: 'var(--text3)', fontSize: 10, fontFamily: 'DM Sans' }} axisLine={false} tickLine={false} width={24} />
            <Tooltip content={<StackTooltip title={b => `${longHour(b.hour)} – ${longHour((b.hour + 1) % 24)}`} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            {DRINK_TYPES.map(type => (
              <Bar key={type} dataKey={type} stackId="a" fill={DRINK_COLORS[type]}
                radius={type === 'shot' ? [3, 3, 0, 0] : [0, 0, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
        {total === 0 && <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--text3)', marginTop: 4 }}>No drinks this day 🌿</div>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {stats.map(s => (
          <div key={s.label} style={{ ...card, padding: '16px', textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: s.label === 'Drinks' ? 34 : 24, fontWeight: 900, color: 'var(--gold)', lineHeight: 1.1 }}>{s.value}</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>{s.label}</div>
          </div>
        ))}
      </div>
    </>
  )
}
