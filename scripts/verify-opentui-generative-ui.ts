// Draws one generated spec with the real OpenTUI renderer (headless), answers
// its approval from the keyboard and captures the frame, to prove the same
// stream an agent sends to the browser also drives a native terminal.
// Runs under Bun: OpenTUI loads a native library per platform.
//
//   bun scripts/verify-opentui-generative-ui.ts                  check only
//   bun scripts/verify-opentui-generative-ui.ts --write-fixture  also refresh test/fixtures/opentui-generative-ui.json

import { writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { serializeCapturedFrame, frameToText } from "../lib/opentui/captured-frame"
import { compileSpecStream, specLine, terminalCatalog, validateSpec, type GenerativeUIAction } from "../lib/opentui/generative-ui"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const FIXTURE = join(ROOT, "test", "fixtures", "opentui-generative-ui.json")
const WIDTH = 72
const HEIGHT = 68
// A frame is a still picture, so it can't reflow in the browser. The docs page
// shows OpenTUI's own reflow by keeping one frame per width and letting CSS
// pick the widest that fits the pane.
const RESPONSIVE_WIDTHS = [40, 50, 60, 72, 96]

function fail(message: string): never {
  throw new Error(message)
}

const consoleError = console.error
console.error = (...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].includes("not wrapped in act(")) return
  consoleError(...args)
}

/** One element of every component in the catalog, the way an agent would stream it. */
export const showcaseStream = [
  specLine.root("session"),
  specLine.add("session", "Stack", { gap: 1 }, ["title", "ask", "intro", "notes", "edit", "check", "plan", "jobs", "copy", "summary", "mail", "view", "confirm", "pick", "name", "status"]),
  specLine.add("title", "Banner", { text: "migrate" }),
  specLine.add("ask", "Message", { text: "/migrate-schema" }),
  specLine.add("intro", "Text", { text: "The users table needs a timezone column. Here is the plan.", tone: "primary" }),
  specLine.add("notes", "Markdown", { text: "## Steps\n- **Back up** the table\n- Run `migrate`" }),
  specLine.add("edit", "EditBlock", {
    file: "db/schema.sql",
    startLine: 7,
    highlightLines: [8],
    code: "CREATE TABLE users (\n  timezone TEXT NOT NULL DEFAULT 'UTC',\n  email TEXT\n);",
  }),
  specLine.add("check", "Code", { title: "check.sql", code: "SELECT count(*) FROM users;", startLine: 1 }),
  specLine.add("plan", "Table", {
    columns: [
      { key: "table", header: "Table" },
      { key: "action", header: "Action" },
      { key: "rows", header: "Rows", align: "right" },
    ],
    rows: [
      { table: "users", action: "ADD COLUMN", rows: 12480 },
      { table: "preferences", action: "ALTER JSONB", rows: 8920 },
    ],
  }),
  specLine.add("jobs", "Tasks", {
    tasks: [
      { id: "backup", label: "backup", status: "success", duration: "1.2s" },
      { id: "migrate", label: "migrate", status: "running", progress: 50, duration: "0.6s" },
      { id: "verify", label: "verify", status: "pending" },
    ],
  }),
  specLine.add("copy", "Progress", { label: "Copying rows", value: 62 }),
  specLine.add("summary", "Panel", { title: "summary" }, ["summary-text"]),
  specLine.add("summary-text", "Text", { text: "日本 🚀 wide characters stay aligned." }),
  specLine.add("mail", "EmailDraft", { from: "you@company.com", to: "team@company.com", subject: "Migration tonight", body: "The users table gets a timezone column at 22:00." }),
  specLine.add("confirm", "Approval", { title: "Run this migration on production?", detail: "2 tables, 21,400 rows.", confirmLabel: "Run migration", tone: "danger" }),
  specLine.add("view", "Tabs", { label: "View", options: [{ value: "plan", label: "Plan" }, { value: "sql", label: "SQL" }] }),
  specLine.add("pick", "Select", { label: "Which database?", options: [{ value: "staging", label: "Staging", description: "safe to break" }, { value: "prod", label: "Production" }] }),
  specLine.add("name", "Input", { label: "Name the backup", placeholder: "users-before-timezone" }),
  specLine.add("status", "Status", { label: "Waiting for approval" }),
]

async function main() {
  const { spec, issues } = compileSpecStream(showcaseStream.join("\n"))
  if (issues.length) fail(`The showcase stream has bad lines: ${JSON.stringify(issues)}`)
  const problems = validateSpec(spec, terminalCatalog)
  if (problems.length) fail(`The showcase spec doesn't match the catalog: ${JSON.stringify(problems)}`)

  const { act, createElement: h } = await import("react")
  const testUtils = await import("@opentui/react/test-utils")
  const { OpenTUIGenerativeUI } = await import("../lib/opentui/generative-ui-opentui")

  // Still frame first: no spinner and no keys, so the fixture is the same every run.
  const still = await testUtils.testRender(h(OpenTUIGenerativeUI, { spec, interactive: false }), { width: WIDTH, height: HEIGHT })
  let text = ""
  let frame
  try {
    await still.renderOnce()
    text = still.captureCharFrame()
    const expected = [
      "> /migrate-schema",
      "The users table needs a timezone column",
      "Steps",
      "• Back up the table",
      "db/schema.sql  +1",
      "8 +   timezone TEXT NOT NULL DEFAULT 'UTC',",
      "check.sql",
      "1 SELECT count(*) FROM users;",
      "preferences  ALTER JSONB   8920",
      "✓ backup",
      "● migrate  ██████░░░░░░  0.6s",
      "○ verify",
      "Copying rows  ███████████████░░░░░░░░░  62%",
      "summary",
      "日本 🚀 wide characters stay aligned.",
      "Subject: Migration tonight",
      "Run this migration on production?",
      "[y] Run migration   [n] Decline",
      "View  1 Plan   2 SQL",
      "1 Staging  safe to break",
      "Name the backup",
      "● Waiting for approval",
    ]
    for (const piece of expected) {
      if (!text.includes(piece)) fail(`The OpenTUI frame is missing "${piece}":\n${text}`)
    }
    frame = serializeCapturedFrame(still.captureSpans())
    if (JSON.stringify(JSON.parse(JSON.stringify(frame))) !== JSON.stringify(frame)) fail("The serialized frame doesn't survive JSON.")
    const trimmed = text.replace(/\n$/, "").split("\n").map((line) => line.replace(/ +$/, "")).join("\n")
    if (frameToText(frame) !== trimmed) fail("frameToText differs from captureCharFrame for the generated interface.")
  } finally {
    await still.dispose()
  }

  // Then the live one: the approval answers to the keyboard and reports the action.
  const actions: GenerativeUIAction[] = []
  const live = await testUtils.testRender(h(OpenTUIGenerativeUI, { spec, onAction: (action: GenerativeUIAction) => actions.push(action) }), {
    width: WIDTH,
    height: HEIGHT,
  })
  try {
    await live.renderOnce()
    // Asks are answered in document order: the tabs, then the approval, then the list.
    await act(async () => {
      live.mockInput.pressKey("2")
      await live.renderOnce()
    })
    await act(async () => {
      live.mockInput.pressKey("y")
      await live.renderOnce()
    })
    try {
      await live.waitForFrame((current: string) => current.includes("✓ Approved"))
    } catch {
      fail(`Pressing y didn't approve:\n${live.captureCharFrame()}`)
    }
    await act(async () => {
      live.mockInput.pressKey("1")
      await live.renderOnce()
    })
    const got = actions.map((action) => `${action.elementId}:${action.action}:${action.value ?? ""}`).join(" ")
    if (got !== "view:select:sql confirm:approve: pick:select:staging") fail(`Unexpected actions from the keyboard: ${got}`)
  } finally {
    await live.dispose()
  }

  // The same interface at each width: text wraps and boxes follow the terminal.
  const frames = []
  for (const width of RESPONSIVE_WIDTHS) {
    const probe = await testUtils.testRender(h(OpenTUIGenerativeUI, { spec, interactive: false }), { width, height: 160 })
    let rows = 0
    try {
      await probe.renderOnce()
      const lines = probe.captureCharFrame().replace(/\s+$/, "").split("\n")
      rows = lines.length
      for (const piece of ["plan.", "Run this migration on production?", "● Waiting for approval"]) {
        if (!lines.join("\n").includes(piece)) fail(`At ${width} columns the frame is missing "${piece}":\n${lines.join("\n")}`)
      }
      if (!lines.some((line: string) => line.trimEnd().length === width && line.startsWith("┌"))) fail(`At ${width} columns no box spans the full width.`)
    } finally {
      await probe.dispose()
    }
    const sized = await testUtils.testRender(h(OpenTUIGenerativeUI, { spec, interactive: false }), { width, height: rows })
    try {
      await sized.renderOnce()
      frames.push(serializeCapturedFrame(sized.captureSpans()))
    } finally {
      await sized.dispose()
    }
  }

  if (process.argv.includes("--write-fixture")) {
    await writeFile(FIXTURE, `${JSON.stringify({ stream: showcaseStream, frame, frames })}\n`)
    process.stdout.write(`Wrote ${FIXTURE}\n`)
  }
  process.stdout.write(`${text}\nVerified generative UI on real OpenTUI: ${Object.keys(spec.elements).length} elements, keyboard answers.\n`)
}

if (import.meta.main) {
  main().then(
    () => process.exit(0),
    (error) => {
      process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
      process.exit(1)
    },
  )
}
