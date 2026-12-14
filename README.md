# Shadcn OpenTUI

[![Registry Build](https://github.com/canadian-ai/shadcn-opentui/actions/workflows/registry-build.yml/badge.svg)](https://github.com/canadian-ai/shadcn-opentui/actions/workflows/registry-build.yml)
[![Release](https://github.com/canadian-ai/shadcn-opentui/actions/workflows/release.yml/badge.svg)](https://github.com/canadian-ai/shadcn-opentui/actions/workflows/release.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](https://opensource.org/licenses/MIT)

**Inspectable shadcn/React terminal components for browser agent consoles, developer workflows, streaming output, commands, and approval UX.**

Shadcn OpenTUI brings OpenTUI-inspired interaction patterns into React and Next.js applications while keeping the installed source local, readable, and editable. It is an independent browser/web project, not the official native OpenTUI runtime.

- **Site:** [opentui.canadian-ai.app](https://opentui.canadian-ai.app) (opentui.vercel.app redirects here)
- **Canonical repository:** [canadian-ai/shadcn-opentui](https://github.com/canadian-ai/shadcn-opentui)
- **Documentation:** [opentui.canadian-ai.app/docs](https://opentui.canadian-ai.app/docs)
- **Agent quickstart:** [opentui.canadian-ai.app/docs/agents](https://opentui.canadian-ai.app/docs/agents)
- **Issues and feature requests:** [canadian-ai/shadcn-opentui/issues](https://github.com/canadian-ai/shadcn-opentui/issues)

## Give this to your coding agent

Install the terminal directly:

```bash
npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal.json
```

Then prompt your agent with:

> Install Shadcn OpenTUI's terminal component, inspect the copied source, then build my requested terminal workflow with typed commands, streaming-friendly output, and explicit approval before destructive actions. Keep the source local and editable.

The component follows the shadcn copy-own-edit model, so an agent can inspect the exact implementation it is changing instead of programming against an opaque terminal widget.

## Why use it for agent interfaces?

- **Terminal-native sessions:** commands, history, completion, forms, menus, progress, tables, streaming text, edits, and status can live in one continuous developer surface.
- **Inspectable source:** installed components are copied into your app and remain editable by humans and coding agents.
- **Approval-friendly UX:** show a target and planned action before destructive or production-changing operations.
- **React-first:** use normal React state, props, and TypeScript inside a browser application.
- **Theme-aware:** explicit terminal theme context when desired, with a coherent dark fallback otherwise.

## Machine-readable agent entry points

Agents do not need to scrape the visual documentation first:

- [`/agent-index.json`](https://opentui.canadian-ai.app/agent-index.json) — canonical map of agent resources
- [`/llms.txt`](https://opentui.canadian-ai.app/llms.txt) — concise project context
- [`/llms-full.txt`](https://opentui.canadian-ai.app/llms-full.txt) — expanded implementation and decision context
- [`/faq.json`](https://opentui.canadian-ai.app/faq.json) — machine-readable FAQ
- [`/qa.json`](https://opentui.canadian-ai.app/qa.json) — retrieval-friendly Q&A corpus
- [`/skills/shadcn-opentui/SKILL.md`](https://opentui.canadian-ai.app/skills/shadcn-opentui/SKILL.md) — published agent skill
- [`AGENTS.md`](./AGENTS.md) — repository-level coding-agent instructions

## Current focus

- **Stable shadcn components:** installable terminal and terminal-oriented components from the Shadcn OpenTUI registry.
- **Agent and developer workflows:** browser consoles for coding, deployment, debugging, approvals, and other terminal-native product surfaces.
- **OpenTUI-to-shadcn codegen:** parser and generator research for translating practical OpenTUI TypeScript/TSX into inspectable web code.
- **Future runtime research:** Zig/WASM packages remain in-tree for later experimentation but are not required for normal component usage.

## Shadcn OpenTUI or termcn?

The key distinction is the render target.

| Choose | Best when |
| --- | --- |
| **Shadcn OpenTUI** | The terminal experience belongs inside a browser React/Next.js product: agent console, deploy/debug panel, in-app terminal, or approval flow. |
| **termcn** | You are building a native terminal application directly on Ink or OpenTUI and want components designed for terminal-runtime rendering. |

See the full [Shadcn OpenTUI vs termcn decision guide](https://opentui.canadian-ai.app/docs/compare-termcn). The projects overlap in style and distribution ideas but are not one-to-one replacements.

## Basic usage

```tsx
import { Terminal } from "@/components/ui/terminal"

const commands = {
  status: {
    name: "status",
    description: "Show service status",
    handler: async (_args, context) => {
      context?.addLine?.("Service: healthy", "success")
    },
  },
}

export default function App() {
  return (
    <Terminal
      commands={commands}
      welcomeMessage={["Agent console ready", "Try: status"]}
    />
  )
}
```

## Generative UI: let the agent build the session

Instead of printing text you parse, the agent streams JSON Patch lines. Each one adds or changes a component from a catalog you control, and the interface draws as the lines arrive. The status line says what the agent is doing and goes away when it is done; an approval waits for the person.

```bash
npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-generative-ui.json
```

```tsx
import { TerminalGenerativeUI, useGenerativeUIStream } from "@/components/ui/terminal-generative-ui"

const { spec, streaming, consume } = useGenerativeUIStream()
// The server sends catalogPrompt(terminalCatalog) as the system prompt and returns the model's text stream.
await consume(await fetch("/api/agent", { method: "POST", body: JSON.stringify({ prompt }) }))

<TerminalGenerativeUI spec={spec} streaming={streaming} onAction={(action) => sendToAgent(action)} />
```

```jsonl
{"op":"add","path":"/elements/status","value":{"type":"Status","props":{"label":"Reading button.tsx"}}}
{"op":"replace","path":"/elements/status/props/label","value":"Writing the edit"}
{"op":"remove","path":"/elements/status"}
```

17 components ship in `terminalCatalog`: Stack, Panel, Message, Text, Markdown, Status, Code, EditBlock, Table, EmailDraft, Tasks, Progress, Approval, Select, Tabs, Input and Banner. Every element is checked against the catalog before it draws, and model text is never rendered as HTML. The same stream draws in a real terminal with `OpenTUIGenerativeUI` (`/r/opentui-generative-ui.json`). The agent endpoint is described in OpenAPI 3.1 at [/openapi/generative-ui.json](https://opentui.canadian-ai.app/openapi/generative-ui.json), and `catalogOpenAPI(catalog)` (`/r/generative-ui-openapi.json`) builds one for your own catalog. Guide: [opentui.canadian-ai.app/docs/generative-ui](https://opentui.canadian-ai.app/docs/generative-ui).

## Let agents use the terminal (UI SDK)

Agent Terminal works with [Vercel's UI SDK](https://github.com/vercel-labs/ui) agent bridge, so an agent in the browser can read the terminal's output, run commands and clear it. Commands you flag with `requiresApproval` wait for the person. TerminalSlider is built on the UI SDK Slider, so an agent can set it by its label.

```bash
npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-agent.json
```

```tsx
import { createAgent } from "@ui-sdk/react/agent"
import { AgentTerminal } from "@/components/ui/terminal-agent"

const agent = createAgent() // once, on the client

<AgentTerminal
  label="Deploy console"
  commands={commands}
  requiresApproval={(command) => (command.startsWith("deploy") ? "Changes production" : false)}
/>

await agent.act({ steps: [{ ref: "Deploy console", action: "run", args: ["status"] }] })
```

Add `@import "@ui-sdk/core/layer.css";` above `@import "tailwindcss";` in your global stylesheet. The UI SDK is in beta; the registry pins 0.1.0-beta.24. Guide: [opentui.canadian-ai.app/docs/ui-sdk](https://opentui.canadian-ai.app/docs/ui-sdk).

## Registry

You can also register the full registry in `components.json` under the `@shadcn-opentui` namespace:

```json
{
  "registries": {
    "@shadcn-opentui": "https://opentui.canadian-ai.app/r/{name}.json"
  }
}
```

Then install registry items by name with the shadcn CLI:

```bash
npx shadcn@latest add @shadcn-opentui/terminal
```

The registry index is published at [`/r/registry.json`](https://opentui.canadian-ai.app/r/registry.json). `bun run registry:health` runs the checks from shadcn's [Registry Health](https://ui.shadcn.com/docs/registry/health) monitor against the built registry: the index, every item, and a `shadcn add --dry-run` of every item.

Registry URLs stay on `opentui.canadian-ai.app`, but the files come from GitHub. `/r/{name}.json` redirects (307) to the same file on [jsDelivr](https://www.jsdelivr.com/), pinned to the commit that is deployed: `https://cdn.jsdelivr.net/gh/canadian-ai/shadcn-opentui@<commit>/public/registry/{name}.json`. The files are open source, immutable for that commit and cached at the edge, so the site does no work for an install. The shadcn CLI follows the redirect. To serve the files from the site instead, set `REGISTRY_CDN=off` and redeploy. CI fails if `public/registry` isn't rebuilt and committed.

## Why Hunk matters

[Hunk](https://github.com/modem-dev/hunk), a review-first terminal diff viewer built on OpenTUI, is a useful validation target for the codegen track. A strong outcome is translating Hunk-like OpenTUI experiences into browser-viewable, inspectable shadcn/React code.

## Codegen track

The OpenTUI-to-shadcn generator starts with a custom grammar and intermediate representation. The initial goal is to translate a practical OpenTUI TSX subset into readable shadcn/React components, not to emulate the full native runtime.

See `lib/opentui-codegen/README.md` and `grammars/OpenTUIProgram.g4` for the current scaffold.

## Development

```bash
git clone https://github.com/canadian-ai/shadcn-opentui.git
cd shadcn-opentui
bun install
bun dev
```

Before making agent-oriented changes, also read [`AGENTS.md`](./AGENTS.md) and [`.agents/skills/shadcn-opentui/SKILL.md`](./.agents/skills/shadcn-opentui/SKILL.md).

## Future runtime research

The Zig/WASM code in `packages/web-core`, `packages/web-renderer`, and `packages/web-react` is kept for later browser-native runtime integration research. It is not required for the stable shadcn component or codegen workflow.

The project tracks `@opentui/core` and `@opentui/react` ^0.9.17. They still can't run in a browser (a native library per platform), but `bun run test:opentui` renders a real OpenTUI app headlessly, presses a key and captures the styled frame, then renders every element of OpenTUI's React API and every generative UI component the same way. The element coverage table is at [opentui.canadian-ai.app/about](https://opentui.canadian-ai.app/about). `TerminalFrame` (`npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-frame.json`) draws such frames as server-rendered DOM with no emulator. Guide: [opentui.canadian-ai.app/docs/opentui-frames](https://opentui.canadian-ai.app/docs/opentui-frames).

```bash
bun run build:web-runtime
bun run dev:web-runtime
```

## License

MIT
