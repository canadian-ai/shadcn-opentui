import { describe, expect, it, vi } from "vitest"
import { act, render, screen, waitFor } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { createAgent } from "@ui-sdk/react/agent"
import Home from "@/app/page"

// The page renders outside a Next.js app router here.
vi.mock("next/navigation", async (original) => ({
  ...(await original<typeof import("next/navigation")>()),
  useRouter: () => ({ prefetch: vi.fn(), push: vi.fn(), replace: vi.fn(), back: vi.fn(), forward: vi.fn(), refresh: vi.fn() }),
}))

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
