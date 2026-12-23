import { useState, useEffect, useMemo } from 'react'
import { startOfWeek, addDays, startOfYear, endOfYear, format, eachWeekOfInterval } from 'date-fns'
import { supabase } from '../lib/supabase'
import { effectiveDay } from '../utils/dayBoundary'
import BadgesView from './BadgesView'
import { deleteCloudData, readPresyncBackup, forgetDeviceLink } from '../sync/sync'

const card = { background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 'var(--radius)', padding: '18px 20px' }
const label = { fontSize: 13, color: 'var(--text3)', textTransform: 'uppercase', letterSpacing: '1px', marginBottom: 12 }
const input = { width: '100%', background: 'var(--bg3)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', padding: '12px 14px', color: 'var(--text)', fontSize: 15, outline: 'none', marginBottom: 10 }
const primaryBtn = { width: '100%', padding: '13px', borderRadius: 'var(--radius-sm)', border: 'none', background: 'linear-gradient(135deg, var(--gold), var(--amber))', color: '#111', fontSize: 15, fontWeight: 700, cursor: 'pointer' }
const secondaryBtn = { width: '100%', padding: '12px', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border)', background: 'var(--bg3)', color: 'var(--text2)', fontSize: 14, cursor: 'pointer' }
const dangerBtn = { ...secondaryBtn, border: '1px solid #5a2020', background: 'transparent', color: '#c05050' }
const muted = { fontSize: 12, color: 'var(--text3)', lineHeight: 1.5 }
const errorText = { fontSize: 12, color: 'var(--red)', marginTop: 8 }
const MEDALS = ['🥇', '🥈', '🥉']
const BADGES_SEEN_KEY = 'sip_badges_seen'

// Last results from the server, kept on the device so the Board shows instantly on the next visit
// while fresh numbers load in the background. Purely a display cache: drinks never come from here.
const boardCache = (() => {
  const KEY = 'sip_board_cache'
  let mem = {}
  try { mem = JSON.parse(localStorage.getItem(KEY) || '{}') } catch { mem = {} }
  return {
    get: k => mem[k],
    set: (k, v) => { mem[k] = v; try { localStorage.setItem(KEY, JSON.stringify(mem)) } catch { /* storage full: cache is optional */ } },
  }
})()

function pill(active) {
  return {
    fontSize: 11, padding: '4px 10px', borderRadius: 999, cursor: 'pointer',
    border: '1px solid', borderColor: active ? 'var(--gold)' : 'var(--border)',
    background: active ? 'var(--gold)' : 'transparent', color: active ? '#111' : 'var(--text3)',
  }
}

function periodRange(period) {
  const today = effectiveDay(new Date())
  if (period === 'week') {
    const start = startOfWeek(today, { weekStartsOn: 1 })
    return { start, end: addDays(start, 6), title: `Week of ${format(start, 'MMM d')}` }
  }
  if (period === 'hof') return { start: today, end: today, title: 'Hall of Fame' }
  return { start: startOfYear(today), end: endOfYear(today), title: format(today, 'yyyy') }
}

const HOF_RECORDS = [
  { id: 'day', emoji: '🍻', title: 'Most drinks in a day', unit: 'drinks' },
  { id: 'week', emoji: '📆', title: 'Most drinks in a week', unit: 'drinks' },
  { id: 'shots', emoji: '🥃', title: 'Most shots in a night', unit: 'shots' },
  { id: 'drink_streak', emoji: '🔥', title: 'Longest drinking streak', unit: 'days' },
  { id: 'dry_streak', emoji: '🌿', title: 'Longest dry streak', unit: 'days' },
]

// Supabase returns dates as 'yyyy-MM-dd'; parse as local dates so they don't shift a day.
const parseDay = s => { const [y, m, d] = s.split('-').map(Number); return new Date(y, m - 1, d) }
function recordDates(r) {
  const s = parseDay(r.start_date), e = parseDay(r.end_date)
  if (r.start_date === r.end_date) return format(s, 'MMM d, yyyy')
  if (r.record === 'week') return `Week of ${format(s, 'MMM d, yyyy')}`
  return s.getFullYear() === e.getFullYear()
    ? `${format(s, 'MMM d')} – ${format(e, 'MMM d, yyyy')}`
    : `${format(s, 'MMM d, yyyy')} – ${format(e, 'MMM d, yyyy')}`
}

function HallOfFame({ userId, lastSynced }) {
  const [rows, setRows] = useState(() => boardCache.get('hof') ?? null)
  const [error, setError] = useState(null)

  useEffect(() => {
    let cancelled = false
    supabase.rpc('get_hall_of_fame').then(({ data, error }) => {
      if (cancelled) return
      if (error) setError(error.message)
      else { setError(null); setRows(data); boardCache.set('hof', data) }
    })
    return () => { cancelled = true }
  }, [lastSynced])

  if (error) return <div style={errorText}>{error}</div>
  if (!rows) return <div style={muted}>Loading…</div>
  return (
    <>
      {HOF_RECORDS.map(rec => {
        const r = rows.find(x => x.record === rec.id)
        const isMe = r?.user_id === userId
        return (
          <div key={rec.id} style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', marginBottom: 6,
            borderRadius: 'var(--radius-sm)', background: isMe ? 'var(--bg3)' : 'transparent',
            border: '1px solid', borderColor: isMe ? 'var(--gold)' : 'var(--border)',
          }}>
            <span style={{ width: 28, textAlign: 'center', fontSize: 20 }}>{rec.emoji}</span>
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: 12, color: 'var(--text3)' }}>{rec.title}</div>
              <div style={{ fontSize: 15, color: 'var(--text)' }}>
                {r ? r.display_name : '—'}{isMe && <span style={{ fontSize: 11, color: 'var(--text3)' }}> (you)</span>}
              </div>
              {r && <div style={{ fontSize: 11, color: 'var(--text3)' }}>{recordDates(r)}</div>}
            </div>
            {r && (
              <div style={{ textAlign: 'right' }}>
                <div style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 900, color: 'var(--gold)', lineHeight: 1 }}>{r.value}</div>
                <div style={{ fontSize: 10, color: 'var(--text3)' }}>{rec.unit}</div>
              </div>
            )}
          </div>
        )
      })}
      <div style={{ ...muted, fontSize: 11, marginTop: 4 }}>All-time · ties go to whoever set it first · dry streaks count days between two drinking days</div>
    </>
  )
}

function SignIn() {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [mode, setMode] = useState('signin')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState(null)
  const isSignUp = mode === 'signup'
  const ready = email.trim() && password.length >= 6

  const submit = async () => {
    setBusy(true); setError(null)
    const creds = { email: email.trim(), password }
    const { data, error } = isSignUp
      ? await supabase.auth.signUp(creds)
      : await supabase.auth.signInWithPassword(creds)
    setBusy(false)
    if (error) setError(error.message)
    else if (isSignUp && !data.session) setError('Account created, but email confirmation is still turned on in Supabase, so it can’t sign in yet.')
  }

  return (
    <div style={card}>
      <div style={label}>🏆 Leaderboard</div>
      <p style={{ ...muted, marginBottom: 16 }}>
        Sign in to back up your drinks and compare weekly and yearly totals with friends. Your drinks stay on this device too — signing in is optional.
      </p>
      <input type="email" autoComplete="email" placeholder="you@example.com" value={email} onChange={e => setEmail(e.target.value)} style={input} />
      <input type="password" autoComplete={isSignUp ? 'new-password' : 'current-password'} placeholder={isSignUp ? 'Choose a password (6+ characters)' : 'Password'} value={password} onChange={e => setPassword(e.target.value)} onKeyDown={e => e.key === 'Enter' && ready && submit()} style={input} />
      <button onClick={submit} disabled={busy || !ready} style={{ ...primaryBtn, opacity: busy || !ready ? 0.6 : 1, marginBottom: 10 }}>
        {busy ? 'One sec…' : isSignUp ? 'Create account' : 'Sign in'}
      </button>
      <button onClick={() => { setMode(isSignUp ? 'signin' : 'signup'); setError(null) }} style={secondaryBtn}>
        {isSignUp ? 'Have an account? Sign in' : 'New here? Create an account'}
      </button>
      {error && <div style={errorText}>{error}</div>}
    </div>
  )
}

function ChangePassword() {
  const [open, setOpen] = useState(false)
  const [password, setPassword] = useState('')
  const [msg, setMsg] = useState(null)

  const save = async () => {
    const { error } = await supabase.auth.updateUser({ password })
    setMsg(error ? error.message : 'Password updated')
    if (!error) { setPassword(''); setOpen(false) }
  }

  if (!open) return (
    <>
      <button onClick={() => { setOpen(true); setMsg(null) }} style={secondaryBtn}>Change password</button>
      {msg && <div style={muted}>{msg}</div>}
    </>
  )
  return (
    <div>
      <input type="password" autoComplete="new-password" placeholder="New password (6+ characters)" value={password} onChange={e => setPassword(e.target.value)} style={input} />
      <button onClick={save} disabled={password.length < 6} style={{ ...secondaryBtn, opacity: password.length < 6 ? 0.6 : 1 }}>Save password</button>
      {msg && <div style={errorText}>{msg}</div>}
    </div>
  )
}

function DisplayNameForm({ userId, onSaved }) {
  const [name, setName] = useState('')
  const [error, setError] = useState(null)

  const save = async () => {
    setError(null)
    const { error } = await supabase.from('profiles').insert({ id: userId, display_name: name.trim() })
    if (error) setError(error.message)
    else onSaved()
  }

  return (
    <div style={card}>
      <div style={label}>Pick a display name</div>
      <p style={{ ...muted, marginBottom: 12 }}>This is what friends see on the leaderboard. Your email is never shown.</p>
      <input maxLength={30} placeholder="Display name" value={name} onChange={e => setName(e.target.value)} style={input} />
      <button onClick={save} disabled={!name.trim()} style={{ ...primaryBtn, opacity: name.trim() ? 1 : 0.6 }}>Save</button>
      {error && <div style={errorText}>{error}</div>}
    </div>
  )
}

function Board({ userId, lastSynced, drinks, limit }) {
  const [period, setPeriodState] = useState('week')
  // "New" dot on Badges until this person opens it once on this device.
  const [badgesSeen, setBadgesSeen] = useState(() => localStorage.getItem(BADGES_SEEN_KEY) === '1')
  const setPeriod = p => {
    setPeriodState(p)
    if (p === 'badges' && !badgesSeen) { localStorage.setItem(BADGES_SEEN_KEY, '1'); setBadgesSeen(true) }
  }
  const [metric, setMetric] = useState('drinks')
  const [fetched, setFetched] = useState({})
  const [error, setError] = useState(null)
  const { start, end, title } = periodRange(period)
  const todayKey = format(effectiveDay(new Date()), 'yyyy-MM-dd')
  const isHof = period === 'hof'
  const isBadges = period === 'badges'
  const showWeeksWon = period === 'year' && metric === 'weeks'
  // Weeks won only counts finished weeks, so the range stops at last Sunday.
  const lastSunday = addDays(startOfWeek(effectiveDay(new Date()), { weekStartsOn: 1 }), -1)
  const completedWeeks = lastSunday < start ? 0 : eachWeekOfInterval({ start, end: lastSunday }, { weekStartsOn: 1 }).length
  const startKey = format(start, 'yyyy-MM-dd')
  const endKey = format(showWeeksWon ? lastSunday : end, 'yyyy-MM-dd')
  const lastSundayKey = format(lastSunday, 'yyyy-MM-dd')
  const rowsKey = `${showWeeksWon ? 'won' : 'board'}:${startKey}:${endKey}`
  const extrasKey = `extras:${todayKey}`
  const kingKey = `king:${userId}:${lastSundayKey}`
  // Fresh results if we have them this visit, otherwise the last ones saved on the device.
  const cached = k => fetched[k] ?? boardCache.get(k) ?? null
  const store = (k, v) => { boardCache.set(k, v); setFetched(f => ({ ...f, [k]: v })) }
  const rows = cached(rowsKey)
  const extras = cached(extrasKey) ?? {}
  const kingRaw = cached(kingKey)
  // Memoized so the badge math only reruns when the wins actually change.
  const kingWeeks = useMemo(() => kingRaw?.map(w => { const [y, m, d] = w.split('-').map(Number); return new Date(y, m - 1, d) }) ?? null, [kingRaw])

  useEffect(() => {
    if (isHof || isBadges) return
    let cancelled = false
    const query = showWeeksWon
      ? supabase.rpc('get_weeks_won', { p_start: startKey, p_end: endKey })
      : supabase.rpc('get_leaderboard', { p_start: startKey, p_end: endKey })
    query.then(({ data, error }) => {
      if (cancelled) return
      if (error) setError(error.message)
      else { setError(null); store(rowsKey, showWeeksWon ? data.map(r => ({ ...r, total: r.weeks_won })) : data) }
    })
    return () => { cancelled = true }
  }, [isHof, isBadges, showWeeksWon, startKey, endKey, rowsKey, lastSynced])

  // King of the Hill badge: finished weeks this person won. Optional, like the other extras.
  useEffect(() => {
    if (!isBadges) return
    let cancelled = false
    supabase.rpc('get_my_weeks_won', { p_end: lastSundayKey }).then(({ data, error }) => {
      if (cancelled || error) return
      store(kingKey, data.map(r => r.week))
    })
    return () => { cancelled = true }
  }, [isBadges, lastSundayKey, kingKey, lastSynced])

  // Weekly extras (streaks, last week's champ). Optional: if this fails, the board just shows without them.
  useEffect(() => {
    if (period !== 'week') return
    let cancelled = false
    supabase.rpc('get_board_extras', { p_today: todayKey }).then(({ data, error }) => {
      if (cancelled || error) return
      store(extrasKey, Object.fromEntries(data.map(r => [r.user_id, r])))
    })
    return () => { cancelled = true }
  }, [period, todayKey, extrasKey, lastSynced])

  return (
    <div style={card}>
      <div style={{ display: 'flex', gap: 6, marginBottom: 14 }}>
        {[['week', 'Week'], ['year', 'Year'], ['hof', 'HOF'], ['badges', 'Badges']].map(([p, text]) => (
          <button key={p} onClick={() => setPeriod(p)} style={{ ...pill(period === p), flex: 1, position: 'relative' }}>
            {text}
            {p === 'badges' && !badgesSeen && (
              <span aria-label="New" style={{ position: 'absolute', top: -5, right: -3, background: 'var(--red)', color: '#fff', fontSize: 8, fontWeight: 700, padding: '1px 4px', borderRadius: 99, letterSpacing: '0.5px' }}>NEW</span>
            )}
          </button>
        ))}
      </div>
      {!isBadges && <div style={label}>{title}</div>}
      {period === 'year' && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 12 }}>
          <div style={{ display: 'flex', gap: 6 }}>
            {[['drinks', 'Total drinks'], ['weeks', 'Weeks won']].map(([m, text]) => (
              <button key={m} onClick={() => setMetric(m)} style={pill(metric === m)}>{text}</button>
            ))}
          </div>
          {showWeeksWon && <span style={{ fontSize: 11, color: 'var(--text3)' }}>of {completedWeeks} · ties all win</span>}
        </div>
      )}
      {isHof && <HallOfFame userId={userId} lastSynced={lastSynced} />}
      {isBadges && <BadgesView drinks={drinks} limit={limit} kingWeeks={kingWeeks} />}
      {period === 'week' && <div style={{ ...muted, fontSize: 11, marginBottom: 8 }}>👑 last week's champ · 🔥 days in a row</div>}
      {!isHof && !isBadges && error && <div style={errorText}>{error}</div>}
      {!isHof && !isBadges && !rows && !error && <div style={muted}>Loading…</div>}
      {!isHof && !isBadges && rows && rows.map(r => {
        const rank = 1 + rows.filter(o => o.total > r.total).length
        const isMe = r.user_id === userId
        return (
          <div key={r.user_id} style={{
            display: 'flex', alignItems: 'center', gap: 12, padding: '10px 12px', marginBottom: 6,
            borderRadius: 'var(--radius-sm)', background: isMe ? 'var(--bg3)' : 'transparent',
            border: '1px solid', borderColor: isMe ? 'var(--gold)' : 'var(--border)',
          }}>
            <span style={{ width: 28, textAlign: 'center', fontSize: rank <= 3 ? 18 : 13, color: 'var(--text3)' }}>{MEDALS[rank - 1] || rank}</span>
            <span style={{ flex: 1, fontSize: 15, color: 'var(--text)' }}>
              {r.display_name}{isMe && <span style={{ fontSize: 11, color: 'var(--text3)' }}> (you)</span>}
              {period === 'week' && extras[r.user_id]?.last_week_champ && <span title="Last week's champ" style={{ marginLeft: 6, fontSize: 13 }}>👑</span>}
              {period === 'week' && extras[r.user_id]?.streak >= 2 && (
                <span title="Days in a row" style={{ marginLeft: 6, fontSize: 12, color: 'var(--amber)' }}>🔥{extras[r.user_id].streak}</span>
              )}
            </span>
            <span style={{ fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 900, color: 'var(--gold)' }}>{r.total}</span>
          </div>
        )
      })}
    </div>
  )
}

function SignedIn({ sync, setDrinks, drinks, limit }) {
  const { userId, status } = sync
  const profileKey = `profile:${userId}`
  const [profile, setProfile] = useState(() => boardCache.get(profileKey))
  const [reloadKey, setReloadKey] = useState(0)
  const [showSettings, setShowSettings] = useState(false)
  const [error, setError] = useState(null)
  const backup = readPresyncBackup()

  useEffect(() => {
    let cancelled = false
    supabase.from('profiles').select('display_name').eq('id', userId).maybeSingle().then(({ data, error }) => {
      if (cancelled) return
      if (error) setError(error.message)
      else { setProfile(data); boardCache.set(profileKey, data) }
    })
    return () => { cancelled = true }
  }, [userId, profileKey, reloadKey])

  const reload = () => setReloadKey(k => k + 1)

  const deleteEverything = async () => {
    if (!window.confirm('Permanently delete your synced drinks and profile from the server and leave the leaderboard? Drinks on this device are kept.')) return
    try { await deleteCloudData(userId) } catch (e) { setError(e.message) }
  }

  const restoreBackup = async () => {
    if (!window.confirm(`Restore this device to its ${backup.drinks.length} drinks from before the first sync (${format(new Date(backup.savedAt), 'MMM d, yyyy')})? This signs you out.`)) return
    await supabase.auth.signOut()
    forgetDeviceLink()
    setDrinks(backup.drinks)
  }

  const clearDeviceForAccount = () => {
    if (!window.confirm('Remove the drinks on this device (they belong to another account) and use this account instead?')) return
    forgetDeviceLink()
    setDrinks([])
  }

  if (status.ownerMismatch) {
    return (
      <div style={card}>
        <div style={label}>Different account</div>
        <p style={{ ...muted, marginBottom: 14 }}>The drinks on this device were synced to another account, so they won't be mixed into this one. Sign out to keep them, or clear this device to use this account.</p>
        <button onClick={() => supabase.auth.signOut()} style={{ ...secondaryBtn, marginBottom: 10 }}>Sign out</button>
        <button onClick={clearDeviceForAccount} style={dangerBtn}>Clear this device & continue</button>
      </div>
    )
  }

  // The Board loads alongside the profile rather than waiting for it; only a brand-new account
  // (no display name yet) is sent to pick one first.
  if (profile === null) return <DisplayNameForm userId={userId} onSaved={() => reload()} />

  const syncLine = status.state === 'syncing' ? 'Syncing…'
    : status.state === 'error' ? `Sync failed: ${status.error}`
    : status.lastSynced ? `Synced ${format(status.lastSynced, 'h:mm a')}` : 'Not synced yet'

  return (
    <>
      <Board userId={userId} lastSynced={status.lastSynced} drinks={drinks} limit={limit} />

      <div style={card}>
        <div style={label}>Account</div>
        <div style={{ ...muted, marginBottom: 4 }}>Signed in as <strong>{profile ? profile.display_name : '…'}</strong></div>
        <div style={{ ...muted, marginBottom: 14, color: status.state === 'error' ? 'var(--red)' : 'var(--text3)' }}>{syncLine}</div>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <button onClick={() => supabase.auth.signOut()} style={secondaryBtn}>Sign out</button>
          <button onClick={() => setShowSettings(s => !s)} style={{ background: 'none', border: 'none', color: 'var(--text3)', fontSize: 12, cursor: 'pointer', padding: '4px 0' }}>
            {showSettings ? 'Hide account settings ▴' : 'Account settings ▾'}
          </button>
          {showSettings && (
            <>
              <button onClick={sync.syncNow} style={secondaryBtn}>Sync now</button>
              <ChangePassword />
              {backup && <button onClick={restoreBackup} style={secondaryBtn}>Restore pre-sync backup</button>}
              <button onClick={deleteEverything} style={dangerBtn}>Delete my cloud data</button>
            </>
          )}
        </div>
        {error && <div style={errorText}>{error}</div>}
      </div>
    </>
  )
}

export default function LeaderboardScreen({ sync, setDrinks, drinks, settings }) {
  const limit = settings.weeklyLimit
  return (
    <div style={{ padding: '24px 20px', display: 'flex', flexDirection: 'column', gap: 24 }} className="fade-up">
      {sync.enabled && sync.session ? (
        <SignedIn key={sync.userId} sync={sync} setDrinks={setDrinks} drinks={drinks} limit={limit} />
      ) : (
        <>
          {sync.enabled ? <SignIn /> : <div style={{ ...card, ...muted }}>Leaderboard isn't configured for this build.</div>}
          {/* Badges are personal and calculated on the phone, so they work signed out too. */}
          <div style={card}>
            <div style={label}>Your badges</div>
            <BadgesView drinks={drinks} limit={limit} kingWeeks={null} />
          </div>
        </>
      )}
    </div>
  )
}
