import { describe, expect, it, vi } from "vitest"
import { act, render, renderHook, screen } from "@testing-library/react"
import userEvent from "@testing-library/user-event"
import { TerminalGenerativeUI, useGenerativeUIStream, type GenerativeUIComponentProps } from "@/components/ui/terminal-generative-ui"
import { compileSpecStream, specLine, terminalCatalog, defineCatalog } from "@/lib/opentui/generative-ui"

const build = (...lines: string[]) => compileSpecStream(lines.join("\n")).spec

describe("TerminalGenerativeUI", () => {
  it("draws every component in the terminal catalog", () => {
    const ids = ["banner", "ask", "text", "md", "status", "code", "edit", "table", "mail", "tasks", "progress", "approve", "pick", "tabs", "input", "panel"]
    const spec = build(
      specLine.root("session"),
      specLine.add("session", "Stack", { gap: 2 }, ids),
      specLine.add("ask", "Message", { text: "/migrate-schema" }),
      specLine.add("text", "Text", { text: "Here is the plan.", tone: "success" }),
      specLine.add("md", "Markdown", { text: "## Steps\n- **Back up** first\n- Run `migrate`\n\n[docs](https://example.com) [bad](javascript:alert(1))" }),
      specLine.add("status", "Status", { label: "Planning the migration" }),
      specLine.add("code", "Code", { code: "SELECT 1;\nSELECT 2;", language: "sql", title: "check.sql", startLine: 10 }),
      specLine.add("edit", "EditBlock", { file: "schema.sql", code: "ALTER TABLE users;", startLine: 4, highlightLines: [4] }),
      specLine.add("table", "Table", { columns: [{ key: "table", header: "Table" }], rows: [{ table: "users" }] }),
      specLine.add("mail", "EmailDraft", { from: "a@b.co", to: "c@d.co", subject: "Proposal", body: "Hi" }),
      specLine.add("tasks", "Tasks", { tasks: [{ id: "lint", label: "lint --fix", status: "running", progress: 40 }] }),
      specLine.add("progress", "Progress", { label: "Copying rows", value: 62 }),
      specLine.add("approve", "Approval", { title: "Run the migration on production?", detail: "12,480 rows" }),
      specLine.add("pick", "Select", { label: "Which database?", options: [{ value: "staging", label: "Staging" }] }),
      specLine.add("banner", "Banner", { text: "migrate" }),
      specLine.add("tabs", "Tabs", { label: "View", options: [{ value: "plan", label: "Plan" }, { value: "sql", label: "SQL" }] }),
      specLine.add("input", "Input", { label: "Name the backup", multiline: true }),
      specLine.add("panel", "Panel", { title: "Summary" }, ["inside"]),
      specLine.add("inside", "Text", { text: "Nested text" }),
    )
    expect(Object.keys(terminalCatalog.components).every((name) => Object.values(spec.elements).some((element) => element.type === name))).toBe(true)

    const onIssue = vi.fn()
    render(<TerminalGenerativeUI spec={spec} onIssue={onIssue} />)

    expect(screen.getByText("/migrate-schema")).toBeInTheDocument()
    expect(screen.getByText("Here is the plan.")).toHaveClass("text-terminal-success")
    expect(screen.getByRole("heading", { name: "Steps" })).toBeInTheDocument()
    expect(screen.getByText("Back up").tagName).toBe("STRONG")
    expect(screen.getByRole("link", { name: "docs" })).toHaveAttribute("href", "https://example.com")
    expect(screen.queryByRole("link", { name: "bad" })).toBeNull()
    expect(screen.getByText("Planning the migration")).toBeInTheDocument()
    expect(screen.getByText("check.sql")).toBeInTheDocument()
    expect(screen.getByText("11")).toBeInTheDocument()
    expect(screen.getByText("schema.sql")).toBeInTheDocument()
    expect(screen.getByRole("columnheader", { name: "Table" })).toBeInTheDocument()
    expect(screen.getByText("Proposal")).toBeInTheDocument()
    expect(screen.getByText("lint --fix")).toBeInTheDocument()
    expect(screen.getByRole("progressbar", { name: "Copying rows" })).toHaveAttribute("aria-valuenow", "62")
    expect(screen.getByRole("group", { name: "Run the migration on production?" })).toBeInTheDocument()
    expect(screen.getByRole("group", { name: "Which database?" })).toBeInTheDocument()
    expect(screen.getByLabelText("Name the backup").tagName).toBe("TEXTAREA")
    expect(screen.getByRole("heading", { name: "migrate" })).toBeInTheDocument()
    expect(screen.getByRole("radio", { name: "Plan" })).toBeChecked()
    expect(screen.getByText("Summary")).toBeInTheDocument()
    expect(screen.getByText("Nested text")).toBeInTheDocument()
    expect(onIssue).not.toHaveBeenCalled()
  })

  it("leaves out what the catalog doesn't allow and draws the rest", () => {
    const spec = build(
      specLine.root("session"),
      specLine.add("session", "Stack", undefined, ["bad", "broken", "late", "good"]),
      specLine.add("bad", "Iframe", { src: "https://evil.example" }),
      specLine.add("broken", "EditBlock", { file: "a.ts" }),
      specLine.add("good", "Text", { text: "Still here" }),
    )
    const onIssue = vi.fn()
    const { container } = render(<TerminalGenerativeUI spec={spec} onIssue={onIssue} />)
    expect(screen.getByText("Still here")).toBeInTheDocument()
    expect(container.querySelector("iframe")).toBeNull()
    expect(onIssue.mock.calls.map(([issue]) => issue.elementId)).toEqual(["bad", "broken"])
  })

  it("never renders model text as HTML", () => {
    const spec = build(
      specLine.root("t"),
      specLine.add("t", "Markdown", { text: '<img src=x onerror="alert(1)"> **<script>alert(2)</script>**' }),
    )
    const { container } = render(<TerminalGenerativeUI spec={spec} />)
    expect(container.querySelector("img, script")).toBeNull()
    expect(container.textContent).toContain("<script>alert(2)</script>")
  })

  it("reports what the person does", async () => {
    const user = userEvent.setup()
    const onAction = vi.fn()
    const spec = build(
      specLine.root("session"),
      specLine.add("session", "Stack", undefined, ["approve", "pick", "input", "tabs"]),
      specLine.add("tabs", "Tabs", { label: "View", options: [{ value: "plan", label: "Plan" }, { value: "sql", label: "SQL" }] }),
      specLine.add("approve", "Approval", { title: "Deploy to production?", confirmLabel: "Deploy" }),
      specLine.add("pick", "Select", { label: "Region", options: [{ value: "yul1", label: "Montréal" }, { value: "iad1", label: "Virginia" }] }),
      specLine.add("input", "Input", { label: "Release name" }),
    )
    render(<TerminalGenerativeUI spec={spec} onAction={onAction} />)

    await user.click(screen.getByRole("button", { name: "Deploy" }))
    expect(onAction).toHaveBeenLastCalledWith({ elementId: "approve", type: "Approval", action: "approve", value: undefined })
    expect(screen.getByText("✓ Approved")).toBeInTheDocument()
    expect(screen.queryByRole("button", { name: "Deploy" })).toBeNull()

    await user.click(screen.getByRole("button", { name: /Montréal/ }))
    expect(onAction).toHaveBeenLastCalledWith({ elementId: "pick", type: "Select", action: "select", value: "yul1" })
    expect(screen.getByRole("button", { name: /Virginia/ })).toBeDisabled()

    await user.type(screen.getByLabelText("Release name"), "v2{Enter}")
    expect(onAction).toHaveBeenLastCalledWith({ elementId: "input", type: "Input", action: "submit", value: "v2" })
    expect(onAction).toHaveBeenCalledTimes(3)

    screen.getByRole("radio", { name: "Plan" }).focus()
    await user.keyboard("{ArrowRight}")
    expect(onAction).toHaveBeenLastCalledWith({ elementId: "tabs", type: "Tabs", action: "select", value: "sql" })
    expect(screen.getByRole("radio", { name: "SQL" })).toBeChecked()
    expect(screen.getByRole("radio", { name: "SQL" })).toHaveFocus()
  })

  it("renders only the element a patch touched", () => {
    const renders: Record<string, number> = {}
    const Counted = ({ id, props }: GenerativeUIComponentProps<{ text: string }>) => {
      renders[id] = (renders[id] ?? 0) + 1
      return <p>{props.text}</p>
    }
    const first = build(
      specLine.root("session"),
      specLine.add("session", "Stack", undefined, ["a", "b"]),
      specLine.add("a", "Text", { text: "one" }),
      specLine.add("b", "Text", { text: "two" }),
    )
    const components = { Text: Counted }
    const { rerender } = render(<TerminalGenerativeUI spec={first} components={components} />)
    const second = compileSpecStream(specLine.set("b", "text", "three"), { initialSpec: first }).spec
    rerender(<TerminalGenerativeUI spec={second} components={components} />)
    expect(screen.getByText("three")).toBeInTheDocument()
    expect(renders).toEqual({ a: 1, b: 2 })
  })

  it("uses your catalog and your components", () => {
    const catalog = defineCatalog({
      components: {
        Stack: terminalCatalog.components.Stack,
        Deploy: { description: "A deploy.", props: { url: { type: "string", required: true } } },
      },
    })
    const spec = build(
      specLine.root("session"),
      specLine.add("session", "Stack", undefined, ["d", "t"]),
      specLine.add("d", "Deploy", { url: "preview.example" }),
      specLine.add("t", "Text", { text: "Not in this catalog" }),
    )
    render(
      <TerminalGenerativeUI
        spec={spec}
        catalog={catalog}
        components={{ Deploy: ({ props }: GenerativeUIComponentProps<{ url: string }>) => <output>{props.url}</output> }}
      />,
    )
    expect(screen.getByText("preview.example")).toBeInTheDocument()
    expect(screen.queryByText("Not in this catalog")).toBeNull()
  })
})

describe("useGenerativeUIStream", () => {
  it("updates the spec as chunks arrive and tracks streaming", () => {
    const { result } = renderHook(() => useGenerativeUIStream())
    expect(result.current.streaming).toBe(false)
    act(() => result.current.push(`${specLine.root("s")}\n${specLine.add("s", "Text", { text: "hi" })}`))
    expect(result.current.streaming).toBe(true)
    expect(result.current.spec.elements.s).toBeUndefined()
    act(() => result.current.finish())
    expect(result.current.streaming).toBe(false)
    expect(result.current.spec.elements.s.props).toEqual({ text: "hi" })
    act(() => result.current.push("{broken\n"))
    expect(result.current.issues).toHaveLength(1)
    act(() => result.current.reset())
    expect(result.current.spec).toEqual({ root: null, elements: {} })
    expect(result.current.issues).toEqual([])
  })

  it("consumes a byte stream to the end", async () => {
    const { result } = renderHook(() => useGenerativeUIStream())
    const bytes = new TextEncoder().encode(`${specLine.root("s")}\n${specLine.add("s", "Text", { text: "héllo 日本" })}\n`)
    const body = new ReadableStream<Uint8Array>({
      start(controller) {
        // Split in the middle of a multi-byte character.
        controller.enqueue(bytes.slice(0, bytes.length - 6))
        controller.enqueue(bytes.slice(bytes.length - 6))
        controller.close()
      },
    })
    await act(async () => {
      await result.current.consume(body)
    })
    expect(result.current.streaming).toBe(false)
    expect(result.current.spec.elements.s.props).toEqual({ text: "héllo 日本" })
  })
})
