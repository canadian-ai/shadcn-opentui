"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import { playSpecStream, type GenerativeUIAction, type SpecStreamStep } from "@/lib/opentui/generative-ui"
import { TerminalGenerativeUI, useGenerativeUIStream } from "@/components/ui/terminal-generative-ui"
import type { AgentSessionStream } from "@/lib/demos/agent-session-streams"

interface AgentSessionPlayerProps {
  session: AgentSessionStream
  /** Show the JSONL the agent streamed next to the interface it became. */
  showStream?: boolean
  className?: string
}

/**
 * Plays a recorded agent session into a generated interface. Nothing on
 * screen is hard-coded: the command, the status line, the artifact and the
 * approval all come from the stream, the same way a live model sends them.
 */
export function AgentSessionPlayer({ session, showStream = false, className }: AgentSessionPlayerProps) {
  const { spec, streaming, push, finish, reset } = useGenerativeUIStream()
  const [lines, setLines] = React.useState<string[]>([])
  const stop = React.useRef<() => void>(() => {})
  const logRef = React.useRef<HTMLOListElement>(null)

  const play = React.useCallback(
    (steps: readonly SpecStreamStep[]) => {
      stop.current()
      stop.current = playSpecStream(
        steps,
        (line) => {
          push(`${line}\n`)
          setLines((current) => [...current, line])
        },
        finish,
      )
    },
    [finish, push],
  )

  React.useEffect(() => {
    reset()
    setLines([])
    play(session.steps)
    return () => stop.current()
  }, [play, reset, session])

  // Keep the newest line of the stream in view, without moving the page.
  React.useEffect(() => {
    const log = logRef.current
    if (log) log.scrollTop = log.scrollHeight
  }, [lines.length])

  const handleAction = (action: GenerativeUIAction) => {
    const response = session.responses?.[`${action.elementId}:${action.action}`]
    if (response) play(response)
  }

  const ui = (
    <TerminalGenerativeUI spec={spec} streaming={streaming} onAction={handleAction} className={showStream ? undefined : className} />
  )
  if (!showStream) return ui

  return (
    <div className={cn("grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]", className)}>
      <div className="min-w-0">
        <div className="mb-2 flex items-center justify-between text-xs text-terminal-muted">
          <span>what the agent streams</span>
          <span className="tabular-nums">
            {lines.length} {lines.length === 1 ? "patch" : "patches"}
          </span>
        </div>
        <ol
          ref={logRef}
          aria-label="JSON Patch lines streamed by the agent"
          className="terminal-scrollbar h-64 overflow-y-auto rounded border border-terminal-border/60 p-2 text-[11px] leading-relaxed lg:h-[26rem]"
        >
          {lines.map((line, index) => (
            <li key={index} className="truncate text-terminal-muted last:text-terminal-text" title={line}>
              {line}
            </li>
          ))}
        </ol>
      </div>
      <div className="min-w-0">
        <div className="mb-2 text-xs text-terminal-muted">what the person sees</div>
        {ui}
      </div>
    </div>
  )
}
