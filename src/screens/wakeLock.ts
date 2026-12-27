/** Keeps the screen on while playing, where the browser supports it. Returns a function that stops. */
export const keepAwake = (): (() => void) => {
  let lock: WakeLockSentinel | null = null
  let active = true
  const request = async (): Promise<void> => {
    if (!active || document.visibilityState !== 'visible' || !('wakeLock' in navigator)) return
    try {
      lock = await navigator.wakeLock.request('screen')
      if (!active) void lock.release()
    } catch {
      // Refused, for example in battery saver mode. The game works without it.
    }
  }
  // Browsers drop the lock when the page is hidden.
  document.addEventListener('visibilitychange', request)
  void request()
  return () => {
    active = false
    document.removeEventListener('visibilitychange', request)
    void lock?.release().catch(() => {})
  }
}
