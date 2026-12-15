import { useState } from 'react'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine } from 'recharts'
import {
  startOfWeek, endOfWeek, startOfMonth, endOfMonth,
  format, subWeeks, eachWeekOfInterval, addMonths,
  getMonth, getDate, startOfYear
} from 'date-fns'
import { effectiveDay } from '../utils/dayBoundary'
import { DRINK_TYPES, DRINK_COLORS, DRINK_EMOJI } from '../utils/drinkTypes'
import DayView from './DayView'
import WeekView from './WeekView'
import { reportStats } from '../utils/reportStats'

const VIEWS = [
  { id: 'day', label: 'Day' },
  { id: 'week', label: 'Week' },
  { id: 'month', label: 'Month' },
  { id: 'year', label: 'Year' },
  { id: 'alltime', label: 'All Time' },
]

const ALLTIME_SCROLL_THRESHOLD = 53 // more weeks than a single year view ever shows
const MIN_BAR_PX = 10

function weekRangeFor(view, today, offsetMonth, offsetYear) {
  if (view === '4week') {
    const weekStart = startOfWeek(today, { weekStartsOn: 1 })
    return { start: subWeeks(weekStart, 3), end: today }
  }
  if (view === 'month') {
    const base = addMonths(new Date(today.getFullYear(), today.getMonth(), 1), offsetMonth)
    return { start: startOfMonth(base), end: endOfMonth(base) }
  }
  if (view === 'year') {
    const targetYear = today.getFullYear() + offsetYear
    const start = startOfYear(new Date(targetYear, 0, 1))
    const end = targetYear === today.getFullYear() ? today : new Date(targetYear, 11, 31)
    return { start, end }
  }
  return { start: null, end: today } // alltime: start resolved from earliest drink
}

// Every view buckets by week now, using the 2am-cutoff "effective day" for
// all boundaries so a late-night drink lands in the day/week it was actually
// part of. Returns weekly entries plus the overall date range actually
// covered, so callers can compute range-scoped stats (e.g. distinct
// drinking days) without re-deriving the date math.
function buildData(drinks, view, offsetMonth, offsetYear) {
  const today = effectiveDay(new Date())
  let { start, end } = weekRangeFor(view, today, offsetMonth, offsetYear)

  if (view === 'alltime') {
    if (!drinks.length) return { data: [] }
    const sorted = [...drinks].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
    start = startOfWeek(effectiveDay(sorted[0].timestamp), { weekStartsOn: 1 })
  }

  const weeks = eachWeekOfInterval({ start, end }, { weekStartsOn: 1 })
  const data = weeks.map((ws, i) => {
    const we = endOfWeek(ws, { weekStartsOn: 1 })
    const clampedStart = ws < start ? start : ws
    const clampedEnd = we > end ? end : we
    const wd = drinks.filter(d => { const t = effectiveDay(d.timestamp); return t >= clampedStart && t <= clampedEnd })
    const entry = {
      label: view === 'month' ? `Week ${i + 1}` : format(ws, 'MMM d'),
      month: format(ws, 'MMM'),
      year: format(ws, 'yyyy'),
      isFirstOfMonth: getDate(ws) <= 7,
      isFirstOfYear: getMonth(ws) === 0 && getDate(ws) <= 7,
      total: wd.length,
      weekStart: ws,
      start: clampedStart,
      end: clampedEnd,
    }
    DRINK_TYPES.forEach(t => { entry[t] = wd.filter(d => d.type === t).length })
    return entry
  })

  return { data }
}

const CustomTooltip = ({ active, payload, label, limit }) => {
  if (!active || !payload?.length) return null
  const total = payload.reduce((sum, p) => sum + (p.value || 0), 0)
  const prefix = /^Week \d/.test(label) ? '' : 'Week of '
  return (
    <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, padding: '12px 16px', fontSize: 13 }}>
      <div style={{ fontFamily: 'var(--font-display)', fontSize: 15, marginBottom: 8, color: 'var(--text)' }}>
        {prefix}{label}
      </div>
      {payload.filter(p => p.value > 0).map(p => (
        <div key={p.dataKey} style={{ display: 'flex', justifyContent: 'space-between', gap: 16, color: DRINK_COLORS[p.dataKey], marginBottom: 3 }}>
          <span style={{ textTransform: 'capitalize' }}>{p.dataKey}</span>
          <span style={{ fontWeight: 600 }}>{p.value}</span>
        </div>
      ))}
      <div style={{ borderTop: '1px solid var(--border)', marginTop: 8, paddingTop: 8, display: 'flex', justifyContent: 'space-between', color: total > limit ? 'var(--red)' : 'var(--text)' }}>
        <span>Total</span>
        <span style={{ fontWeight: 700 }}>{total} / {Math.round(limit)}</span>
      </div>
    </div>
  )
}

// Shows month label only on first week of each month (year + all-time views)
const MonthTick = ({ x, y, payload, data }) => {
  const entry = data.find(d => d.label === payload.value)
  if (!entry?.isFirstOfMonth) return null
  return (
    <text x={x} y={y + 14} fill="var(--text3)" fontSize={9} textAnchor="middle" fontFamily="DM Sans">
      {entry.month}
    </text>
  )
}

// Shows year label only on first week of each year (all-time view, multi-year histories)
const YearTick = ({ x, y, payload, data }) => {
  const entry = data.find(d => d.label === payload.value)
  if (!entry?.isFirstOfYear) return null
  return (
    <text x={x} y={y + 14} fill="var(--text3)" fontSize={9} textAnchor="middle" fontFamily="DM Sans">
      {entry.year}
    </text>
  )
}

export default function ReportsScreen({ drinks, settings }) {
  const [view, setView] = useState('week')
  const [weekSpan, setWeekSpan] = useState(1)
  const [offsetMonth, setOffsetMonth] = useState(0)
  const [offsetYear, setOffsetYear] = useState(0)

  if (!drinks.length) return (
    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '60vh', gap: 12, color: 'var(--text3)' }}>
      <span style={{ fontSize: 48 }}>📈</span>
      <p style={{ fontSize: 16 }}>No data yet</p>
      <p style={{ fontSize: 13 }}>Log some drinks to see your reports</p>
    </div>
  )

  const viewSelector = (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
      <div style={{ display: 'grid', gridTemplateColumns: `repeat(${VIEWS.length}, 1fr)`, gap: 8 }}>
        {VIEWS.map(v => (
          <button key={v.id} onClick={() => { setView(v.id); setOffsetMonth(0); setOffsetYear(0) }} style={{
            background: view === v.id ? 'var(--gold)' : 'var(--card)',
            color: view === v.id ? '#111' : 'var(--text2)',
            border: '1px solid',
            borderColor: view === v.id ? 'var(--gold)' : 'var(--border)',
            borderRadius: 'var(--radius-sm)',
            padding: '10px 4px', fontSize: 12, fontWeight: 600,
            fontFamily: 'var(--font-body)', cursor: 'pointer', transition: 'all 0.18s',
          }}>{v.label}</button>
        ))}
      </div>
      {view === 'week' && (
        <div style={{ display: 'flex', justifyContent: 'center', gap: 6 }}>
          {[1, 4].map(n => (
            <button key={n} onClick={() => setWeekSpan(n)} style={{
              fontSize: 11, padding: '4px 12px', borderRadius: 999, cursor: 'pointer',
              border: '1px solid', borderColor: weekSpan === n ? 'var(--gold)' : 'var(--border)',
              background: weekSpan === n ? 'var(--gold)' : 'transparent',
              color: weekSpan === n ? '#111' : 'var(--text3)', fontFamily: 'var(--font-body)', fontWeight: 600,
            }}>{n} wk</button>
          ))}
        </div>
      )}
    </div>
  )

  if (view === 'day' || (view === 'week' && weekSpan === 1)) return (
    <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }} className="fade-up">
      {viewSelector}
      {view === 'day' ? <DayView drinks={drinks} /> : <WeekView drinks={drinks} limit={settings.weeklyLimit} />}
    </div>
  )

  const today = effectiveDay(new Date())
  const rangeView = view === 'week' ? '4week' : view
  const { data } = buildData(drinks, rangeView, offsetMonth, offsetYear)
  const limit = settings.weeklyLimit

  const currentMonthLabel = format(addMonths(new Date(today.getFullYear(), today.getMonth(), 1), offsetMonth), 'MMMM yyyy')
  const currentYearLabel = String(today.getFullYear() + offsetYear)

  const totalInView = data.reduce((sum, w) => sum + w.total, 0)
  const stats = reportStats(data, drinks, limit)

  const typeTotals = {}
  DRINK_TYPES.forEach(t => { typeTotals[t] = data.reduce((sum, w) => sum + (w[t] || 0), 0) })

  const showMonthAxis = view === 'year' || view === 'alltime'
  const showYearAxis = view === 'alltime'
  const tickInterval = view === 'year' ? (Math.floor(data.length / 12) || 0) : 0

  const limitLabel = `${settings.weeklyLimit} / week`
  const barGap = (view === 'year' || view === 'alltime') ? '5%' : '20%'

  const useScroll = view === 'alltime' && data.length > ALLTIME_SCROLL_THRESHOLD
  const chartContentWidth = useScroll ? data.length * MIN_BAR_PX : undefined

  return (
    <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }} className="fade-up">

      {viewSelector}

      {/* Month navigator */}
      {view === 'month' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '10px 16px' }}>
          <button onClick={() => setOffsetMonth(o => o - 1)} style={{ background: 'none', border: 'none', color: 'var(--gold)', fontSize: 22, cursor: 'pointer', padding: '0 8px' }}>‹</button>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--text)' }}>{currentMonthLabel}</span>
          <button onClick={() => setOffsetMonth(o => Math.min(0, o + 1))} style={{ background: 'none', border: 'none', color: offsetMonth < 0 ? 'var(--gold)' : 'var(--text3)', fontSize: 22, cursor: offsetMonth < 0 ? 'pointer' : 'default', padding: '0 8px' }}>›</button>
        </div>
      )}

      {/* Year navigator */}
      {view === 'year' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '10px 16px' }}>
          <button onClick={() => setOffsetYear(o => o - 1)} style={{ background: 'none', border: 'none', color: 'var(--gold)', fontSize: 22, cursor: 'pointer', padding: '0 8px' }}>‹</button>
          <span style={{ fontFamily: 'var(--font-display)', fontSize: 16, color: 'var(--text)' }}>{currentYearLabel}</span>
          <button onClick={() => setOffsetYear(o => Math.min(0, o + 1))} style={{ background: 'none', border: 'none', color: offsetYear < 0 ? 'var(--gold)' : 'var(--text3)', fontSize: 22, cursor: offsetYear < 0 ? 'pointer' : 'default', padding: '0 8px' }}>›</button>
        </div>
      )}

      {/* Chart */}
      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '20px 8px 12px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16, paddingLeft: 12, paddingRight: 12 }}>
          <div style={{ fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px' }}>
            Weekly Drinks by Type
          </div>
          <div style={{ fontSize: 11, color: 'var(--text3)', fontFamily: 'var(--font-mono)' }}>
            limit: {limitLabel}
          </div>
        </div>
        <div style={{ overflowX: useScroll ? 'auto' : 'visible', WebkitOverflowScrolling: 'touch' }}>
          <div style={{ minWidth: useScroll ? chartContentWidth : '100%' }}>
            <ResponsiveContainer width="100%" height={showMonthAxis ? 240 : 220}>
              <BarChart data={data} barCategoryGap={barGap}>
                <XAxis
                  dataKey="label"
                  tick={view === 'alltime' ? false : { fill: 'var(--text3)', fontSize: 10, fontFamily: 'DM Sans' }}
                  axisLine={false}
                  tickLine={false}
                  interval={tickInterval}
                />
                {showMonthAxis && (
                  <XAxis
                    xAxisId="month"
                    dataKey="label"
                    tick={<MonthTick data={data} />}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    height={24}
                  />
                )}
                {showYearAxis && (
                  <XAxis
                    xAxisId="year"
                    dataKey="label"
                    tick={<YearTick data={data} />}
                    axisLine={false}
                    tickLine={false}
                    interval={0}
                    height={24}
                  />
                )}
                <YAxis
                  tick={{ fill: 'var(--text3)', fontSize: 10, fontFamily: 'DM Sans' }}
                  axisLine={false}
                  tickLine={false}
                  width={24}
                />
                <Tooltip content={<CustomTooltip limit={limit} />} cursor={{ fill: 'rgba(255,255,255,0.04)' }} />
                <ReferenceLine y={limit} stroke="var(--red)" strokeDasharray="4 4" strokeOpacity={0.4} />
                {DRINK_TYPES.map(type => (
                  <Bar key={type} dataKey={type} stackId="a" fill={DRINK_COLORS[type]}
                    radius={type === 'shot' ? [4, 4, 0, 0] : [0, 0, 0, 0]} />
                ))}
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        {/* Legend */}
        <div style={{ display: 'flex', justifyContent: 'center', gap: 16, marginTop: 12, flexWrap: 'wrap' }}>
          {DRINK_TYPES.map(type => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              <div style={{ width: 10, height: 10, borderRadius: 2, background: DRINK_COLORS[type] }} />
              <span style={{ fontSize: 11, color: 'var(--text2)', textTransform: 'capitalize' }}>{type}</span>
            </div>
          ))}
          <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
            <div style={{ width: 16, height: 2, background: 'var(--red)', opacity: 0.5 }} />
            <span style={{ fontSize: 11, color: 'var(--text3)' }}>limit</span>
          </div>
        </div>
      </div>

      {/* Stats row */}
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        {[
          { label: 'Avg / week', value: stats.avg === null ? '—' : stats.avg.toFixed(1), sub: limitLabel, color: stats.avg > limit ? 'var(--red)' : 'var(--gold)' },
          { label: 'Weeks over limit', value: stats.overLimit, sub: `of ${stats.weeksSinceStart}`, color: stats.overLimit > 0 ? 'var(--red)' : 'var(--green)' },
          { label: 'Lightest full week', value: stats.lightest ? stats.lightest.total : '—', sub: stats.lightest ? stats.lightest.label : 'none finished yet', color: 'var(--green)' },
          { label: 'Heaviest week', value: stats.heaviest ? stats.heaviest.total : '—', sub: stats.heaviest?.label || '—', color: stats.heaviest?.total > limit ? 'var(--red)' : 'var(--amber)' },
        ].map(stat => (
          <div key={stat.label} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '16px', textAlign: 'center' }}>
            <div style={{ fontFamily: 'var(--font-display)', fontSize: 34, fontWeight: 900, color: stat.color, lineHeight: 1 }}>{stat.value}</div>
            <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 4 }}>{stat.label}</div>
            <div style={{ fontSize: 11, color: 'var(--text2)', marginTop: 2 }}>{stat.sub}</div>
          </div>
        ))}
      </div>

      {/* Drinking frequency */}
      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '18px 20px', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
        <div>
          <div style={{ fontSize: 13, color: 'var(--text)' }}>Drinking days / week</div>
          <div style={{ fontSize: 11, color: 'var(--text3)', marginTop: 2 }}>{stats.drinkingDays} day{stats.drinkingDays === 1 ? '' : 's'} in {stats.daysCounted} day{stats.daysCounted === 1 ? '' : 's'}</div>
        </div>
        <div style={{ fontFamily: 'var(--font-display)', fontSize: 34, fontWeight: 900, color: 'var(--gold)', lineHeight: 1 }}>{stats.daysPerWeek === null ? '—' : stats.daysPerWeek.toFixed(1)}</div>
      </div>

      {/* Type breakdown */}
      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '18px 20px' }}>
        <div style={{ fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 14 }}>Breakdown</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {DRINK_TYPES.filter(t => typeTotals[t] > 0).sort((a, b) => typeTotals[b] - typeTotals[a]).map(type => (
            <div key={type} style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
              <span style={{ fontSize: 20, width: 26, textAlign: 'center' }}>{DRINK_EMOJI[type]}</span>
              <div style={{ flex: 1 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                  <span style={{ fontSize: 13, color: 'var(--text)', textTransform: 'capitalize' }}>{type}</span>
                  <span style={{ fontSize: 13, color: 'var(--text2)' }}>{typeTotals[type]} ({totalInView ? Math.round((typeTotals[type] / totalInView) * 100) : 0}%)</span>
                </div>
                <div style={{ background: 'var(--bg3)', borderRadius: 99, height: 4 }}>
                  <div style={{ width: `${totalInView ? (typeTotals[type] / totalInView) * 100 : 0}%`, height: '100%', background: DRINK_COLORS[type], borderRadius: 99 }} />
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  )
}
