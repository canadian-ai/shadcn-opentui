// Renders a small app with the real OpenTUI renderer (headless), presses a
// key, captures the styled frame and checks it survives the trip to the
// browser format. Runs under Bun: OpenTUI loads a native library per platform.
//
//   bun scripts/verify-opentui.ts                  check only
//   bun scripts/verify-opentui.ts --write-fixture  also refresh test/fixtures/opentui-frame.json

import { readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import packageJson from "../package.json"
import { OPENTUI_PACKAGE_NAMES } from "../lib/opentui/browser-runtime"
import { frameToRows, frameToText, serializeCapturedFrame } from "../lib/opentui/captured-frame"

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..")
const FIXTURE = join(ROOT, "test", "fixtures", "opentui-frame.json")
const TIMEOUT_MS = 20_000

function fail(message: string): never {
  throw new Error(message)
}

function atLeast(version: string, minimum: string) {
  const a = version.split(".").map(Number)
  const b = minimum.split(".").map(Number)
  for (let index = 0; index < 3; index++) {
    if ((a[index] ?? 0) !== (b[index] ?? 0)) return (a[index] ?? 0) > (b[index] ?? 0)
  }
  return true
}

async function loadOpenTUI() {
  try {
    const core = await import("@opentui/core")
    const react = await import("@opentui/react")
    const testUtils = await import("@opentui/react/test-utils")
    return { core, react, testUtils }
  } catch (error) {
    const reason = error instanceof Error ? error.message : String(error)
    fail(
      `OpenTUI didn't load on ${process.platform}-${process.arch}: ${reason}\n` +
        "It needs the @opentui/core-<platform> native package. Run `bun install` on this machine, not a copied node_modules.",
    )
  }
}

// The OpenTUI reconciler schedules its own updates outside act(), which React
// reports as a warning in act mode. It is noise here, so only that one is muted.
const consoleError = console.error
console.error = (...args: unknown[]) => {
  if (typeof args[0] === "string" && args[0].includes("not wrapped in act(")) return
  consoleError(...args)
}

async function main() {
  const dependencies = packageJson.dependencies as Record<string, string>
  for (const name of OPENTUI_PACKAGE_NAMES) {
    if (!dependencies[name]) fail(`Missing required dependency: ${name}`)
  }

  const { core, testUtils } = await loadOpenTUI()
  // @opentui/core doesn't export its package.json, so read it from disk.
  const corePackage = JSON.parse(await readFile(join(ROOT, "node_modules", "@opentui", "core", "package.json"), "utf8")) as {
    version: string
    engines?: { bun?: string }
  }
  const minimumBun = corePackage.engines?.bun?.replace(/^>=\s*/, "")
  const bunVersion = process.versions.bun
  if (minimumBun && bunVersion && !atLeast(bunVersion, minimumBun)) {
    process.stderr.write(`warning: @opentui/core ${corePackage.version} asks for Bun ${minimumBun}+, this is ${bunVersion}\n`)
  }

  const React = await import("react")
  const { act, createElement: h, useState } = React
  const { useKeyboard } = await import("@opentui/react")
  const { TextAttributes } = core

  function App() {
    const [deploys, setDeploys] = useState(0)
    useKeyboard((key) => {
      if (process.env.DEBUG_KEYS) process.stderr.write(`key ${key.name}\n`)
      if (key.name === "return" || key.name === "enter" || key.name === "linefeed") setDeploys((count) => count + 1)
    })
    return h(
      "box",
      { border: true, title: "Deploy", style: { padding: 1, flexDirection: "column" } },
      h("text", { fg: "#00ff88", attributes: TextAttributes.BOLD }, "status: ok"),
      h("text", { attributes: TextAttributes.INVERSE }, " production "),
      h("text", { fg: "#ffcc00" }, `deploys ${deploys} · 日本 🚀`),
    )
  }

  const setup = await testUtils.testRender(h(App), { width: 34, height: 9 })
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    const run = (async () => {
      await setup.renderOnce()
      const first = setup.captureCharFrame()
      if (!first.includes("status: ok") || !first.includes("deploys 0")) fail(`First frame is missing content:\n${first}`)

      await act(async () => {
        setup.mockInput.pressEnter()
        await setup.renderOnce()
      })
      let text = ""
      try {
        text = await setup.waitForFrame((frame) => frame.includes("deploys 1"))
      } catch {
        fail(`The key press didn't update the frame:\n${setup.captureCharFrame()}`)
      }

      const frame = serializeCapturedFrame(setup.captureSpans())
      const roundTrip = JSON.parse(JSON.stringify(frame))
      if (JSON.stringify(roundTrip) !== JSON.stringify(frame)) fail("The serialized frame doesn't survive JSON.")
      if (frame.cols !== 34 || frame.rows !== 9) fail(`Unexpected frame size ${frame.cols}x${frame.rows}`)

      // captureCharFrame ends every row with a newline, including the last.
      const expected = text.replace(/\n$/, "").split("\n").map((line) => line.replace(/ +$/, "")).join("\n")
      if (frameToText(frame) !== expected) fail(`frameToText differs from captureCharFrame:\n${frameToText(frame)}\n---\n${expected}`)

      const segments = frameToRows(roundTrip).flatMap((row) => row.segments)
      const status = segments.find((segment) => segment.text.includes("status: ok"))
      if (status?.color !== "rgb(0,255,136)" || !(status.attributes & 1)) fail(`Colour or bold was lost: ${JSON.stringify(status)}`)
      if (!segments.some((segment) => segment.wide)) fail("Wide characters weren't marked.")
      if (!segments.some((segment) => segment.text.includes("production") && segment.background !== "transparent")) {
        fail("Inverse text has no background.")
      }

      if (process.argv.includes("--write-fixture")) {
        await writeFile(FIXTURE, `${JSON.stringify({ text: expected, frame }, null, 2)}\n`)
        process.stdout.write(`Wrote ${FIXTURE}\n`)
      }
      process.stdout.write(`${text}\n`)
    })()
    const timeout = new Promise<never>((_, reject) => {
      timer = setTimeout(() => reject(new Error(`OpenTUI render check timed out after ${TIMEOUT_MS / 1000}s`)), TIMEOUT_MS)
    })
    await Promise.race([run, timeout])
  } finally {
    clearTimeout(timer)
    await setup.dispose()
  }

  process.stdout.write(`Verified OpenTUI ${corePackage.version}: render, key input and frame capture (${OPENTUI_PACKAGE_NAMES.join(", ")})\n`)
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.message : String(error)}\n`)
  process.exit(1)
})
