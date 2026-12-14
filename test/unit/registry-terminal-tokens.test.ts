import { readdirSync, readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"

const REGISTRY = join(process.cwd(), "public", "registry")
const terminal = JSON.parse(readFileSync(join(REGISTRY, "terminal.json"), "utf8"))

/** Every `text-terminal-x`, `bg-terminal-x/20`... in the files the registry ships. */
function usedTokens() {
  const used = new Set<string>()
  for (const file of readdirSync(REGISTRY)) {
    if (!file.endsWith(".json")) continue
    const item = JSON.parse(readFileSync(join(REGISTRY, file), "utf8"))
    for (const shipped of item.files ?? []) {
      const pattern = /\b(?:text|bg|border|ring|fill|stroke|from|to|via|outline|decoration|divide|accent|caret|shadow|placeholder)-(terminal-[a-z]+(?:-[a-z]+)*)/g
      for (const match of String(shipped.content ?? "").matchAll(pattern)) used.add(match[1])
    }
  }
  return used
}

describe("terminal colour tokens in the registry", () => {
  it("ships a Tailwind theme entry for every terminal colour a component uses", () => {
    const theme = Object.keys(terminal.cssVars.theme)
    const used = [...usedTokens()]
    expect(used.length).toBeGreaterThan(8)
    // A class may carry a suffix the pattern can't tell from the token (border-terminal-border-b); accept a token that is a prefix.
    const missing = used.filter((token) => !theme.some((entry) => token === entry.replace("color-", "") || token.startsWith(`${entry.replace("color-", "")}-`)))
    expect(missing).toEqual([])
  })

  it("gives each theme entry a value in light and in dark", () => {
    for (const entry of Object.keys(terminal.cssVars.theme)) {
      const name = entry.replace("color-", "")
      expect(terminal.cssVars.theme[entry]).toBe(`var(--${name})`)
      expect(terminal.cssVars.light[name]).toBeTruthy()
      expect(terminal.cssVars.dark[name]).toBeTruthy()
    }
  })
})
