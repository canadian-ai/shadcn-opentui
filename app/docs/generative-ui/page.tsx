import type { Metadata } from "next"
import { Sparkles } from "lucide-react"
import { CodeBlock } from "@/components/docs/code-block"
import { GenerativeUIDemo } from "@/components/docs/generative-ui-demo"
import { TerminalGenerativeUI } from "@/components/ui/terminal-generative-ui"
import type { SerializedFrame } from "@/lib/opentui/captured-frame"
import { compileSpecStream, terminalCatalog, type CatalogComponent } from "@/lib/opentui/generative-ui"
import { ResponsiveTerminalFrame } from "@/components/docs/responsive-terminal-frame"
import fixture from "@/test/fixtures/opentui-generative-ui.json"

export const metadata: Metadata = {
  title: "Generative UI for terminal sessions",
  description:
    "Let an agent build the session interface. It streams JSON Patch lines that name components from a catalog you control; the interface draws as the lines arrive, in the browser and in a real OpenTUI terminal.",
}

const install = `npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-generative-ui.json`

const stream = `{"op":"add","path":"/root","value":"session"}
{"op":"add","path":"/elements/session","value":{"type":"Stack","children":["ask","intro","edit","status"]}}
{"op":"add","path":"/elements/ask","value":{"type":"Message","props":{"text":"/improve-the-ui"}}}
{"op":"add","path":"/elements/status","value":{"type":"Status","props":{"label":"Reading components/ui/button.tsx"}}}
{"op":"add","path":"/elements/intro","value":{"type":"Text","props":{"text":"I'll ease the hover transition."}}}
{"op":"replace","path":"/elements/status/props/label","value":"Editing components/ui/button.tsx"}
{"op":"add","path":"/elements/edit","value":{"type":"EditBlock","props":{"file":"components/ui/button.tsx","code":"..."}}}
{"op":"remove","path":"/elements/status"}`

const client = `"use client"

import { TerminalGenerativeUI, useGenerativeUIStream } from "@/components/ui/terminal-generative-ui"

export function AgentSession() {
  const { spec, streaming, consume, reset } = useGenerativeUIStream()

  async function ask(prompt: string, action?: unknown) {
    const response = await fetch("/api/agent", {
      method: "POST",
      // Send the interface so far, so the agent can keep editing it.
      body: JSON.stringify({ prompt, spec, action }),
    })
    await consume(response)
  }

  return (
    <TerminalGenerativeUI
      spec={spec}
      streaming={streaming}
      // The person approved, picked or typed something: tell the agent.
      onAction={(action) => ask("", action)}
    />
  )
}`

const server = `// app/api/agent/route.ts
import { streamText } from "ai"
import { catalogPrompt, terminalCatalog } from "@/lib/opentui/generative-ui"

export async function POST(request: Request) {
  const { prompt, spec, action } = await request.json()

  const result = streamText({
    model, // any model the AI SDK supports
    // Teaches the stream format, your components and the approval rule.
    system: catalogPrompt(terminalCatalog),
    prompt: JSON.stringify({ request: prompt, interface: spec, personDid: action }),
  })

  // Plain text: one JSON Patch per line.
  return result.toTextStreamResponse()
}`

const openapi = `// app/api/agent/openapi/route.ts
import { terminalCatalog } from "@/lib/opentui/generative-ui"
import { catalogOpenAPI } from "@/lib/opentui/generative-ui-openapi"

// Pass your own catalog and the spec follows it: one schema per component.
export function GET() {
  return Response.json(catalogOpenAPI(terminalCatalog, { path: "/api/agent" }))
}`

const custom = `import { defineCatalog, terminalCatalog } from "@/lib/opentui/generative-ui"
import { TerminalGenerativeUI, type GenerativeUIComponentProps } from "@/components/ui/terminal-generative-ui"

// 1. Say what the agent may use. Leave out what it shouldn't.
const catalog = defineCatalog({
  components: {
    ...terminalCatalog.components,
    DeployCard: {
      description: "A deployment and where it is live.",
      props: {
        url: { type: "string", required: true },
        state: { type: "string", required: true, enum: ["building", "ready", "failed"] },
      },
      actions: ["promote"],
    },
  },
})

// 2. Draw it. props arrive already checked against the catalog.
function DeployCard({ props, emit }: GenerativeUIComponentProps<{ url: string; state: string }>) {
  return (
    <button type="button" onClick={() => emit("promote", props.url)}>
      {props.url}: {props.state}
    </button>
  )
}

<TerminalGenerativeUI spec={spec} catalog={catalog} components={{ DeployCard }} />`

const native = `// session.ts: run with bun
import { createCliRenderer } from "@opentui/core"
import { createRoot } from "@opentui/react"
import { createElement } from "react"
import { createSpecStream } from "@/lib/opentui/generative-ui"
import { OpenTUIGenerativeUI } from "@/lib/opentui/generative-ui-opentui"

const root = createRoot(await createCliRenderer())
const stream = createSpecStream()

for await (const chunk of agentTextStream) {
  const { spec } = stream.push(chunk)
  root.render(createElement(OpenTUIGenerativeUI, { spec, onAction: sendToAgent }))
}`

const safety = [
  ["A catalog, not markup", "The agent names components and fills props. It can't send HTML, scripts, styles or event handlers, and model text is only ever drawn as text."],
  ["Checked before it draws", "Each element is checked against the catalog. An unknown component or a missing required prop leaves that one element out; props the catalog doesn't list are dropped."],
  ["Bad lines cost one element", "A malformed line is reported and skipped. The rest of the stream keeps drawing."],
  ["Bounded", "A spec stops growing at 200 elements and 16 levels deep, a child is never drawn twice, and patches can't reach object prototypes."],
  ["Approval is a component", "Approval waits for the person and reports approve or decline. The generated prompt tells the model to ask before anything destructive, expensive or in production. Enforce it on your server too."],
  ["No images by default", "A model-chosen image address can carry data out of the page. Add your own image component with an allowlist if you need one. Markdown links only keep http, https and mailto."],
] as const

function propSummary(component: CatalogComponent) {
  return Object.entries(component.props)
    .map(([name, prop]) => `${name}${prop.required ? "" : "?"}`)
    .join(", ")
}

const specShape = `{
  root: "session",          // the id of the top element
  elements: {
    session: {
      type: "Stack",        // a component from your catalog
      props: { gap: 1 },
      children: ["ask"],    // ids of other elements
    },
  },
}`

export default function GenerativeUIPage() {
  const showcase = compileSpecStream((fixture.stream as string[]).join("\n")).spec
  const frames = fixture.frames as SerializedFrame[]
  const components = Object.entries(terminalCatalog.components) as Array<[string, CatalogComponent]>

  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-emerald-400">
            <Sparkles className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">New</p>
            <h1 className="text-4xl font-bold tracking-tight">Generative UI</h1>
          </div>
        </div>
        <p className="max-w-3xl text-lg text-muted-foreground">
          Let the agent build the session. Instead of text you parse, it streams JSON Patch lines: each one adds or
          changes a component from a catalog you control. The interface draws as the lines arrive, the status line
          says what the agent is doing right now, and an approval waits for the person.
        </p>
      </header>

      <section className="space-y-3">
        <h2 className="text-2xl font-semibold">Watch a stream become a session</h2>
        <p className="text-muted-foreground">
          A recorded stream, played back line by line. Nothing on the right is hard-coded: approve the migration and
          the agent&apos;s next lines update the same table in place.
        </p>
        <GenerativeUIDemo />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Install</h2>
        <CodeBlock code={install} language="bash" title="Install" showLineNumbers={false} />
        <p className="text-muted-foreground">
          This adds <code>TerminalGenerativeUI</code>, the <code>useGenerativeUIStream</code> hook, the session blocks
          it draws, and <code>lib/opentui/generative-ui.ts</code>: the spec, the stream reader, the catalog and the
          model prompt. The engine has no dependencies.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">The stream</h2>
        <p className="text-muted-foreground">
          The agent sends one JSON Patch (RFC 6902) per line. Each patch edits a flat spec: a root id and a map of
          elements.
        </p>
        <CodeBlock code={specShape} language="ts" title="The spec" showLineNumbers={false} />
        <p className="text-muted-foreground">
          It is the same shape json-render uses, so a model or tool that already writes that format works here.
        </p>        <CodeBlock code={stream} language="json" title="What the agent sends" showLineNumbers={false} />
        <p className="text-muted-foreground">
          The <code>Status</code> element is why the session never sits on &quot;Thinking&quot;: the agent adds it,
          replaces its label as the work changes, and removes it when it is done.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Wire it to a model</h2>
        <CodeBlock code={client} language="tsx" title="Client" showLineNumbers={false} />
        <CodeBlock code={server} language="tsx" title="Server (AI SDK)" showLineNumbers={false} />
        <p className="text-muted-foreground">
          <code>consume</code> reads a <code>fetch</code> response, a <code>ReadableStream</code> or any async iterable
          of text. Without the AI SDK, send <code>catalogPrompt(terminalCatalog)</code> as the system prompt to any
          model and pipe the text it returns.
        </p>
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">OpenAPI</h2>
        <p className="text-muted-foreground">
          The endpoint has an OpenAPI 3.1 description:{" "}
          <a className="text-terminal-fg underline underline-offset-4" href="/openapi/generative-ui.json">
            /openapi/generative-ui.json
          </a>
          . It covers the request (the prompt, the interface so far and what the person did), the JSONL response, and a
          schema for the spec, a patch line, an action and each of the {components.length} components.
        </p>
        <p className="text-muted-foreground">
          <code>catalogOpenAPI</code> builds the same document from any catalog, so a component you add shows up in
          your spec without writing schema by hand. OpenAPI 3.1 has no way to describe the lines of a stream, so the
          line schema is under <code>x-itemSchema</code>.
        </p>
        <CodeBlock code={openapi} language="ts" title="Serve the spec for your catalog" showLineNumbers={false} />
        <CodeBlock
          code="npx shadcn@latest add https://opentui.canadian-ai.app/r/generative-ui-openapi.json"
          language="bash"
          title="Install the generator"
          showLineNumbers={false}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">The catalog</h2>
        <p className="text-muted-foreground">
          {components.length} components ship in <code>terminalCatalog</code>. Each has a browser renderer and a native
          OpenTUI one.
        </p>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-border text-left text-muted-foreground">
                <th className="py-2 pr-4 font-medium">Component</th>
                <th className="py-2 pr-4 font-medium">Use it for</th>
                <th className="py-2 pr-4 font-medium">Props</th>
                <th className="py-2 font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {components.map(([name, component]) => (
                <tr key={name} className="border-b border-border align-top">
                  <td className="py-2 pr-4 font-mono text-emerald-400">{name}</td>
                  <td className="py-2 pr-4">{component.description}</td>
                  <td className="py-2 pr-4 font-mono text-xs text-muted-foreground">{propSummary(component)}</td>
                  <td className="py-2 font-mono text-xs">{component.actions?.join(", ")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <CodeBlock code={custom} language="tsx" title="Add your own component" showLineNumbers={false} />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">One stream, two renderers</h2>
        <p className="text-muted-foreground">
          The same stream drives a real terminal. <code>OpenTUIGenerativeUI</code> draws every catalog component with
          native OpenTUI elements and answers from the keyboard: <kbd>y</kbd> and <kbd>n</kbd> for an approval, a
          number for a list. Below, one stream of {Object.keys(showcase.elements).length} elements: on the left the
          browser renderer, on the right the frame real OpenTUI 0.9.17 drew in CI. A frame is a still picture, so the page keeps one per
          width ({frames.map((frame) => frame.cols).join(", ")} columns) and shows the widest that fits: resize the window and
          OpenTUI's own wrapping and box widths follow.
        </p>
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="min-w-0 rounded-lg border border-terminal-border bg-terminal-bg p-4">
            <p className="mb-3 text-xs font-medium text-muted-foreground">Browser: TerminalGenerativeUI</p>
            <TerminalGenerativeUI spec={showcase} />
          </div>
          <div className="min-w-0 rounded-lg border border-border bg-zinc-950 p-4">
            <p className="mb-3 text-xs font-medium text-muted-foreground">Terminal: OpenTUI 0.9.17, captured frames</p>
            <ResponsiveTerminalFrame
              id="genui-native-frames"
              frames={frames}
              label="The same generated session drawn by OpenTUI: banner, message, edit block, table, task runner, approval and status"
            />
          </div>
        </div>
        <CodeBlock code={native} language="tsx" title="In a terminal (Bun)" showLineNumbers={false} />
        <CodeBlock
          code="npx shadcn@latest add https://opentui.canadian-ai.app/r/opentui-generative-ui.json"
          language="bash"
          title="Install the OpenTUI renderer"
          showLineNumbers={false}
        />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">What keeps it safe</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          {safety.map(([term, detail]) => (
            <div key={term} className="rounded-lg border border-border p-4">
              <dt className="font-medium">{term}</dt>
              <dd className="mt-1 text-sm text-muted-foreground">{detail}</dd>
            </div>
          ))}
        </dl>
      </section>
    </div>
  )
}
