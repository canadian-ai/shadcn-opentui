// Renders every element of OpenTUI's React API with the installed OpenTUI
// (headless), captures each frame and checks it against the coverage table in
// lib/opentui/compat.ts. Fails when a "captured" claim is no longer true, or
// when OpenTUI ships an element the table doesn't list.
// Runs under Bun: OpenTUI loads a native library per platform.

import { readFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { frameToText, serializeCapturedFrame } from "../lib/opentui/captured-frame"
import { OPENTUI_ELEMENT_COVERAGE, summarizeOpenTUICoverage } from "../lib/opentui/compat"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")

function fail(message: string): never {
  throw new Error(message)
}

// Two kinds of noise: React's act() warning, and OpenTUI saying it drew code
// without colours because the grammar worker isn't available. Plain code is
// still code, and the check below is about the text reaching the frame.
const quiet = (log: (...args: unknown[]) => void) => (...args: unknown[]) => {
  const first = typeof args[0] === "string" ? args[0] : ""
  if (first.includes("not wrapped in act(") || first.includes("highlighting failed")) return
  log(...args)
}
console.error = quiet(console.error)
console.warn = quiet(console.warn)

async function main() {
  // The elements OpenTUI declares, read from its own JSX types.
  const jsx = await readFile(join(ROOT, "node_modules", "@opentui", "react", "jsx-namespace.d.ts"), "utf8")
  const body = jsx.slice(jsx.indexOf("interface IntrinsicElements"))
  const declared = [...body.matchAll(/^\s+"?([a-z][a-z-]*)"?: \w+Props/gm)].map((match) => match[1])
  if (declared.length < 15) fail(`Couldn't read OpenTUI's element list (found ${declared.length}).`)
  const listed = new Set(OPENTUI_ELEMENT_COVERAGE.map((item) => item.element))
  const unknown = declared.filter((element) => !listed.has(element))
  const gone = [...listed].filter((element) => !declared.includes(element))
  if (unknown.length) fail(`OpenTUI has elements lib/opentui/compat.ts doesn't list: ${unknown.join(", ")}`)
  if (gone.length) fail(`lib/opentui/compat.ts lists elements OpenTUI no longer has: ${gone.join(", ")}`)

  const React = await import("react")
  const { createElement: h, useMemo } = React
  const core = await import("@opentui/core")
  const { useRenderer } = await import("@opentui/react")
  const testUtils = await import("@opentui/react/test-utils")
  const { SyntaxStyle, RGBA } = core

  // code, diff, markdown and line-number need a syntax style owned by the renderer.
  function Styled({ make }: { make: (style: unknown) => React.ReactNode }) {
    const renderer = useRenderer()
    const style = useMemo(() => SyntaxStyle.fromStyles({ default: { fg: RGBA.fromHex("#ffffff") } }, renderer.nativeScene), [renderer])
    return make(style)
  }
  const styled = (make: (style: unknown) => React.ReactNode) => h(Styled, { make })

  const options = [
    { name: "First", description: "one", value: "1" },
    { name: "Second", description: "two", value: "2" },
  ]
  // What to render for each element, and text its frame must contain.
  const cases: Record<string, [React.ReactNode, string]> = {
    box: [h("box", { border: true, title: "Deploy" }, h("text", null, "in a box")), "─Deploy─"],
    text: [h("text", { fg: "#ff0000" }, "plain text"), "plain text"],
    span: [h("text", null, h("span", { fg: "#00ff00" }, "a span")), "a span"],
    b: [h("text", null, h("b", null, "bold")), "bold"],
    strong: [h("text", null, h("strong", null, "strong")), "strong"],
    i: [h("text", null, h("i", null, "italic")), "italic"],
    em: [h("text", null, h("em", null, "emphasis")), "emphasis"],
    u: [h("text", null, h("u", null, "underline")), "underline"],
    br: [h("text", null, "one", h("br"), "two"), "one\ntwo"],
    a: [h("text", null, h("a", { href: "https://example.com" }, "a link")), "a link"],
    code: [styled((syntaxStyle) => h("code", { content: "const a = 1", filetype: "typescript", syntaxStyle })), "const a = 1"],
    "line-number": [
      styled((syntaxStyle) => h("line-number", { style: { height: 3 } }, h("code", { content: "alpha\nbeta", filetype: "text", syntaxStyle }))),
      "2 beta",
    ],
    diff: [
      styled((syntaxStyle) =>
        h("diff", { diff: "--- a/x\n+++ b/x\n@@ -1,2 +1,2 @@\n-old line\n+new line\n same", syntaxStyle, view: "unified", style: { height: 4 } }),
      ),
      "new line",
    ],
    markdown: [styled((syntaxStyle) => h("markdown", { content: "# Title\n\n- an item", syntaxStyle })), "an item"],
    input: [h("input", { placeholder: "type here", focused: true }), "type here"],
    textarea: [h("textarea", { initialValue: "several\nlines", focused: true, style: { height: 3 } }), "several\nlines"],
    select: [h("select", { options, focused: true, style: { height: 6 } }), "First"],
    "tab-select": [h("tab-select", { options, focused: true }), "Second"],
    scrollbox: [h("scrollbox", { style: { height: 3 } }, h("text", null, "row 1"), h("text", null, "row 2")), "row 2"],
    "ascii-font": [h("ascii-font", { text: "HI", font: "tiny" }), "█"],
    image: [h("image", { source: join(ROOT, "test", "fixtures", "opentui-image-sample.png"), style: { width: 10, height: 5 } }), "█"],
  }

  const results: string[] = []
  for (const item of OPENTUI_ELEMENT_COVERAGE) {
    const entry = cases[item.element]
    if (!entry) {
      if (item.frame === "captured") fail(`${item.element} is marked "captured" but has no render check.`)
      results.push(`  - ${item.element.padEnd(12)} not captured`)
      continue
    }
    const [element, expected] = entry
    const setup = await testUtils.testRender(element, { width: 40, height: 8 })
    try {
      // Some elements draw after loading something (an image, a grammar), so
      // keep rendering until the frame has the expected text.
      const clean = (frame: string) => frame.split("\n").map((line) => line.trimEnd()).join("\n")
      let text = ""
      for (let attempt = 0; attempt < 40; attempt++) {
        await setup.renderOnce()
        text = setup.captureCharFrame()
        if (clean(text).includes(expected)) break
        await new Promise((resolve) => setTimeout(resolve, 75))
      }
      if (!clean(text).includes(expected)) fail(`<${item.element}> didn't draw ${JSON.stringify(expected)}:\n${text}`)
      const frame = serializeCapturedFrame(setup.captureSpans())
      const trimmed = text.replace(/\n$/, "").split("\n").map((line) => line.replace(/ +$/, "")).join("\n")
      if (frameToText(frame) !== trimmed) fail(`<${item.element}>: the serialized frame differs from what OpenTUI drew.`)
      results.push(`  ✓ ${item.element.padEnd(12)} ${item.frame}`)
    } finally {
      await setup.dispose()
    }
  }

  const corePackage = JSON.parse(await readFile(join(ROOT, "node_modules", "@opentui", "core", "package.json"), "utf8")) as { version: string }
  const summary = summarizeOpenTUICoverage()
  process.stdout.write(
    `${results.join("\n")}\nVerified OpenTUI ${corePackage.version} elements: ${summary.captured} captured, ${summary.fallback} with a fallback, ${summary.uncovered} not captured, of ${summary.total}.\n`,
  )
}

main().then(
  () => process.exit(0),
  (error) => {
    process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
    process.exit(1)
  },
)
