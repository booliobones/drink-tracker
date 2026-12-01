import { startOfWeek, addDays, isSameDay } from 'date-fns'
import { effectiveDay } from '../utils/dayBoundary'

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']

export default function WeekFrequencyTable({ drinks, compact }) {
  const today = effectiveDay(new Date())
  const weekStart = startOfWeek(today, { weekStartsOn: 1 })
  const days = DAYS.map((label, i) => {
    const date = addDays(weekStart, i)
    const count = drinks.filter(d => isSameDay(effectiveDay(d.timestamp), date)).length
    return { label, count, isToday: isSameDay(date, today) }
  })
  const drankDays = days.filter(d => d.count > 0).length

  return (
    <div>
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: compact ? 4 : 8 }}>
        {days.map(d => (
          <div key={d.label} style={{
            display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6,
            padding: compact ? '6px 0' : '10px 0',
            borderRadius: 'var(--radius-sm)',
            background: d.isToday ? 'rgba(212,160,23,0.12)' : 'transparent',
            border: '1px solid', borderColor: d.isToday ? 'var(--gold)' : 'transparent',
          }}>
            <span style={{ fontSize: compact ? 10 : 11, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '0.5px' }}>{d.label}</span>
            <span style={{
              width: compact ? 8 : 10, height: compact ? 8 : 10, borderRadius: '50%',
              background: d.count > 0 ? 'var(--gold)' : 'var(--bg3)',
              border: d.count > 0 ? 'none' : '1px solid var(--border)',
            }} />
            <span style={{ fontFamily: 'var(--font-display)', fontSize: compact ? 16 : 20, fontWeight: 700, color: d.count > 0 ? 'var(--text)' : 'var(--text3)' }}>{d.count}</span>
          </div>
        ))}
      </div>
      <div style={{ marginTop: compact ? 10 : 14, textAlign: 'center', fontSize: compact ? 12 : 13, color: 'var(--text2)' }}>
        {drankDays} of 7 days
      </div>
    </div>
  )
}
