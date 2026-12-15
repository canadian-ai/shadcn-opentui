"use client"

import * as React from "react"
import { definePrimitive } from "@ui-sdk/core"
import { usePart, usePrimitive } from "@ui-sdk/react/primitive"
import { Terminal, type TerminalController, type TerminalLine, type TerminalProps } from "@/components/ui/terminal"

/**
 * Decides whether a command needs a person's approval before an agent runs
 * it. Return a sentence that says why, like "Deletes the production
 * database", or nothing to let it run.
 */
type RequiresApproval = (command: string) => string | false | null | undefined

/** Asks the person. Resolve true to run the command. */
type Approve = (reason: string, command: string) => boolean | Promise<boolean>

type TerminalAgentOptions = {
  // Not `controller`: the UI SDK reserves that option name for a controller
  // object whose type the api must match.
  terminal?: React.RefObject<TerminalController | null>
  requiresApproval?: RequiresApproval
  approve?: Approve
  outputLines?: number
}

type TerminalAgentState = {
  /** The last lines of output, newest last. What an agent reads in the snapshot. */
  value: string[]
  /** Whether a command is running. */
  busy: boolean
}

function formatLine(line: TerminalLine) {
  return line.type === "error" ? `error: ${line.content}` : line.content
}

function defaultApprove(reason: string, command: string) {
  if (typeof window === "undefined" || typeof window.confirm !== "function") return false
  return window.confirm(`${reason}\n\nLet the agent run "${command}"?`)
}

/**
 * A terminal as a UI SDK primitive. Its `run` and `clear` actions are what an
 * agent connected through `createAgent` from `@ui-sdk/react/agent` can call,
 * and its `value` holds the latest output. Agent commands go through the
 * Terminal's own command path, so they appear in its output and history like
 * typed commands.
 */
const terminalAgent = definePrimitive({
  name: "terminal",
  options: {
    terminal: "value",
    requiresApproval: "value",
    approve: "action",
    outputLines: "number",
  },
  state: (_options: TerminalAgentOptions): TerminalAgentState => ({ value: [], busy: false }),
  api: (context) => {
    const controller = () => {
      const current = context.options().terminal?.current
      if (!current) throw new Error("The terminal isn't on the page yet.")
      return current
    }

    const syncOutput = (lines: TerminalLine[]) => {
      const count = context.options().outputLines ?? 20
      context.store.set({ value: lines.slice(-count).map(formatLine) })
    }

    return {
      /** Runs a command as if the person typed it. */
      async run(command: string) {
        if (typeof command !== "string" || !command.trim()) {
          throw new Error('run takes a command, like "help".')
        }
        const terminal = controller()
        if (terminal.isBusy()) {
          throw new Error("The terminal is still running a command. Read its output, then try again.")
        }

        const { requiresApproval, approve = defaultApprove } = context.options()
        const reason = requiresApproval?.(command.trim())
        if (reason) {
          context.store.set({ busy: true })
          let approved = false
          try {
            approved = await approve(reason, command.trim())
          } finally {
            context.store.set({ busy: false })
          }
          if (!approved) {
            terminal.print(`The person said no to "${command.trim()}": ${reason}`, "error")
            syncOutput(terminal.getLines())
            throw new Error(`The person said no to "${command.trim()}": ${reason}`)
          }
        }

        context.store.set({ busy: true })
        try {
          await terminal.run(command)
        } finally {
          syncOutput(terminal.getLines())
          context.store.set({ busy: false })
        }
      },
      /** Clears the output. */
      clear() {
        const terminal = controller()
        terminal.clear()
        syncOutput(terminal.getLines())
      },
      syncOutput,
    }
  },
  slots: (slot) => ({
    root: slot<object, TerminalAgentState>({
      role: "group",
      state: (state) => state,
      attrs: (state) => ({ "aria-busy": state.busy ? "true" : undefined }),
    }),
  }),
  agent: { actions: ["run", "clear"] },
})

interface AgentTerminalProps extends Omit<TerminalProps, "controllerRef"> {
  /** The terminal's name. Screen readers announce it, and an agent uses it to find the terminal. */
  label: string
  /** Which commands need a person's approval before an agent runs them. */
  requiresApproval?: RequiresApproval
  /** Asks the person to approve a command. Defaults to `window.confirm`. */
  approve?: Approve
  /** How many output lines an agent reads. Defaults to 20. */
  outputLines?: number
  /** Receives the TerminalController, for running commands from your own code. */
  controllerRef?: React.Ref<TerminalController>
}

/**
 * A Terminal that agents can use. Create the bridge once with
 * `createAgent()` from `@ui-sdk/react/agent`; the terminal then appears in
 * `agent.snapshot()`, and `agent.act({ steps: [{ ref: label, action: "run", args: ["help"] }] })`
 * runs a command. Commands matched by `requiresApproval` wait for the person.
 */
function AgentTerminal({
  label,
  requiresApproval,
  approve,
  outputLines,
  controllerRef,
  onLinesChange,
  ...props
}: AgentTerminalProps) {
  const controller = React.useRef<TerminalController | null>(null)
  const handle = usePrimitive(terminalAgent, { terminal: controller, requiresApproval, approve, outputLines })

  React.useImperativeHandle(controllerRef, () => controller.current as TerminalController, [])

  const handleLinesChange = React.useCallback(
    (lines: TerminalLine[]) => {
      handle.api.syncOutput(lines)
      onLinesChange?.(lines)
    },
    [handle, onLinesChange],
  )

  return usePart(
    handle,
    "root",
    {},
    {
      "aria-label": label,
      children: <Terminal {...props} controllerRef={controller} onLinesChange={handleLinesChange} />,
    },
    "div",
  )
}

export { AgentTerminal, terminalAgent }
export type { AgentTerminalProps, Approve, RequiresApproval, TerminalAgentState }
