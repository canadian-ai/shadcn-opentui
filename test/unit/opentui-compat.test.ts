import { describe, expect, it } from "vitest"
import { OPENTUI_ELEMENT_COVERAGE, summarizeOpenTUICoverage } from "@/lib/opentui/compat"
import { compileSpecStream, terminalCatalog, validateSpec } from "@/lib/opentui/generative-ui"
import { agentSessionStreams } from "@/lib/demos/agent-session-streams"
import fixture from "@/test/fixtures/opentui-generative-ui.json"

describe("OpenTUI element coverage", () => {
  it("lists each element once", () => {
    const names = OPENTUI_ELEMENT_COVERAGE.map((item) => item.element)
    expect(new Set(names).size).toBe(names.length)
  })

  it("only names catalog components that exist", () => {
    for (const item of OPENTUI_ELEMENT_COVERAGE) {
      for (const name of item.generative?.split(", ") ?? []) {
        expect(Object.keys(terminalCatalog.components), `${item.element} → ${name}`).toContain(name)
      }
    }
  })

  it("explains every gap", () => {
    for (const item of OPENTUI_ELEMENT_COVERAGE) {
      if (item.frame !== "captured" || item.generative === null) expect(item.note, item.element).toBeTruthy()
    }
  })

  it("adds up", () => {
    const summary = summarizeOpenTUICoverage()
    expect(summary.captured + summary.fallback + summary.uncovered).toBe(summary.total)
    expect(summary).toMatchObject({ total: 22, captured: 19, fallback: 2, uncovered: 1 })
  })
})

describe("recorded streams", () => {
  it("the frame real OpenTUI drew uses every catalog component", () => {
    const { spec, issues } = compileSpecStream((fixture.stream as string[]).join("\n"))
    expect(issues).toEqual([])
    expect(validateSpec(spec, terminalCatalog)).toEqual([])
    const used = new Set(Object.values(spec.elements).map((element) => element.type))
    expect([...used].sort()).toEqual(Object.keys(terminalCatalog.components).sort())
    expect(fixture.frame.lines.length).toBeGreaterThan(40)
    // One frame per width for the docs page: each is exactly its width, and narrower ones wrap onto more rows.
    const widths = fixture.frames.map((frame) => frame.cols)
    expect(widths).toEqual([...widths].sort((a, b) => a - b))
    expect(widths.length).toBeGreaterThan(3)
    expect(fixture.frames[0].rows).toBeGreaterThan(fixture.frames[fixture.frames.length - 1].rows)
  })

  it.each(Object.entries(agentSessionStreams))("%s: every line applies and the result matches the catalog", (_name, session) => {
    const lines = (steps: { line: string }[]) => steps.map((step) => step.line).join("\n")
    const first = compileSpecStream(lines(session.steps))
    expect(first.issues).toEqual([])
    // Children are declared up front, so ignore the ones a response adds later.
    const problems = validateSpec(first.spec, terminalCatalog).filter((issue) => !/Child ".*" doesn\'t exist/.test(issue.message))
    expect(problems).toEqual([])
    // A finished turn never leaves a status on screen.
    expect(first.spec.elements.status).toBeUndefined()

    for (const [key, response] of Object.entries(session.responses ?? {})) {
      const [elementId, action] = key.split(":")
      expect(first.spec.elements[elementId], key).toBeDefined()
      expect(terminalCatalog.components[first.spec.elements[elementId].type as keyof typeof terminalCatalog.components]).toMatchObject({
        actions: expect.arrayContaining([action]),
      })
      const next = compileSpecStream(lines(response), { initialSpec: first.spec })
      expect(next.issues, key).toEqual([])
      expect(next.spec.elements.status, key).toBeUndefined()
    }
  })
})
