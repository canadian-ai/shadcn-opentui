import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, render } from "@testing-library/react"
import { TerminalStreamText, estimateStreamDurationMs } from "@/components/ui/terminal-stream-text"

const text = "The original email reads too passive. I'll restructure it."
// speed 85 → 80 ms per word
const SPEED = 85
const WORD_MS = 80

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["requestAnimationFrame", "cancelAnimationFrame", "performance", "setTimeout", "Date"] })
})
afterEach(() => vi.useRealTimers())

const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms))
const visibleText = (root: HTMLElement) => {
  const clone = root.cloneNode(true) as HTMLElement
  clone.querySelectorAll('[aria-hidden="true"]').forEach((node) => node.remove())
  return clone.textContent
}

describe("TerminalStreamText", () => {
  it("lays out the whole text from the start, so lines never re-wrap", () => {
    const { container } = render(<TerminalStreamText speed={SPEED}>{text}</TerminalStreamText>)
    const root = container.firstElementChild as HTMLElement
    // Visible and still-hidden text together are always the full text.
    expect(root.textContent).toBe(text)
    advance(WORD_MS * 3)
    expect(root.textContent).toBe(text)
    expect(root.querySelector(".invisible")?.textContent?.length).toBeGreaterThan(0)
  })

  it("keeps the cursor right after the last visible word", () => {
    const { container } = render(<TerminalStreamText speed={SPEED} mode="fade">{text}</TerminalStreamText>)
    const root = container.firstElementChild as HTMLElement
    advance(WORD_MS * 4 + 5)
    const cursorHolder = root.querySelector("[data-terminal-cursor]")!.parentElement!
    const before = Array.from(root.childNodes).slice(0, Array.from(root.childNodes).indexOf(cursorHolder))
    expect(before.map((node) => node.textContent).join("")).toBe("The original email reads too ")
    expect(cursorHolder.nextElementSibling).toHaveClass("invisible")
    expect(visibleText(root)).toBe("The original email reads too ")
  })

  it("only animates the newest words, with no growing delay", () => {
    const { container } = render(<TerminalStreamText speed={SPEED} mode="fade">{text}</TerminalStreamText>)
    advance(WORD_MS * 8)
    const fading = container.querySelectorAll(".terminal-stream-word")
    expect(fading.length).toBeGreaterThan(0)
    expect(fading.length).toBeLessThanOrEqual(4)
    fading.forEach((word) => expect((word as HTMLElement).style.animationDelay).toBe(""))
  })

  it("finishes once, even when the parent passes a new onComplete every render", () => {
    const onComplete = vi.fn()
    const { container, rerender } = render(
      <TerminalStreamText speed={SPEED} onComplete={() => onComplete()}>
        {text}
      </TerminalStreamText>,
    )
    for (let index = 0; index < 20; index++) {
      advance(WORD_MS)
      rerender(
        <TerminalStreamText speed={SPEED} onComplete={() => onComplete()}>
          {text}
        </TerminalStreamText>,
      )
    }
    advance(WORD_MS * 5)
    expect(onComplete).toHaveBeenCalledTimes(1)
    expect(visibleText(container.firstElementChild as HTMLElement)).toBe(text)
    expect(container.querySelector("[data-terminal-cursor]")).toBeNull()
  })

  it("pauses when disabled and carries on where it stopped", () => {
    const { container, rerender } = render(<TerminalStreamText speed={SPEED}>{text}</TerminalStreamText>)
    advance(WORD_MS * 3 + 5)
    const root = () => container.firstElementChild as HTMLElement
    const shown = visibleText(root())
    rerender(<TerminalStreamText speed={SPEED} enabled={false}>{text}</TerminalStreamText>)
    advance(WORD_MS * 5)
    expect(visibleText(root())).toBe(shown)
    rerender(<TerminalStreamText speed={SPEED}>{text}</TerminalStreamText>)
    advance(WORD_MS + 5)
    expect(visibleText(root())!.length).toBeGreaterThan(shown!.length)
  })

  it("starts over when the text changes", () => {
    const { container, rerender } = render(<TerminalStreamText speed={SPEED}>{text}</TerminalStreamText>)
    advance(WORD_MS * 20)
    rerender(<TerminalStreamText speed={SPEED}>{"A brand new reply"}</TerminalStreamText>)
    advance(20) // first animation frame
    expect(visibleText(container.firstElementChild as HTMLElement)).toBe("A ")
  })

  it("keeps its place when the text only grows, like a reply still arriving", () => {
    const { container, rerender } = render(<TerminalStreamText speed={SPEED}>{"The original email"}</TerminalStreamText>)
    advance(WORD_MS * 2 + 5)
    const root = () => container.firstElementChild as HTMLElement
    expect(visibleText(root())).toBe("The original email")
    rerender(<TerminalStreamText speed={SPEED}>{"The original email reads too passive."}</TerminalStreamText>)
    advance(20)
    // Nothing already shown is hidden again.
    expect(visibleText(root())?.startsWith("The original email")).toBe(true)
    advance(WORD_MS * 3)
    expect(visibleText(root())).toBe("The original email reads too passive.")
  })

  it("shows everything at once for people who prefer less motion", () => {
    const matchMedia = window.matchMedia
    window.matchMedia = ((query: string) => ({ ...matchMedia(query), matches: query.includes("reduce") })) as typeof window.matchMedia
    const onComplete = vi.fn()
    try {
      const { container } = render(<TerminalStreamText speed={SPEED} onComplete={onComplete}>{text}</TerminalStreamText>)
      expect(visibleText(container.firstElementChild as HTMLElement)).toBe(text)
      expect(onComplete).toHaveBeenCalledTimes(1)
    } finally {
      window.matchMedia = matchMedia
    }
  })

  it("estimates the same duration it takes", () => {
    expect(estimateStreamDurationMs(text, { speed: SPEED })).toBe(9 * WORD_MS)
  })
})
