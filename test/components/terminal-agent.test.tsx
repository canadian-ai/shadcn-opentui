import { describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { AgentTerminal } from "@/components/ui/terminal-agent"

const commands = {
  greet: {
    name: "greet",
    description: "Say hello",
    handler: (args: string[], context?: any) => {
      context?.addLine?.(`hello ${args[0] ?? "world"}`, "success")
    },
  },
  "drop-db": {
    name: "drop-db",
    description: "Delete the database",
    handler: (_args: string[], context?: any) => {
      context?.addLine?.("database deleted", "success")
    },
  },
}

const requiresApproval = (command: string) => (command.startsWith("drop-") ? "Deletes data" : false)

function terminalOf(agent: ReturnType<typeof createAgent>) {
  return agent.snapshot().find((component) => component.component === "terminal") as
    | { ref: string; label?: string; value?: string[]; actions?: string[] }
    | undefined
}

describe("AgentTerminal", () => {
  it("appears in the agent snapshot with its label, actions and output", async () => {
    const agent = createAgent()
    render(<AgentTerminal label="Deploy console" welcomeMessage={["Ready"]} commands={commands} />)

    await waitFor(() => expect(terminalOf(agent)).toBeDefined())
    const terminal = terminalOf(agent)!
    expect(terminal.label).toBe("Deploy console")
    expect(terminal.actions).toEqual(["run", "clear"])
    expect(terminal.value).toEqual(["Ready"])
  })

  it("runs a command for the agent through the terminal's own command path", async () => {
    const agent = createAgent()
    render(<AgentTerminal label="Deploy console" welcomeMessage={[]} commands={commands} />)
    await waitFor(() => expect(terminalOf(agent)).toBeDefined())

    let result: Awaited<ReturnType<typeof agent.act>> | undefined
    await act(async () => {
      result = await agent.act({ steps: [{ ref: "Deploy console", action: "run", args: ["greet Ada"] }] })
    })
    expect(result?.ok).toBe(true)

    await waitFor(() => expect(terminalOf(agent)?.value).toEqual(["$ greet Ada", "hello Ada"]))
    expect(screen.getByText("hello Ada")).toBeInTheDocument()
  })

  it("reflects commands the person types", async () => {
    const agent = createAgent()
    render(<AgentTerminal label="Deploy console" welcomeMessage={[]} commands={commands} />)
    await waitFor(() => expect(terminalOf(agent)).toBeDefined())

    const input = screen.getByRole("textbox")
    fireEvent.change(input, { target: { value: "greet Grace" } })
    fireEvent.keyDown(input, { key: "Enter" })

    await waitFor(() => expect(terminalOf(agent)?.value).toContain("hello Grace"))
  })

  it("waits for the person before running a command that needs approval", async () => {
    const agent = createAgent()
    const approve = vi.fn().mockResolvedValue(true)
    render(
      <AgentTerminal
        label="Deploy console"
        welcomeMessage={[]}
        commands={commands}
        requiresApproval={requiresApproval}
        approve={approve}
      />,
    )
    await waitFor(() => expect(terminalOf(agent)).toBeDefined())

    await act(async () => {
      await agent.act({ steps: [{ ref: "Deploy console", action: "run", args: ["drop-db"] }] })
    })

    await waitFor(() => expect(terminalOf(agent)?.value).toContain("database deleted"))
    expect(approve).toHaveBeenCalledWith("Deletes data", "drop-db")
  })

  it("does not run a command the person refuses", async () => {
    const agent = createAgent()
    const approve = vi.fn().mockResolvedValue(false)
    render(
      <AgentTerminal
        label="Deploy console"
        welcomeMessage={[]}
        commands={commands}
        requiresApproval={requiresApproval}
        approve={approve}
      />,
    )
    await waitFor(() => expect(terminalOf(agent)).toBeDefined())

    await act(async () => {
      await agent.act({ steps: [{ ref: "Deploy console", action: "run", args: ["drop-db"] }] })
    })

    await waitFor(() =>
      expect(terminalOf(agent)?.value).toEqual(['error: The person said no to "drop-db": Deletes data']),
    )
    expect(screen.queryByText("database deleted")).not.toBeInTheDocument()
  })

  it("lets the agent clear the output", async () => {
    const agent = createAgent()
    render(<AgentTerminal label="Deploy console" welcomeMessage={["Ready"]} commands={commands} />)
    await waitFor(() => expect(terminalOf(agent)?.value).toEqual(["Ready"]))

    await act(async () => {
      await agent.act({ steps: [{ ref: "Deploy console", action: "clear" }] })
    })

    await waitFor(() => expect(terminalOf(agent)?.value).toEqual([]))
  })

  it("refuses actions it does not offer", async () => {
    const agent = createAgent()
    render(<AgentTerminal label="Deploy console" welcomeMessage={[]} commands={commands} />)
    await waitFor(() => expect(terminalOf(agent)).toBeDefined())

    const result = await agent.act({ steps: [{ ref: "Deploy console", action: "syncOutput", args: [[]] }] })
    expect(result.ok).toBe(false)
  })
})
