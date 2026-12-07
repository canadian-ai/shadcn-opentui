import type { Metadata } from "next"
import { Gauge } from "lucide-react"
import { CodeBlock } from "@/components/docs/code-block"
import { TerminalFrame } from "@/components/ui/terminal-frame"
import type { SerializedFrame } from "@/lib/opentui/captured-frame"
import fixture from "@/test/fixtures/opentui-frame.json"

export const metadata: Metadata = {
  title: "Real OpenTUI frames in the browser",
  description:
    "Render with the real OpenTUI 0.9 renderer in Bun or CI, then draw the captured frame in React as plain, accessible DOM. No terminal emulator, no canvas, no runtime in the browser.",
}

const install = `npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-frame.json
# where you capture frames (Bun, a server, CI):
bun add @opentui/core@^0.9.15 @opentui/react@^0.9.15`

const capture = `// capture-frame.tsx: run with bun
import { testRender } from "@opentui/react/test-utils"
import { serializeCapturedFrame } from "@/lib/opentui/captured-frame"
import { App } from "./app" // your OpenTUI React app

const setup = await testRender(<App />, { width: 80, height: 24 })
try {
  await setup.renderOnce()
  const frame = serializeCapturedFrame(setup.captureSpans())
  await Bun.write("frame.json", JSON.stringify(frame))
} finally {
  await setup.dispose()
}`

const draw = `import { TerminalFrame } from "@/components/ui/terminal-frame"
import frame from "./frame.json"

// A server component: the HTML arrives ready, with no JavaScript for the frame.
export default function Page() {
  return <TerminalFrame frame={frame} label="Deploy app" className="rounded-lg bg-black p-4" />
}`

const palette = `import { DEFAULT_FRAME_PALETTE } from "@/lib/opentui/captured-frame"

<TerminalFrame
  frame={frame}
  label="Build log"
  palette={{
    ...DEFAULT_FRAME_PALETTE,
    foreground: "var(--terminal-text)",
    background: "var(--terminal-bg)",
    // The frame really uses white for emphasis: don't map it to the theme colour.
    rendererForeground: null,
  }}
/>`

const edgeCases = [
  ["Unstyled text", "The headless renderer reports it as plain white. It is mapped back to your theme colour, so it stays readable in light mode."],
  ["Inverse", "The text colour becomes the block. When the renderer reports the same colour twice, the ink falls back to a solid colour instead of white on white."],
  ["Wide characters", "日本 and emoji cover two cells. Those runs get a fixed width in ch units, so borders line up in any monospace font."],
  ["Hidden text", "Keeps its cells, so the layout doesn't shift, but draws no ink."],
  ["Palette colours", "ANSI 0–15 come from the palette; 16–255 follow the xterm colour cube. Default colours follow the theme."],
  ["Trailing blanks", "Dropped, unless they carry a background or underline that makes them visible."],
  ["JSON and bad input", "Colours that went through JSON still decode. Broken lines and spans are skipped instead of failing the frame."],
  ["Escaping", "Each row is one HTML string. Text and every style value are escaped, so frame text can't inject markup."],
] as const

const benchmarks = [
  ["Convert, typical log frame", "0.19 ms"],
  ["Convert, every cell styled", "5.5 ms"],
  ["Server render, typical log frame", "0.90 ms"],
  ["Server render, every cell styled (12,000 spans)", "14 ms"],
] as const

// Measured 2026-12-06 in headless Chromium, median of 5 runs, a fresh page per run.
const comparisons = [
  ["Mount 1,000 output lines", "1,061 ms", "41 ms", "TerminalWindow + SessionContent vs Terminal, both without Tailwind CSS"],
  ["Mount 1,000 lines, CPU 4× slower", "4,179 ms", "178 ms", ""],
  ["Stream 300 lines, one per frame, CPU 4× slower", "15,869 ms", "5,020 ms", "5,000 ms is the 60 fps floor: ours keeps up"],
] as const

const pageLoads = [
  ["termcn (OpenTUI preview, canvas)", "1,283 ms", "4,545 ms", "815 KB"],
  ["terminal-kit (terminal window)", "319 ms", "709 ms", "1,237 KB"],
  ["shadcn-opentui (Terminal docs page)", "357 ms", "667 ms", "284 KB"],
] as const

export default function OpenTUIFramesPage() {
  const frame = fixture.frame as SerializedFrame
  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-emerald-400">
            <Gauge className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">OpenTUI 0.9</p>
            <h1 className="text-4xl font-bold tracking-tight">Real OpenTUI frames in the browser</h1>
          </div>
        </div>
        <p className="max-w-3xl text-lg text-muted-foreground">
          OpenTUI still can&apos;t run in a browser: it loads a native library for each platform. It can render
          headlessly, though. Render your OpenTUI app in Bun or CI, capture the styled frame, and draw it with{" "}
          <code>TerminalFrame</code>. The result is plain text in the DOM: selectable, searchable, read by screen
          readers, and rendered on the server.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">A frame from real OpenTUI 0.9.15</h2>
        <p className="text-muted-foreground">
          Rendered by <code>@opentui/react</code> in CI after a simulated key press, then drawn here with no JavaScript.
        </p>
        <TerminalFrame
          frame={frame}
          label="OpenTUI deploy app: status ok, production, deploys 1"
          className="w-fit max-w-full rounded-lg border border-border bg-zinc-950 p-4"
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Install</h2>
        <CodeBlock code={install} language="bash" title="Install" showLineNumbers={false} />
        <CodeBlock code={capture} language="tsx" title="Capture a frame" showLineNumbers={false} />
        <CodeBlock code={draw} language="tsx" title="Draw it" showLineNumbers={false} />
        <CodeBlock code={palette} language="tsx" title="Match your theme" showLineNumbers={false} />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Edge cases it handles</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {edgeCases.map(([term, detail]) => (
            <div key={term} className="rounded-lg border border-border p-4">
              <dt className="font-medium">{term}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Speed</h2>
        <p className="text-muted-foreground">
          Median times for a 200×60 frame (<code>bun run test:perf</code>). Rows are compared by content, so a new
          frame only rebuilds the rows that changed.
        </p>
        <table className="w-full max-w-xl text-sm">
          <tbody>
            {benchmarks.map(([name, time]) => (
              <tr key={name} className="border-b border-border">
                <td className="py-2 pr-4">{name}</td>
                <td className="py-2 text-right font-mono">{time}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Compared with terminal-kit and termcn</h2>
        <p className="text-muted-foreground">
          Component against component: terminal-kit&apos;s components installed from its registry next to ours, rendering
          the same output in Chromium.
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="py-2 pr-4 font-medium">Task</th>
              <th className="py-2 pr-4 text-right font-medium">terminal-kit</th>
              <th className="py-2 text-right font-medium">Shadcn OpenTUI</th>
            </tr>
          </thead>
          <tbody>
            {comparisons.map(([task, kit, ours, note]) => (
              <tr key={task} className="border-b border-border align-top">
                <td className="py-2 pr-4">
                  {task}
                  {note && <div className="text-xs text-muted-foreground">{note}</div>}
                </td>
                <td className="py-2 pr-4 text-right font-mono">{kit}</td>
                <td className="py-2 text-right font-mono text-emerald-400">{ours}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-muted-foreground">
          Whole docs pages, until the first terminal preview shows content (normal CPU / CPU 4× slower), and the
          JavaScript each loads. termcn draws OpenTUI previews into a canvas through a browser port, so its text
          can&apos;t be selected or read by screen readers.
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr className="border-b border-border text-left text-muted-foreground">
              <th className="py-2 pr-4 font-medium">Page</th>
              <th className="py-2 pr-4 text-right font-medium">Preview ready</th>
              <th className="py-2 pr-4 text-right font-medium">CPU 4×</th>
              <th className="py-2 text-right font-medium">JS</th>
            </tr>
          </thead>
          <tbody>
            {pageLoads.map(([page, ready, slow, js]) => (
              <tr key={page} className="border-b border-border">
                <td className="py-2 pr-4">{page}</td>
                <td className="py-2 pr-4 text-right font-mono">{ready}</td>
                <td className="py-2 pr-4 text-right font-mono">{slow}</td>
                <td className="py-2 text-right font-mono">{js}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </section>
    </div>
  )
}
