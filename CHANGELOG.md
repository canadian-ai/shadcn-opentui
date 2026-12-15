# Changelog

To release: set `version` in `package.json`, add a `## <version>` section here with a few lines on what changed, and merge to `main`. The Release workflow tags the commit, attaches the registry and the OpenAPI spec, and uses that section as the summary above the list of merged changes.

## 0.2.2

- **CLI bridge input works.** `createCLITerminalBridge` now returns the extended bridge, so a CLI app waiting on `requestInput` gets the keys it is sent. Before, its key handling was unreachable and input never resolved.
- **Plugin fixes.** `spinner --style=<unknown>` keeps the default style instead of throwing, and the table plugin sorts numbers numerically.
- **Type-check and lint in CI.** Both run in the required check, and the code they flagged is fixed or removed.

## 0.2.1

- **Terminal colours install with the registry.** The `terminal` item now carries the 12 `--terminal-*` tokens, with light and dark values, so a fresh project gets the terminal palette. Before, only the site's own stylesheet defined them.
- **CI.** The registry workflow checks `main` instead of pushing to it, and the pinned actions are updated.

## 0.2.0

- **Generative UI.** An agent builds the session by streaming JSON Patch lines over a catalog of 17 terminal components. It draws in the browser with `TerminalGenerativeUI` and in a real terminal with `OpenTUIGenerativeUI`, from the same stream.
- **OpenAPI.** The agent endpoint has an OpenAPI 3.1 description at `/openapi/generative-ui.json`, and `catalogOpenAPI(catalog)` builds one for your own catalog.
- **Real OpenTUI frames.** `TerminalFrame` draws frames captured from OpenTUI 0.9.17 as plain DOM. 19 of OpenTUI's 22 React elements are captured in full; the table is on `/about`.
- **Agent terminal.** Smooth streaming, a cursor that lines up with the text, and UI SDK support for the agent bridge.
- **Registry.** Items pass shadcn Registry Health checks and are served from GitHub through jsDelivr, pinned to the deployed commit. The site moved to `opentui.canadian-ai.app`.
- **Releases.** Automated from `package.json`, with checksums and build provenance.

```bash
npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal-generative-ui.json
```
