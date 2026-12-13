"use client"

import { useState } from "react"
import { RotateCcw } from "lucide-react"
import { AgentSessionPlayer } from "@/components/docs/agent-session-player"
import { agentSessionStreams, type AgentSessionUseCase } from "@/lib/demos/agent-session-streams"

const order: AgentSessionUseCase[] = ["database", "code", "parallel", "email", "prompt"]

/** The docs demo: pick a recorded session and watch its stream build the interface. */
export function GenerativeUIDemo() {
  const [useCase, setUseCase] = useState<AgentSessionUseCase>("database")
  const [run, setRun] = useState(0)

  return (
    // bg-terminal-bg follows the site theme, so the session reads in light and dark.
    <div className="space-y-4 rounded-2xl border border-terminal-border bg-terminal-bg p-5 font-mono">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-terminal-border/30 pb-2 text-xs">
        <div className="flex flex-wrap items-center gap-1" role="group" aria-label="Recorded session">
          {order.map((name) => (
            <button
              key={name}
              type="button"
              aria-pressed={useCase === name}
              onClick={() => {
                setUseCase(name)
                setRun((current) => current + 1)
              }}
              className="rounded-md px-3 py-1 text-terminal-muted transition-colors hover:text-terminal-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-terminal-primary aria-pressed:bg-terminal-primary/20 aria-pressed:text-terminal-primary"
            >
              {agentSessionStreams[name].command}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setRun((current) => current + 1)}
          className="inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-terminal-muted transition-colors hover:text-terminal-text focus-visible:outline focus-visible:outline-1 focus-visible:outline-terminal-primary"
        >
          <RotateCcw className="h-3 w-3" />
          Replay
        </button>
      </div>
      <AgentSessionPlayer key={run} session={agentSessionStreams[useCase]} showStream />
    </div>
  )
}
