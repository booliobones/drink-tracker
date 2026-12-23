import { format } from 'date-fns'
import { supabase } from '../lib/supabase'
import { effectiveDay } from '../utils/dayBoundary'

const DELETED_KEY = 'sip_deleted_ids'
const OWNER_KEY = 'sip_sync_owner'
const BACKUP_KEY = 'sip_drinks_presync_backup'
const CHUNK = 500
const PAGE = 1000

export class OwnerMismatchError extends Error {
  constructor() {
    super('This device already holds data synced to a different account.')
  }
}

function readJson(key, fallback) {
  try { const s = localStorage.getItem(key); return s ? JSON.parse(s) : fallback } catch { return fallback }
}

function chunks(arr, size) {
  const out = []
  for (let i = 0; i < arr.length; i += size) out.push(arr.slice(i, i + size))
  return out
}

function check({ error }) {
  if (error) throw new Error(error.message)
}

export function recordDeletion(id) {
  const ids = readJson(DELETED_KEY, [])
  if (!ids.includes(id)) localStorage.setItem(DELETED_KEY, JSON.stringify([...ids, id]))
}

export function readPresyncBackup() {
  return readJson(BACKUP_KEY, null)
}

export function forgetDeviceLink() {
  localStorage.removeItem(OWNER_KEY)
  localStorage.removeItem(DELETED_KEY)
}

// The tz_offset column was added later. If the database doesn't have it yet, sync carries on without
// it rather than failing (drinks then fall back to New York time on other phones).
let hasTzColumn = true
const missingTz = error => error && /tz_offset/.test(error.message || '')

async function fetchAllServerRows(userId) {
  const rows = []
  for (let from = 0; ; from += PAGE) {
    const query = () => supabase
      .from('drinks')
      .select(hasTzColumn ? 'client_id, type, description, timestamp, deleted_at, tz_offset' : 'client_id, type, description, timestamp, deleted_at')
      .eq('user_id', userId)
      .order('client_id')
      .range(from, from + PAGE - 1)
    let res = await query()
    if (hasTzColumn && missingTz(res.error)) { hasTzColumn = false; res = await query() }
    check(res)
    rows.push(...res.data)
    if (res.data.length < PAGE) return rows
  }
}

// Merge-only: server rows can add drinks or remove tombstoned ones, never replace the local list.
function mergeServerRows(prev, serverRows) {
  const pendingDeletes = new Set(readJson(DELETED_KEY, []))
  const dead = new Set(serverRows.filter(r => r.deleted_at).map(r => Number(r.client_id)))
  const localIds = new Set(prev.map(d => d.id))
  const additions = serverRows
    .filter(r => !r.deleted_at)
    .map(r => Number(r.client_id))
    .filter(id => !localIds.has(id) && !pendingDeletes.has(id))
  const kept = prev.filter(d => !dead.has(d.id))
  if (!additions.length && kept.length === prev.length) return prev

  const byId = new Map(serverRows.map(r => [Number(r.client_id), r]))
  const added = additions.map(id => {
    const r = byId.get(id)
    return { id, type: r.type, description: r.description ?? '', timestamp: new Date(r.timestamp).toISOString(), ...(Number.isFinite(r.tz_offset) && { tzOffset: r.tz_offset }) }
  })
  return [...kept, ...added].sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp))
}

export async function syncDrinks(userId, getLocalDrinks, setDrinks) {
  const owner = localStorage.getItem(OWNER_KEY)
  if (owner && owner !== userId) throw new OwnerMismatchError()
  if (!owner) {
    localStorage.setItem(BACKUP_KEY, JSON.stringify({ savedAt: new Date().toISOString(), drinks: getLocalDrinks() }))
    localStorage.setItem(OWNER_KEY, userId)
  }

  const deletedIds = readJson(DELETED_KEY, [])
  for (const ids of chunks(deletedIds, CHUNK)) {
    check(await supabase
      .from('drinks')
      .update({ deleted_at: new Date().toISOString() })
      .eq('user_id', userId)
      .in('client_id', ids)
      .is('deleted_at', null))
  }
  if (deletedIds.length) {
    const pushed = new Set(deletedIds)
    localStorage.setItem(DELETED_KEY, JSON.stringify(readJson(DELETED_KEY, []).filter(id => !pushed.has(id))))
  }

  const serverRows = await fetchAllServerRows(userId)
  const serverIds = new Set(serverRows.map(r => Number(r.client_id)))
  const toUpload = getLocalDrinks()
    .filter(d => !serverIds.has(d.id))
    .map(d => ({
      user_id: userId,
      client_id: d.id,
      type: d.type,
      description: d.description || null,
      timestamp: d.timestamp,
      effective_date: format(effectiveDay(d), 'yyyy-MM-dd'),
      tz_offset: Number.isFinite(d.tzOffset) ? d.tzOffset : null,
    }))
  for (const rows of chunks(toUpload, CHUNK)) {
    const upload = () => supabase.from('drinks').upsert(
      hasTzColumn ? rows : rows.map(r => { const c = { ...r }; delete c.tz_offset; return c }),
      { onConflict: 'user_id,client_id', ignoreDuplicates: true },
    )
    let res = await upload()
    if (hasTzColumn && missingTz(res.error)) { hasTzColumn = false; res = await upload() }
    check(res)
  }

  setDrinks(prev => mergeServerRows(prev, serverRows))
}

export async function deleteCloudData(userId) {
  check(await supabase.from('drinks').delete().eq('user_id', userId))
  check(await supabase.from('profiles').delete().eq('id', userId))
  forgetDeviceLink()
  await supabase.auth.signOut()
}
