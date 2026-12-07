# Canadian AI UI SDK behavior parity in OpenTUI

The [Canadian AI Brand Components](https://github.com/canadian-ai/brand-components/issues/68) full primitive-adoption goal includes terminal interfaces where a behavior has a terminal equivalent.

## Runtime boundary

- **Browser UI SDK**: `@ui-sdk/core` and `@ui-sdk/react` support DOM focus, ARIA, popup positioning and shadcn components. They are **not** native terminal renderers.
- **Shadcn OpenTUI**: `lib/opentui/terminal-picker.ts` implements DOM-independent interaction semantics: case-insensitive search, disabled-item filtering, roving active selection, arrow/Home/End navigation, Enter selection, Escape cancellation.
- **Command palette**: execute `palette` or `palette <query>` in the terminal session. The UI command displays matching commands in the existing menu renderer. Selection intentionally **does not execute** commands automatically. The user must explicitly run a selected command.
- Native OpenTUI consumers can use the exported pure picker state functions without importing React DOM or the beta UI SDK runtime. The current browser wrapper keeps its existing renderer.

## Agent bridge (shipped)

- **Agent Terminal** (`components/ui/terminal-agent.tsx`, registry item `terminal-agent`) defines a `terminal` primitive with `definePrimitive`. It shows up in `createAgent().snapshot()` with its label and latest output, and offers only `run` and `clear`. Agent commands use the Terminal's own command path through `TerminalController`. `requiresApproval` makes `run` wait for the person.
- **TerminalSlider** is built on `@ui-sdk/react/slider`, so it has the UI SDK's keyboard, ARIA and agent `setValue` behavior. In controlled mode it flushes the parent's update synchronously, because the bridge reads the value right after setting it.
- The bridge doesn't wait for promise-returning actions, so a step that calls `run` reports success once the command starts. Agents should read the terminal's `value` afterwards for the result.
- Tests: `test/components/terminal-agent.test.tsx`, `test/components/terminal-slider.test.tsx`. Docs: `/docs/ui-sdk`.

## Verification and follow-up

`bun vitest run test/lib/terminal-picker.test.ts` exercises filtering, wraparound, disabled options, selection, empty results, cancellation, and menu integration.

This is a parity pilot, not the full upstream primitive port. Next: move the menu and palette renderers onto the UI SDK listbox and command primitives, connect reactive query updates and roving active state to native OpenTUI components, then cover focus restore, screen-reader browser accessibility for web surfaces, terminal render snapshots, and broader components such as popup/resize/reorder. Do not claim upstream behavior equivalence without platform-specific tests.
