import { afterEach, beforeEach, describe, expect, it, vi } from "vitest"
import { act, fireEvent, render, screen } from "@testing-library/react"

const prefetch = vi.fn()
const linkProps: Array<{ href: unknown; prefetch: unknown }> = []
vi.mock("next/navigation", () => ({ useRouter: () => ({ prefetch }) }))
vi.mock("next/link", () => ({
  default: ({ href, prefetch: p, children, ...rest }: any) => {
    linkProps.push({ href, prefetch: p })
    return (
      <a href={typeof href === "string" ? href : href.pathname} data-prefetch={String(p)} {...rest}>
        {children}
      </a>
    )
  },
}))

import { DeferredLink } from "@/components/deferred-link"
import { releaseDeferredPrefetch, resetDeferredPrefetch } from "@/lib/deferred-prefetch"

beforeEach(() => {
  resetDeferredPrefetch()
  prefetch.mockClear()
  linkProps.length = 0
})
afterEach(() => vi.useRealTimers())

describe("DeferredLink", () => {
  it("doesn't prefetch on sight until the page releases it", () => {
    render(<DeferredLink href="/docs">Docs</DeferredLink>)
    expect(screen.getByText("Docs")).toHaveAttribute("data-prefetch", "false")
    act(() => releaseDeferredPrefetch())
    // Back to Next's default.
    expect(screen.getByText("Docs")).toHaveAttribute("data-prefetch", "undefined")
  })

  it("still prefetches straight away on hover, focus and touch", () => {
    render(<DeferredLink href="/docs/agents">Agents</DeferredLink>)
    const link = screen.getByText("Agents")
    fireEvent.mouseEnter(link)
    fireEvent.focus(link)
    fireEvent.touchStart(link)
    expect(prefetch).toHaveBeenCalledTimes(3)
    expect(prefetch).toHaveBeenCalledWith("/docs/agents")
  })

  it("never prefetches external links or ones that opt out", () => {
    render(
      <>
        <DeferredLink href="https://github.com/canadian-ai/shadcn-opentui">GitHub</DeferredLink>
        <DeferredLink href="//cdn.example.com/x">CDN</DeferredLink>
        <DeferredLink href="/docs" prefetch={false}>
          Off
        </DeferredLink>
      </>,
    )
    for (const name of ["GitHub", "CDN", "Off"]) fireEvent.mouseEnter(screen.getByText(name))
    expect(prefetch).not.toHaveBeenCalled()
    act(() => releaseDeferredPrefetch())
    expect(screen.getByText("Off")).toHaveAttribute("data-prefetch", "false")
  })

  it("releases on its own once the page has loaded and gone idle", () => {
    vi.useFakeTimers()
    render(<DeferredLink href="/docs">Docs</DeferredLink>)
    expect(screen.getByText("Docs")).toHaveAttribute("data-prefetch", "false")
    act(() => vi.advanceTimersByTime(3000))
    expect(screen.getByText("Docs")).toHaveAttribute("data-prefetch", "false")
    act(() => vi.advanceTimersByTime(4000))
    expect(screen.getByText("Docs")).toHaveAttribute("data-prefetch", "undefined")
  })
})
