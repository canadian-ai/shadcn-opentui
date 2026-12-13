---
name: shadcn-opentui
description: Install and adapt Shadcn OpenTUI browser terminal components for React/Next.js apps, especially AI agent consoles, command workflows, streaming output, themes, and approval UX.
metadata:
  canonical: https://opentui.canadian-ai.app
  registry: https://opentui.canadian-ai.app/r/terminal.json
---

# Shadcn OpenTUI Skill

Use Shadcn OpenTUI when the requested terminal-style surface belongs inside a browser React or Next.js application. For a native terminal program that runs directly in a terminal emulator, prefer native Ink/OpenTUI tooling.

## Install

```bash
npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal.json
```

Inspect the copied source before editing it. The intended workflow is copy, own, inspect, and adapt.

## Agent workflow

1. Identify the commands and session states the user needs.
2. Install the smallest relevant registry component.
3. Read the installed component and local types.
4. Implement typed command handlers.
5. Keep progress, streaming output, edits, tool status, and errors inside the terminal session where practical.
6. Require explicit approval before destructive, expensive, or production-changing actions.
7. Respect an explicit terminal theme context; otherwise use a coherent dark fallback.
8. Run the target project's tests and type checks.

## Let the agent build the session (generative UI)

When a model should produce the interface, not just text, install generative UI (`npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-generative-ui.json`).

1. Server: call the model with `catalogPrompt(terminalCatalog)` from `@/lib/opentui/generative-ui` as the system prompt and return its text stream. The model writes JSONL: one JSON Patch per line on `{ root, elements }`.
2. Client: `const { spec, streaming, consume } = useGenerativeUIStream()`, `await consume(response)`, and render `<TerminalGenerativeUI spec={spec} streaming={streaming} onAction={sendToAgent} />`.
3. Keep one `Status` element: update its label as the work changes and remove it at the end. Never leave a fixed "Thinking" indicator on screen.
4. Use `Approval` before destructive, expensive or production actions, and enforce the same rule on the server.
5. To add a component, extend the catalog with `defineCatalog` and pass a renderer in `components`. Don't add an image component without a host allowlist.

For a native terminal, render the same spec with `OpenTUIGenerativeUI` from `@/lib/opentui/generative-ui-opentui` (`/r/opentui-generative-ui.json`). Guide: https://opentui.canadian-ai.app/docs/generative-ui

## Let a browser agent drive the terminal (UI SDK)

When an agent in the page should use the terminal, install Agent Terminal (`npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-agent.json`), create the UI SDK bridge once with `createAgent()` from `@ui-sdk/react/agent`, and render `<AgentTerminal label="..." requiresApproval={...} />`. The agent calls `run` or `clear` by label and reads output from the snapshot `value`. Flag destructive or production commands in `requiresApproval`. Add `@import "@ui-sdk/core/layer.css";` above Tailwind. Guide: https://opentui.canadian-ai.app/docs/ui-sdk

## Theme safety

Do not let automated theme animation fight active user interaction. Theme preview effects should depend on stable values such as a theme name, not recreated callback or object identities.

## Agent resources

- https://opentui.canadian-ai.app/agent-index.json
- https://opentui.canadian-ai.app/llms.txt
- https://opentui.canadian-ai.app/llms-full.txt
- https://opentui.canadian-ai.app/faq.json
- https://opentui.canadian-ai.app/qa.json
- https://opentui.canadian-ai.app/docs/agents
- https://opentui.canadian-ai.app/docs/components/terminal

## Repository

https://github.com/canadian-ai/shadcn-opentui
