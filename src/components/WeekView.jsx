import { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer } from 'recharts'
import { addDays, addWeeks, format, isSameDay, startOfWeek } from 'date-fns'
import { effectiveDay } from '../utils/dayBoundary'
import { DRINK_TYPES, DRINK_COLORS } from '../utils/drinkTypes'
import { StackTooltip } from './DayView'

const card = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)' }

export default function WeekView({ drinks, limit }) {
  const today = effectiveDay(new Date())
  const thisWeek = startOfWeek(today, { weekStartsOn: 1 })
  const [weekStart, setWeekStart] = useState(thisWeek)
  const canGoForward = weekStart < thisWeek

  const data = Array.from({ length: 7 }, (_, i) => {
    const date = addDays(weekStart, i)
    const dayDrinks = drinks.filter(d => isSameDay(effectiveDay(d.timestamp), date))
    const b = { label: format(date, 'EEE'), date, total: dayDrinks.length }
    DRINK_TYPES.forEach(t => { b[t] = dayDrinks.filter(d => d.type === t).length })
    return b
  })
  const total = data.reduce((sum, b) => sum + b.total, 0)
  const drinkingDays = data.filter(b => b.total > 0).length

  const stats = [
    { label: 'Drinks', value: total, sub: `of ${limit}`, color: total > limit ? 'var(--red)' : 'var(--gold)' },
    { label: 'Drinking days', value: drinkingDays, sub: 'of 7', color: 'var(--gold)' },
  ]

  return (
    <>
      <div style={{ ...card, borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 16px' }}>
        <button onClick={() => setWeekStart(w => addWeeks(w, -1))} style={{ background: 'none', border: 'none', color: 'var(--gold)', fontSize: 22, cursor: 'pointer', padding: '0 8px' }}>‹</button>
        <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--text)' }}>
          {canGoForward ? `Week of ${format(weekStart, 'MMM d')}` : 'This week'}
        </span>
        <button onClick={() => canGoForward && setWeekStart(w => addWeeks(w, 1))} style={{ background: 'none', border: 'none', color: canGoForward ? 'var(--gold)' : 'var(--text3)', fontSize: 22, cursor: canGoForward ? 'pointer' : 'default', padding: '0 8px' }}>›</button>
      </div>

      <div style={{ ...card, padding: '20px 8px 12px' }}>
        <div style={{ fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 16, paddingLeft: 12 }}>Drinks by Day</div>
        <ResponsiveContainer width="100%" height={180}>
          <BarChart data={data} barCategoryGap="25%">
            <XAxis dataKey="label" tick={{ fill: 'var(--text3)', fontSize: 11, fontFamily: 'DM Sans' }} axisLine={false} tickLine={false} />
            <YAxis allowDecimals={false} tick={{ fill: 'var(--text3)', fontSize: 10, fontFamily: 'DM Sans' }} axisLine={false} tickLine={false} width={24} />
            <Tooltip content={<StackTooltip title={b => format(b.date, 'EEEE, MMM d')} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
            {DRINK_TYPES.map(type => (
              <Bar key={type} dataKey={type} stackId="a" fill={DRINK_COLORS[type]}
                radius={type === 'shot' ? [4, 4, 0, 0] : [0, 0, 0, 0]} />
            ))}
          </BarChart>
        </ResponsiveContainer>
        {total === 0 && <div style={{ textAlign: 'center', fontSize: 13, color: 'var(--text3)', marginTop: 4 }}>No drinks this week 🌿</div>}
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {stats.map(s => (
          <div key={s.label} style={{ ...card, padding: '16px', textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 34, fontWeight: 900, color: s.color, lineHeight: 1 }}>{s.value}</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>{s.label}</div>
            <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>{s.sub}</div>
          </div>
        ))}
      </div>
    </>
  )
}
