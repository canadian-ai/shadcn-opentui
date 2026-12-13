"use client"

import * as React from "react"
import { cn } from "@/lib/utils"

interface TerminalStreamTextProps {
  children: string
  /** "type" shows each word at once; "fade" fades each new word in. */
  mode?: "type" | "fade"
  /** 1–100. Higher is faster: 85 shows about 12 words a second. */
  speed?: number
  /** Set to false to pause; it resumes where it stopped. */
  enabled?: boolean
  onComplete?: () => void
  className?: string
}

const FADE_MS = 160

/** Words with the whitespace after them, so each step shows one whole word. */
function tokenize(text: string) {
  return text.match(/\S+\s*|\s+/g) ?? []
}

function wordDelay(speed: number) {
  return Math.max(20, Math.min(500, Math.round((101 - speed) * 5)))
}

function usePrefersReducedMotion() {
  const [reduce, setReduce] = React.useState(false)
  React.useEffect(() => {
    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)")
    if (!media) return
    const update = () => setReduce(media.matches)
    update()
    media.addEventListener("change", update)
    return () => media.removeEventListener("change", update)
  }, [])
  return reduce
}

/**
 * Streams text in word by word, like an agent's reply.
 *
 * The words still to come are laid out but invisible, so lines never re-wrap
 * and the block never changes height while it streams. The cursor sits right
 * after the last visible word. Timing comes from elapsed time on animation
 * frames, so a slow frame never makes it drift or stutter, and only the
 * newest words animate.
 */
function TerminalStreamText({
  children,
  mode = "type",
  speed = 26,
  enabled = true,
  onComplete,
  className,
}: TerminalStreamTextProps) {
  const tokens = React.useMemo(() => tokenize(children), [children])
  const delay = wordDelay(speed)
  const reduceMotion = usePrefersReducedMotion()
  const [count, setCount] = React.useState(0)
  const countRef = React.useRef(0)
  const onCompleteRef = React.useRef(onComplete)

  React.useEffect(() => {
    onCompleteRef.current = onComplete
  }, [onComplete])

  // New text starts over. Text that only grew, like a reply still arriving
  // from a model, keeps the words already shown and carries on from there.
  const previousText = React.useRef(children)
  React.useEffect(() => {
    const grew = children.startsWith(previousText.current)
    previousText.current = children
    if (grew) return
    countRef.current = 0
    setCount(0)
  }, [children])

  React.useEffect(() => {
    if (!enabled) return
    const total = tokens.length
    const show = (next: number) => {
      if (next === countRef.current) return
      countRef.current = next
      setCount(next)
    }
    if (countRef.current >= total) return
    if (reduceMotion || total === 0) {
      show(total)
      onCompleteRef.current?.()
      return
    }

    // Resume from what is already shown.
    const start = performance.now() - countRef.current * delay
    let frame = 0
    const tick = (now: number) => {
      const next = Math.min(total, Math.floor((now - start) / delay) + 1)
      show(next)
      if (next < total) {
        frame = requestAnimationFrame(tick)
      } else {
        onCompleteRef.current?.()
      }
    }
    frame = requestAnimationFrame(tick)
    return () => cancelAnimationFrame(frame)
  }, [tokens, delay, enabled, reduceMotion])

  const shown = Math.min(count, tokens.length)
  const streaming = shown < tokens.length
  // Words still fading stay in their own spans until the fade is over.
  const fading = mode === "fade" && !reduceMotion ? Math.min(shown, Math.ceil(FADE_MS / delay) + 1) : 0
  const settled = tokens.slice(0, shown - fading).join("")
  const rest = tokens.slice(shown).join("")

  return (
    <span className={cn(className)} aria-busy={streaming || undefined}>
      {settled}
      {tokens.slice(shown - fading, shown).map((token, offset) => (
        <span
          key={shown - fading + offset}
          className="terminal-stream-word"
          style={{ animationDuration: `${FADE_MS}ms` }}
        >
          {token}
        </span>
      ))}
      {streaming && (
        <span aria-hidden="true" className="relative inline-block w-0 align-baseline">
          <span
            data-terminal-cursor=""
            className="terminal-cursor absolute bottom-[-0.15em] left-[0.1em] h-[1.1em] w-[0.6em]"
            // A cursor that is busy writing doesn't blink.
            style={{ animation: "none" }}
          />
        </span>
      )}
      {rest && (
        <span aria-hidden="true" className="invisible">
          {rest}
        </span>
      )}
    </span>
  )
}

function estimateStreamDurationMs(text: string, options?: { speed?: number; mode?: string }): number {
  return tokenize(text).length * wordDelay(options?.speed ?? 26)
}

export { TerminalStreamText, estimateStreamDurationMs }
