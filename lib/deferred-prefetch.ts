"use client"

import { useSyncExternalStore } from "react"

/**
 * Holds back Next.js viewport prefetching while a page is busy starting up,
 * such as the home page's live demos. Prefetching starts when the page says
 * it's done (`releaseDeferredPrefetch`) or, failing that, once the browser has
 * been idle for a while after load, whichever comes first.
 */

const FALLBACK_MS = 4000
let released = false
const listeners = new Set<() => void>()
let armed = false

export function releaseDeferredPrefetch() {
  if (released) return
  released = true
  listeners.forEach((listener) => listener())
}

function arm() {
  if (armed || typeof window === "undefined") return
  armed = true
  const idle = () => {
    const request = window.requestIdleCallback ?? ((callback: () => void) => window.setTimeout(callback, 1))
    request(() => releaseDeferredPrefetch(), { timeout: 2000 })
  }
  const afterLoad = () => window.setTimeout(idle, FALLBACK_MS)
  if (document.readyState === "complete") afterLoad()
  else window.addEventListener("load", afterLoad, { once: true })
}

function subscribe(listener: () => void) {
  arm()
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useDeferredPrefetchReleased() {
  return useSyncExternalStore(
    subscribe,
    () => released,
    () => false,
  )
}

/** For tests. */
export function resetDeferredPrefetch() {
  released = false
  armed = false
}
