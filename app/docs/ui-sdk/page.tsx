import type { Metadata } from "next"
import Link from "next/link"
import { Cable } from "lucide-react"
import { CodeBlock } from "@/components/docs/code-block"

export const metadata: Metadata = {
  title: "UI SDK support: let agents use your terminal",
  description:
    "Shadcn OpenTUI components work with Vercel's UI SDK agent bridge. An agent can read the terminal's output, run commands, ask the person before risky ones, and set sliders by their label.",
}

const install = `npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-agent.json
npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-slider.json`

const namespacedInstall = `# with "@shadcn-opentui": "https://opentui.canadian-ai.app/r/{name}.json" in components.json
npx shadcn@latest add @shadcn-opentui/terminal-agent @shadcn-opentui/terminal-slider`

const layerCss = `/* app/globals.css: above @import "tailwindcss" */
@import "@ui-sdk/core/layer.css";
@import "tailwindcss";`

const agentSetup = `// lib/agent.ts: create the bridge once, in the browser
"use client"
import { createAgent } from "@ui-sdk/react/agent"

export const agent = createAgent()`

const agentTerminal = `"use client"
import { AgentTerminal } from "@/components/ui/terminal-agent"

const commands = {
  status: { name: "status", description: "Show service status", handler: (_args, ctx) => ctx?.addLine?.("all green", "success") },
  "deploy-prod": { name: "deploy-prod", description: "Deploy to production", handler: async (_args, ctx) => ctx?.addLine?.("deployed", "success") },
}

export function DeployConsole() {
  return (
    <AgentTerminal
      label="Deploy console"
      commands={commands}
      // Return a reason to make the agent wait for the person.
      requiresApproval={(command) => (command.startsWith("deploy-") ? "Changes production" : false)}
    />
  )
}`

const agentCalls = `agent.snapshot()
// [{ ref: "c1", component: "terminal", label: "Deploy console",
//    actions: ["run", "clear"], value: ["$ status", "all green"] }, ...]

await agent.act({ steps: [{ ref: "Deploy console", action: "run", args: ["status"] }] })
await agent.act({ steps: [{ ref: "Deploy console", action: "clear" }] })`

const customApproval = `<AgentTerminal
  label="Deploy console"
  commands={commands}
  requiresApproval={(command) => (command.startsWith("deploy-") ? "Changes production" : false)}
  // Defaults to window.confirm. Resolve true to run the command.
  approve={(reason, command) => openApprovalDialog({ reason, command })}
/>`

const slider = `import { TerminalSlider } from "@/components/ui/terminal-slider"

<TerminalSlider label="Volume" defaultValue={[40]} unit="%" ascii />

// An agent sets it by its label:
await agent.act({ steps: [{ ref: "Volume", action: "setValue", args: [[75]] }] })`

const webmcp = `"use client"
import { createAgent, registerTools } from "@ui-sdk/react/agent"

export const agent = createAgent()

// Publishes snapshot, query and act as WebMCP site tools where the browser supports it.
registerTools(agent, {
  // Always honour step.confirm: it is true for steps the page marked as needing a person.
  allow: (step) => !step.confirm || window.confirm(\`Let the agent \${step.action} \${step.ref}?\`),
})`

const controller = `import { useRef } from "react"
import { Terminal, type TerminalController } from "@/components/ui/terminal"

const terminal = useRef<TerminalController>(null)
<Terminal controllerRef={terminal} commands={commands} onLinesChange={(lines) => console.log(lines.length)} />

await terminal.current?.run("status") // same path as a typed command
terminal.current?.print("Build finished", "success")
terminal.current?.getLines()`

export default function UiSdkPage() {
  return (
    <div className="space-y-10">
      <header className="space-y-4">
        <div className="flex items-center gap-3">
          <div className="rounded-xl border border-emerald-500/30 bg-emerald-500/10 p-2.5 text-emerald-400">
            <Cable className="h-6 w-6" />
          </div>
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.18em] text-emerald-400">UI SDK</p>
            <h1 className="text-4xl font-bold tracking-tight">Let agents use your terminal</h1>
          </div>
        </div>
        <p className="max-w-3xl text-lg text-muted-foreground">
          Shadcn OpenTUI works with{" "}
          <a className="underline underline-offset-4" href="https://github.com/vercel-labs/ui">
            Vercel&apos;s UI SDK
          </a>
          . Its agent bridge lists every component on the page, so an agent in the browser can read what the terminal
          printed, run commands, and set sliders, all through the same paths a person uses. Commands you mark as risky
          wait for the person.
        </p>
        <p className="max-w-3xl text-sm text-muted-foreground">
          Built against <code>@ui-sdk/core</code> and <code>@ui-sdk/react</code> 0.1.0-beta.24. The UI SDK is in beta,
          so the registry pins that version.
        </p>
      </header>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">1. Install</h2>
        <p className="text-muted-foreground">
          The shadcn CLI copies the components and installs the UI SDK packages. Agent Terminal brings in Terminal too.
        </p>
        <CodeBlock code={install} language="bash" title="By URL" showLineNumbers={false} />
        <CodeBlock code={namespacedInstall} language="bash" title="By namespace" showLineNumbers={false} />
        <p className="text-muted-foreground">
          Then add the UI SDK&apos;s base CSS to the top of your global stylesheet. It sits in its own cascade layer,
          so your styles still win.
        </p>
        <CodeBlock code={layerCss} language="css" title="app/globals.css" showLineNumbers={false} />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">2. Create the bridge</h2>
        <p className="text-muted-foreground">
          Create it once on the client. Components already on the page, and any that mount later, show up in it.
        </p>
        <CodeBlock code={agentSetup} language="tsx" title="lib/agent.ts" showLineNumbers={false} />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">3. Render an Agent Terminal</h2>
        <p className="text-muted-foreground">
          <code>AgentTerminal</code> takes every Terminal prop, plus a <code>label</code> that screen readers announce
          and agents use to find it. Agent commands go through the terminal&apos;s own command path, so they show up in
          its output and history like typed ones.
        </p>
        <CodeBlock code={agentTerminal} language="tsx" title="components/deploy-console.tsx" showLineNumbers={false} />
        <p className="text-muted-foreground">
          The agent reads the latest output (20 lines unless you set <code>outputLines</code>) as the terminal&apos;s{" "}
          <code>value</code>, and can call <code>run</code> and <code>clear</code>. Nothing else is offered.
        </p>
        <CodeBlock code={agentCalls} language="ts" title="What the agent sees and does" showLineNumbers={false} />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">4. Ask the person before risky commands</h2>
        <p className="text-muted-foreground">
          When <code>requiresApproval</code> returns a reason, <code>run</code> waits for <code>approve</code>. If the
          person says no, the command doesn&apos;t run, the terminal prints why, and the agent&apos;s step fails with
          the same message. A command already running blocks a second one; the agent is told to read the output and
          try again.
        </p>
        <CodeBlock code={customApproval} language="tsx" title="Your own approval UI" showLineNumbers={false} />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Sliders</h2>
        <p className="text-muted-foreground">
          <code>TerminalSlider</code> is built on the UI SDK Slider. It has keyboard and screen reader support, keeps
          its ASCII look, and an agent can set it with <code>setValue</code>. It works controlled (
          <code>value</code> + <code>onValueChange</code>) or uncontrolled (<code>defaultValue</code>), and{" "}
          <code>onValueCommit</code> runs when a drag ends or an agent sets it.
        </p>
        <CodeBlock code={slider} language="tsx" title="TerminalSlider" showLineNumbers={false} />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Browser agents (WebMCP)</h2>
        <p className="text-muted-foreground">
          <code>registerTools</code> publishes the bridge as site tools, so an agent built into the browser can use the
          page. The terminal&apos;s own approval still applies on top of <code>allow</code>.
        </p>
        <CodeBlock code={webmcp} language="tsx" title="lib/agent.ts" showLineNumbers={false} />
      </section>

      <section className="space-y-4">
        <h2 className="text-2xl font-semibold">Without the UI SDK</h2>
        <p className="text-muted-foreground">
          Plain <code>Terminal</code> doesn&apos;t need the UI SDK. Its <code>controllerRef</code> gives your own code
          the same handle Agent Terminal uses.
        </p>
        <CodeBlock code={controller} language="tsx" title="TerminalController" showLineNumbers={false} />
      </section>

      <p className="text-sm text-muted-foreground">
        More on prompts and templates for coding agents: <Link className="underline underline-offset-4" href="/docs/agents">For AI Agents</Link>.
      </p>
    </div>
  )
}
