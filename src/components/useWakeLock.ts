import { useEffect } from 'react'

/** Keeps the screen on while mounted (where supported). */
export function useWakeLock(enabled = true) {
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return
    const state: { lock?: WakeLockSentinel; cancelled: boolean } = { cancelled: false }
    const acquire = async () => {
      try {
        if (document.visibilityState !== 'visible') return
        const lock = await navigator.wakeLock.request('screen')
        if (state.cancelled) void lock.release()
        else state.lock = lock
      } catch {
        /* denied or unsupported: ignore */
      }
    }
    const onVisible = () => document.visibilityState === 'visible' && void acquire()
    void acquire()
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      state.cancelled = true
      document.removeEventListener('visibilitychange', onVisible)
      void state.lock?.release()
    }
  }, [enabled])
}
