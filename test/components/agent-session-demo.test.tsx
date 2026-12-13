import { describe, expect, it } from "vitest"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import Home from "@/app/page"

type Snapshot = { ref: string; component: string; label?: string; value?: unknown; actions?: string[] }

describe("home page agent session", () => {
  it("lets a connected agent switch the example through the UI SDK tabs", async () => {
    const user = userEvent.setup()
    const agent = createAgent()
    render(<Home />)

    await user.click(screen.getByRole("button", { name: /agent session/i }))
    const tabs = await waitFor(() => {
      const found = (agent.snapshot() as Snapshot[]).find((item) => item.label === "Agent session example")
      expect(found).toBeDefined()
      return found!
    })
    expect(tabs.value).toBe("code")
    expect(await screen.findByText("/improve-the-ui")).toBeInTheDocument()

    let result: Awaited<ReturnType<typeof agent.act>> | undefined
    await act(async () => {
      result = await agent.act({ steps: [{ ref: tabs.ref, action: "select", args: ["email"] }] })
    })
    expect(result?.ok).toBe(true)
    expect(await screen.findByText("/rewrite-email")).toBeInTheDocument()
    expect(screen.getByRole("tab", { name: "Email" })).toHaveAttribute("aria-selected", "true")
  })

  it("generates the session from a stream: the status names the work and goes away", async () => {
    const user = userEvent.setup()
    render(<Home />)
    await user.click(screen.getByRole("button", { name: /start demo session/i }))

    // The status line comes from the stream, not a fixed "Thinking".
    expect(await screen.findByText("Reading components/ui/button.tsx", {}, { timeout: 3000 })).toBeInTheDocument()
    expect(screen.queryByText("Thinking")).toBeNull()
    const log = screen.getByRole("list", { name: /json patch lines/i })
    expect(log.textContent).toContain('"path":"/elements/status"')

    // It ends with an approval, and no status is left on screen.
    const approve = await screen.findByRole("button", { name: "Apply" }, { timeout: 12000 })
    expect(document.querySelector('[data-generative-ui] [role="status"]')).toBeNull()

    // Approving sends the action back; the agent's next lines extend the same session.
    await user.click(approve)
    expect(await screen.findByText("secondary variant", {}, { timeout: 3000 })).toBeInTheDocument()
    expect(await screen.findByText(/All three variants/, {}, { timeout: 6000 })).toBeInTheDocument()
  }, 30000)

  it("keeps the project strategy on the about page, not the home page", async () => {
    render(<Home />)
    expect(screen.queryByText("Shadcn OpenTUI Strategy")).toBeNull()
    expect(screen.getAllByRole("link", { name: "About" })[0]).toHaveAttribute("href", "/about")
    const { default: About } = await import("@/app/about/page")
    render(<About />)
    expect(screen.getByText("Shadcn OpenTUI Strategy")).toBeInTheDocument()
    expect(screen.getByRole("heading", { name: /OpenTUI 0\.9\.17 compatibility/ })).toBeInTheDocument()
    expect(screen.getByText("<tab-select>")).toBeInTheDocument()
  })

  it("switches with the arrow keys like any tab list", async () => {
    const user = userEvent.setup()
    render(<Home />)
    await user.click(screen.getByRole("button", { name: /agent session/i }))
    const code = await screen.findByRole("tab", { name: "Code" })
    await user.click(code)
    await user.keyboard("{ArrowRight}")
    expect(screen.getByRole("tab", { name: "Email" })).toHaveAttribute("aria-selected", "true")
    expect(await screen.findByText("/rewrite-email")).toBeInTheDocument()
  })
})
