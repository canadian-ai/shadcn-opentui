import { describe, expect, it, vi } from "vitest"
import { useState } from "react"
import { act, fireEvent, render, screen, waitFor } from "@testing-library/react"
import { createAgent } from "@ui-sdk/react/agent"
import { TerminalSlider } from "@/components/ui/terminal-slider"

describe("TerminalSlider", () => {
  it("renders its label, value and range", () => {
    render(<TerminalSlider label="Volume" defaultValue={[40]} unit="%" />)
    expect(screen.getByText("Volume")).toBeInTheDocument()
    expect(screen.getByText("40%")).toBeInTheDocument()
    expect(screen.getByText("0%")).toBeInTheDocument()
    expect(screen.getByText("100%")).toBeInTheDocument()
  })

  it("is a named slider for screen readers", () => {
    render(<TerminalSlider label="Volume" defaultValue={[40]} />)
    const slider = screen.getByRole("slider", { name: "Volume" })
    expect(slider).toHaveValue("40")
  })

  it("moves with the keyboard and reports arrays", async () => {
    const onValueChange = vi.fn()
    render(<TerminalSlider label="Volume" defaultValue={[40]} onValueChange={onValueChange} />)
    fireEvent.keyDown(screen.getByRole("slider", { name: "Volume" }), { key: "ArrowRight" })
    await waitFor(() => expect(onValueChange).toHaveBeenCalledWith([41]))
  })

  it("draws the ASCII bar", () => {
    render(<TerminalSlider label="Brightness" defaultValue={[50]} ascii width={10} unit="%" />)
    expect(screen.getByText(/\[█████░░░░░\] 50/)).toBeInTheDocument()
  })

  it("can be set by an agent through the UI SDK bridge", async () => {
    const agent = createAgent()
    const onValueCommit = vi.fn()
    render(<TerminalSlider label="Volume" defaultValue={[40]} onValueCommit={onValueCommit} />)

    await waitFor(() => expect(agent.snapshot().some((component) => component.label === "Volume")).toBe(true))
    let result: Awaited<ReturnType<typeof agent.act>> | undefined
    await act(async () => {
      result = await agent.act({ steps: [{ ref: "Volume", action: "setValue", args: [[75]] }] })
    })

    expect(result?.ok).toBe(true)
    await waitFor(() => expect(screen.getByText("75")).toBeInTheDocument())
    expect(onValueCommit).toHaveBeenCalledWith([75])
  })

  it("can be set by an agent when the app controls the value", async () => {
    function Controlled() {
      const [volume, setVolume] = useState([40])
      return <TerminalSlider label="Volume" value={volume} onValueChange={setVolume} />
    }
    const agent = createAgent()
    render(<Controlled />)
    await waitFor(() => expect(agent.snapshot().some((component) => component.label === "Volume")).toBe(true))

    let result: Awaited<ReturnType<typeof agent.act>> | undefined
    await act(async () => {
      result = await agent.act({ steps: [{ ref: "Volume", action: "setValue", args: [[60]] }] })
    })
    expect(result?.ok, JSON.stringify(result)).toBe(true)
    await waitFor(() => expect(screen.getByText("60")).toBeInTheDocument())
  })
})
