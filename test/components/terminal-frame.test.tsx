import { describe, expect, it } from "vitest"
import { render, screen } from "@testing-library/react"
import fixture from "../fixtures/opentui-frame.json"
import { TerminalFrame } from "@/components/ui/terminal-frame"
import type { SerializedFrame } from "@/lib/opentui/captured-frame"

const real = fixture.frame as SerializedFrame

describe("TerminalFrame", () => {
  it("draws a real OpenTUI frame as text screen readers can read", () => {
    render(<TerminalFrame frame={real} label="Deploy app" />)
    const pre = screen.getByLabelText("Deploy app")
    expect(pre.tagName).toBe("PRE")
    expect(pre.textContent).toContain("status: ok")
    expect(pre.textContent).toContain("deploys 1 · 日本 🚀")
    expect(pre.querySelectorAll(":scope > div")).toHaveLength(real.rows)
  })

  it("styles colour, bold and wide characters", () => {
    render(<TerminalFrame frame={real} label="Deploy app" />)
    const status = screen.getByText("status: ok")
    expect(status.style.color).toBe("rgb(0, 255, 136)")
    expect(status.style.fontWeight).toBe("700")
    const wide = screen.getByText(/日本/)
    expect(wide.style.width).toBe("19ch")
    expect(wide.style.display).toBe("inline-block")
  })

  it("leaves theme-coloured text unstyled so it follows the page", () => {
    render(<TerminalFrame frame={real} label="Deploy app" />)
    expect(screen.getByText(/Deploy─/).getAttribute("style")).toBeNull()
  })

  it("patches a changed row in place when the next frame arrives", () => {
    const next: SerializedFrame = JSON.parse(JSON.stringify(real))
    const row = next.lines.findIndex((line) => line.spans.some((span) => span.text.includes("deploys 1")))
    next.lines[row].spans = next.lines[row].spans.map((span) => ({ ...span, text: span.text.replace("deploys 1", "deploys 2") }))

    const { rerender } = render(<TerminalFrame frame={real} label="Deploy app" />)
    const firstRows = Array.from(screen.getByLabelText("Deploy app").children)
    rerender(<TerminalFrame frame={next} label="Deploy app" />)
    const nextRows = Array.from(screen.getByLabelText("Deploy app").children)

    expect(nextRows[row].textContent).toContain("deploys 2")
    nextRows.forEach((node, index) => expect(node).toBe(firstRows[index]))
  })

  it("handles an empty frame", () => {
    render(<TerminalFrame frame={{ version: 1, cols: 0, rows: 0, cursor: [0, 0], lines: [] }} label="Nothing yet" />)
    expect(screen.getByLabelText("Nothing yet").textContent).toBe("")
  })
})
