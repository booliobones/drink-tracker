// One-open updates. The offline cache installs a new version in the background and takes over
// (skipWaiting), but the page on screen is still the old code until it reloads. So when that
// happens, reload into the new version: right away if you haven't touched anything since opening
// or returning to the app, otherwise the next time you come back to it, so nothing ever changes
// under your finger. Drinks are saved the moment they're logged, so a reload never loses one.
const QUIET_MS = 15000

export function watchForUpdates() {
  const sw = typeof navigator !== 'undefined' && navigator.serviceWorker
  if (!sw) return
  const hadController = !!sw.controller // false on the very first install: nothing old on screen
  let shownAt = Date.now(), touched = false, pending = false
  const touch = () => { touched = true }
  addEventListener('pointerdown', touch, true)
  addEventListener('keydown', touch, true)

  sw.addEventListener('controllerchange', () => {
    if (!hadController) return
    if (!touched && Date.now() - shownAt < QUIET_MS) location.reload()
    else pending = true
  })

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'visible') return
    if (pending) { location.reload(); return }
    shownAt = Date.now(); touched = false
    sw.getRegistration().then(r => r?.update()).catch(() => {}) // look for a new version on every return
  })
}
