import { format, isSameDay, isSameWeek, subDays } from 'date-fns'
import { effectiveDay } from '../utils/dayBoundary'
import { DRINK_EMOJI, DRINK_COLORS } from '../utils/drinkTypes'

function groupByDay(drinks) {
  const groups = {}
  ;[...drinks].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).forEach(d => {
    const day = effectiveDay(d.timestamp)
    const key = format(day, 'yyyy-MM-dd')
    if (!groups[key]) groups[key] = { date: day, items: [] }
    groups[key].items.push(d)
  })
  return Object.values(groups)
}
function dayLabel(date) {
  const today = effectiveDay(new Date())
  if (isSameDay(date, today)) return 'Today'
  if (isSameDay(date, subDays(today, 1))) return 'Yesterday'
  if (isSameWeek(date, today, { weekStartsOn: 1 })) return format(date, 'EEEE')
  return format(date, 'EEEE, MMM d')
}
export default function HistoryScreen({ drinks, deleteDrink }) {
  const groups = groupByDay(drinks)
  if (!drinks.length) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: 12, color: 'var(--text3)' }}>
      <span style={{ fontSize: 48 }}>📋</span>
      <p style={{ fontSize: 16 }}>No drinks logged yet</p>
    </div>
  )
  return (
    <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }} className="fade-up">
      {groups.map(group => (
        <div key={format(group.date, 'yyyy-MM-dd')}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, fontWeight: 700, color: 'var(--text)' }}>{dayLabel(group.date)}</span>
            <span style={{ background: 'var(--bg3)', borderRadius: 99, padding: '2px 10px', fontSize: 12, color: 'var(--text3)' }}>{group.items.length} drink{group.items.length !== 1 ? 's' : ''}</span>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {group.items.map(drink => (
              <div key={drink.id} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderLeft: `3px solid ${DRINK_COLORS[drink.type]}`, borderRadius: 'var(--radius-sm)', padding: '14px 16px', display: 'flex', alignItems: 'center', gap: 12 }}>
                <span style={{ fontSize: 24, flexShrink: 0 }}>{DRINK_EMOJI[drink.type]}</span>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 14, fontWeight: 500, color: 'var(--text)', textTransform: 'capitalize' }}>{drink.type}</div>
                  {drink.description && <div style={{ fontSize: 13, color: 'var(--text2)', marginTop: 2, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{drink.description}</div>}
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8, flexShrink: 0 }}>
                  <span style={{ fontSize: 12, color: 'var(--text3)' }}>{format(new Date(drink.timestamp), 'h:mm a')}</span>
                  <button onClick={() => deleteDrink(drink.id)} style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text3)', fontSize: 14, padding: '2px 4px' }}>✕</button>
                </div>
              </div>
            ))}
          </div>
        </div>
      ))}
    </div>
  )
}
