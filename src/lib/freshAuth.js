import { supabase } from './supabase'

// Sign-in passes (JWTs) last an hour and renew themselves, but a phone pauses the app in the
// background, so the first request after reopening can beat the renewal and get "JWT expired".
// Run the request; if that happens, renew the pass and try once more before showing any error.
export const isExpired = error => !!error && /jwt expired/i.test(error.message || '')

export async function withFreshAuth(run, client = supabase) {
  const res = await run()
  if (!isExpired(res?.error)) return res
  await client.auth.refreshSession()
  return run()
}
