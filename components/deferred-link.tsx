"use client"

import Link from "next/link"
import { useRouter } from "next/navigation"
import type { ComponentProps } from "react"
import { useDeferredPrefetchReleased } from "@/lib/deferred-prefetch"

type DeferredLinkProps = ComponentProps<typeof Link>

function internalPath(href: DeferredLinkProps["href"]) {
  const path = typeof href === "string" ? href : href.pathname
  return path && path.startsWith("/") && !path.startsWith("//") ? path : null
}

/**
 * A Next.js Link that doesn't prefetch on sight until the page has finished
 * starting (see lib/deferred-prefetch). Hovering, focusing or touching it
 * still prefetches straight away, so a click is never slower.
 */
export function DeferredLink({ href, prefetch, onMouseEnter, onFocus, onTouchStart, ...props }: DeferredLinkProps) {
  const router = useRouter()
  const released = useDeferredPrefetchReleased()
  const path = internalPath(href)
  const warm = () => {
    if (path && prefetch !== false) router.prefetch(path)
  }

  return (
    <Link
      href={href}
      prefetch={released ? prefetch : false}
      onMouseEnter={(event) => {
        warm()
        onMouseEnter?.(event)
      }}
      onFocus={(event) => {
        warm()
        onFocus?.(event)
      }}
      onTouchStart={(event) => {
        warm()
        onTouchStart?.(event)
      }}
      {...props}
    />
  )
}
