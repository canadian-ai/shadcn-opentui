import { describe, expect, it, vi } from "vitest"
import {
  applySpecPatch,
  catalogPrompt,
  checkElement,
  compileSpecStream,
  createEmptySpec,
  createSpecStream,
  orderedElementIds,
  playSpecStream,
  specLine,
  terminalCatalog,
  validateSpec,
} from "@/lib/opentui/generative-ui"

const session = [
  specLine.root("session"),
  specLine.add("session", "Stack", undefined, ["ask", "status"]),
  specLine.add("ask", "Message", { text: "/improve-the-ui" }),
  specLine.add("status", "Status", { label: "Reading button.tsx" }),
]

describe("spec patches", () => {
  it("builds a spec line by line", () => {
    const { spec, issues } = compileSpecStream(session.join("\n"))
    expect(issues).toEqual([])
    expect(spec.root).toBe("session")
    expect(orderedElementIds(spec)).toEqual(["session", "ask", "status"])
    expect(spec.elements.status.props).toEqual({ label: "Reading button.tsx" })
  })

  it("never changes the spec it was given, and keeps untouched elements identical", () => {
    const before = compileSpecStream(session.join("\n")).spec
    const frozen = JSON.stringify(before)
    const after = applySpecPatch(before, { op: "replace", path: "/elements/status/props/label", value: "Writing the edit" })
    expect(JSON.stringify(before)).toBe(frozen)
    expect(after.elements.status.props?.label).toBe("Writing the edit")
    expect(after.elements.ask).toBe(before.elements.ask)
    expect(after.elements.status).not.toBe(before.elements.status)
  })

  it("appends to and edits inside lists", () => {
    let spec = compileSpecStream(session.join("\n")).spec
    spec = applySpecPatch(spec, { op: "add", path: "/elements/session/children/-", value: "done" })
    expect(spec.elements.session.children).toEqual(["ask", "status", "done"])
    spec = applySpecPatch(spec, {
      op: "add",
      path: "/elements/tasks",
      value: { type: "Tasks", props: { tasks: [{ id: "lint", label: "lint", status: "pending" }] } },
    })
    spec = applySpecPatch(spec, { op: "replace", path: "/elements/tasks/props/tasks/0/status", value: "running" })
    expect((spec.elements.tasks.props?.tasks as Array<{ status: string }>)[0].status).toBe("running")
    spec = applySpecPatch(spec, { op: "remove", path: "/elements/session/children/1" })
    expect(spec.elements.session.children).toEqual(["ask", "done"])
  })

  it("removes an element and skips its id when ordering", () => {
    let spec = compileSpecStream(session.join("\n")).spec
    spec = applySpecPatch(spec, { op: "remove", path: "/elements/status" })
    expect(spec.elements.status).toBeUndefined()
    expect(orderedElementIds(spec)).toEqual(["session", "ask"])
  })

  it("creates props when a model sets one before props exists", () => {
    let spec = applySpecPatch(createEmptySpec(), { op: "add", path: "/elements/a", value: { type: "Text" } })
    spec = applySpecPatch(spec, { op: "add", path: "/elements/a/props/text", value: "hi" })
    expect(spec.elements.a.props).toEqual({ text: "hi" })
  })

  it("refuses malformed and unsafe patches", () => {
    const spec = compileSpecStream(session.join("\n")).spec
    expect(() => applySpecPatch(spec, { op: "add", path: "/elements/x", value: { props: {} } })).toThrow(/type/)
    expect(() => applySpecPatch(spec, { op: "add", path: "/elements/__proto__", value: { type: "Text" } })).toThrow(/__proto__/)
    expect(() => applySpecPatch(spec, { op: "add", path: "/elements/ask/props/constructor/x", value: 1 })).toThrow(/constructor/)
    expect(() => applySpecPatch(spec, { op: "replace", path: "/elements/missing/props/a", value: 1 })).toThrow(/no element "missing"/)
    expect(() => applySpecPatch(spec, { op: "replace", path: "/elements/ask/type", value: 5 })).toThrow(/valid type/)
    expect(() => applySpecPatch(spec, { op: "add", path: "/state/x", value: 1 })).toThrow(/\/root or \/elements/)
    expect(() => applySpecPatch(spec, { op: "add", path: "/elements/session/children/9", value: "x" })).toThrow(/position/)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
  })
})

describe("spec stream", () => {
  it("reads lines split across chunks", () => {
    const stream = createSpecStream()
    const jsonl = session.join("\n") + "\n"
    let applied = 0
    for (let index = 0; index < jsonl.length; index += 7) applied += stream.push(jsonl.slice(index, index + 7)).applied.length
    expect(applied).toBe(4)
    expect(orderedElementIds(stream.spec)).toEqual(["session", "ask", "status"])
  })

  it("reads a last line with no newline when the stream ends", () => {
    const stream = createSpecStream()
    expect(stream.push(specLine.root("a")).applied).toHaveLength(0)
    expect(stream.end().applied).toHaveLength(1)
    expect(stream.spec.root).toBe("a")
  })

  it("keeps going past a bad line and reports it", () => {
    const { spec, issues, text } = compileSpecStream(
      ["```jsonl", "Here is the interface:", session[0], "{not json", session[1], '{"op":"add","path":"/nope","value":1}', "```"].join("\n"),
    )
    expect(spec.root).toBe("session")
    expect(spec.elements.session).toBeDefined()
    expect(text).toEqual(["Here is the interface:"])
    expect(issues.map((issue) => issue.line)).toEqual([4, 6])
  })

  it("stops growing at maxElements", () => {
    const lines = Array.from({ length: 5 }, (_, index) => specLine.add(`t${index}`, "Text", { text: "x" }))
    const { spec, issues } = compileSpecStream(lines.join("\n"), { maxElements: 3 })
    expect(Object.keys(spec.elements)).toHaveLength(3)
    expect(issues).toHaveLength(2)
    expect(issues[0].message).toMatch(/limited to 3/)
  })

  it("continues from an earlier spec", () => {
    const first = compileSpecStream(session.join("\n")).spec
    const { spec } = compileSpecStream(specLine.set("status", "label", "Done"), { initialSpec: first })
    expect(spec.elements.status.props?.label).toBe("Done")
    expect(first.elements.status.props?.label).toBe("Reading button.tsx")
  })

  it("replays a recorded stream in order and can be stopped", () => {
    vi.useFakeTimers()
    try {
      const lines: string[] = []
      const done = vi.fn()
      playSpecStream([{ after: 10, line: "a" }, { after: 20, line: "b" }], (line) => lines.push(line), done)
      vi.advanceTimersByTime(10)
      expect(lines).toEqual(["a"])
      vi.advanceTimersByTime(20)
      expect(lines).toEqual(["a", "b"])
      expect(done).toHaveBeenCalledTimes(1)

      const stopped: string[] = []
      const stop = playSpecStream([{ after: 10, line: "a" }, { after: 10, line: "b" }], (line) => stopped.push(line))
      vi.advanceTimersByTime(10)
      stop()
      vi.advanceTimersByTime(100)
      expect(stopped).toEqual(["a"])
    } finally {
      vi.useRealTimers()
    }
  })
})

describe("catalog", () => {
  it("passes only the props the catalog lists", () => {
    const checked = checkElement(terminalCatalog, {
      type: "Text",
      props: { text: "hi", tone: "success", dangerouslySetInnerHTML: { __html: "<img onerror=alert(1)>" }, bold: "yes" },
    })
    expect(checked).toEqual({ ok: true, props: { text: "hi", tone: "success" } })
  })

  it("fails unknown components and missing required props", () => {
    expect(checkElement(terminalCatalog, { type: "Script", props: {} })).toEqual({ ok: false, reason: '"Script" isn\'t in the catalog.' })
    expect(checkElement(terminalCatalog, { type: "toString", props: {} }).ok).toBe(false)
    const missing = checkElement(terminalCatalog, { type: "EditBlock", props: { file: "a.ts" } })
    expect(missing.ok).toBe(false)
    expect(!missing.ok && missing.reason).toMatch(/needs "code"/)
  })

  it("drops an enum value that isn't allowed", () => {
    const checked = checkElement(terminalCatalog, { type: "Text", props: { text: "hi", tone: "rainbow" } })
    expect(checked).toEqual({ ok: true, props: { text: "hi" } })
  })

  it("finds every problem in a finished spec", () => {
    const { spec } = compileSpecStream(
      [
        specLine.root("session"),
        specLine.add("session", "Stack", undefined, ["a", "ghost"]),
        specLine.add("a", "Text", {}, ["b"]),
        specLine.add("b", "Blink", {}),
      ].join("\n"),
    )
    const messages = validateSpec(spec, terminalCatalog).map((issue) => `${issue.elementId}: ${issue.message}`)
    expect(messages).toEqual([
      'session: Child "ghost" doesn\'t exist.',
      'a: Text needs "text" (string).',
      'b: "Blink" isn\'t in the catalog.',
    ])
    expect(validateSpec(createEmptySpec(), terminalCatalog)[0].message).toMatch(/no \/root/)
  })

  it("survives a cycle", () => {
    const { spec } = compileSpecStream(
      [specLine.root("a"), specLine.add("a", "Stack", undefined, ["b"]), specLine.add("b", "Stack", undefined, ["a", "b"])].join("\n"),
    )
    expect(orderedElementIds(spec)).toEqual(["a", "b"])
  })

  it("writes a prompt that names every component, its props and the rules", () => {
    const prompt = catalogPrompt(terminalCatalog, { rules: ["Answer in French."] })
    for (const name of Object.keys(terminalCatalog.components)) expect(prompt).toContain(`- ${name}:`)
    expect(prompt).toContain('file: string')
    expect(prompt).toContain("highlightLines?: number[]")
    expect(prompt).toContain("actions the person can take: approve, decline")
    expect(prompt).toContain("- Answer in French.")
    expect(prompt).toContain('{"op":"remove","path":"/elements/status"}')
  })
})
