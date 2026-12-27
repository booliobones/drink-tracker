import { describe, it, expect, vi } from 'vitest'
vi.mock('./supabase', () => ({ supabase: null }))
import { withFreshAuth, isExpired } from './freshAuth'

const client = () => ({ auth: { refreshSession: vi.fn(async () => ({})) } })

describe('withFreshAuth', () => {
  it('passes a good result straight through without renewing', async () => {
    const c = client(); const run = vi.fn(async () => ({ data: [1], error: null }))
    expect(await withFreshAuth(run, c)).toEqual({ data: [1], error: null })
    expect(run).toHaveBeenCalledTimes(1); expect(c.auth.refreshSession).not.toHaveBeenCalled()
  })
  it('renews and retries once when the pass expired', async () => {
    const c = client(); let n = 0
    const run = vi.fn(async () => (++n === 1 ? { data: null, error: { message: 'JWT expired' } } : { data: [2], error: null }))
    expect(await withFreshAuth(run, c)).toEqual({ data: [2], error: null })
    expect(run).toHaveBeenCalledTimes(2); expect(c.auth.refreshSession).toHaveBeenCalledTimes(1)
  })
  it('gives up after one retry so a real problem still shows', async () => {
    const c = client(); const run = vi.fn(async () => ({ data: null, error: { message: 'JWT expired' } }))
    expect((await withFreshAuth(run, c)).error.message).toBe('JWT expired')
    expect(run).toHaveBeenCalledTimes(2)
  })
  it('other errors are not retried', async () => {
    const c = client(); const run = vi.fn(async () => ({ data: null, error: { message: 'permission denied' } }))
    await withFreshAuth(run, c)
    expect(run).toHaveBeenCalledTimes(1); expect(c.auth.refreshSession).not.toHaveBeenCalled()
    expect(isExpired({ message: 'jwt expired' })).toBe(true); expect(isExpired(null)).toBe(false)
  })
})
