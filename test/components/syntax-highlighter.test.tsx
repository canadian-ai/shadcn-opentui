import { describe, expect, it, vi } from "vitest"
import { act } from "react"
import { renderToString } from "react-dom/server"
import { hydrateRoot } from "react-dom/client"
import { render } from "@testing-library/react"
import { Prism } from "prism-react-renderer"
import { SyntaxHighlighter } from "@/components/docs/syntax-highlighter"

// hydrateRoot is driven with act() here, outside Testing Library.
;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true

const code = 'const greeting = "hello"\nconsole.log(greeting)'

function serverRender(element: React.ReactElement) {
  // renderToString runs with window present in jsdom; hide it so the component takes its server path.
  const saved = globalThis.window
  // @ts-expect-error simulate the server
  delete globalThis.window
  try {
    return renderToString(element)
  } finally {
    globalThis.window = saved
  }
}

describe("SyntaxHighlighter", () => {
  it("highlights when it renders on the client", () => {
    let tokenized = 0
    const countTokenize = () => {
      tokenized++
    }
    Prism.hooks.add("before-tokenize", countTokenize)
    const { container } = render(<SyntaxHighlighter code={code} language="ts" />)
    const hooks = Prism.hooks.all["before-tokenize"]
    hooks.splice(hooks.indexOf(countTokenize), 1)
    // Control for the hydration test below: a fresh render does tokenize.
    expect(tokenized).toBeGreaterThan(0)
    expect(container.querySelectorAll("pre span[style]").length).toBeGreaterThan(3)
    expect(container.textContent).toContain('console.log(greeting)')
  })

  it("keeps the server's highlighted markup while hydrating, without errors", async () => {
    const element = <SyntaxHighlighter code={code} language="ts" />
    const html = serverRender(element)
    expect(html).toContain("<pre")

    const container = document.createElement("div")
    container.innerHTML = html
    document.body.appendChild(container)
    const serverMarkup = container.innerHTML
    let tokenized = 0
    const countTokenize = () => {
      tokenized++
    }
    Prism.hooks.add("before-tokenize", countTokenize)
    const onRecoverableError = vi.fn()
    const consoleError = vi.spyOn(console, "error").mockImplementation(() => {})

    let root: ReturnType<typeof hydrateRoot>
    await act(async () => {
      root = hydrateRoot(container, element, { onRecoverableError })
    })

    expect(onRecoverableError).not.toHaveBeenCalled()
    expect(consoleError.mock.calls.map((call) => String(call[0]).slice(0, 300))).toEqual([])
    // Same highlighted markup, and Prism never ran in the browser.
    expect(container.innerHTML).toBe(serverMarkup)
    expect(tokenized).toBe(0)
    const hooks = Prism.hooks.all["before-tokenize"]
    hooks.splice(hooks.indexOf(countTokenize), 1)

    consoleError.mockRestore()
    await act(async () => root!.unmount())
    container.remove()
  })

  it("highlights the new code when props change after hydrating", async () => {
    const html = serverRender(<SyntaxHighlighter code={code} language="ts" />)
    const container = document.createElement("div")
    container.innerHTML = html
    document.body.appendChild(container)

    let root: ReturnType<typeof hydrateRoot>
    await act(async () => {
      root = hydrateRoot(container, <SyntaxHighlighter code={code} language="ts" />)
    })
    await act(async () => {
      root!.render(<SyntaxHighlighter code={"const other = 42"} language="ts" />)
    })

    expect(container.textContent).toContain("const other = 42")
    expect(container.textContent).not.toContain("greeting")
    expect(container.querySelectorAll("pre span[style]").length).toBeGreaterThan(2)
    await act(async () => root!.unmount())
    container.remove()
  })
})
