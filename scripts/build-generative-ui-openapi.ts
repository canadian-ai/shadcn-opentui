#!/usr/bin/env bun
// Writes public/openapi/generative-ui.json from terminalCatalog.
//   bun scripts/build-generative-ui-openapi.ts          write the file
//   bun scripts/build-generative-ui-openapi.ts --check  fail if the file is out of date
import { mkdir, readFile, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"
import { fileURLToPath } from "node:url"
import { terminalCatalog } from "../lib/opentui/generative-ui"
import { catalogOpenAPI } from "../lib/opentui/generative-ui-openapi"

const FILE = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "openapi", "generative-ui.json")

async function main() {
  const text = `${JSON.stringify(catalogOpenAPI(terminalCatalog, { title: "Shadcn OpenTUI generative UI agent endpoint" }), null, 2)}\n`
  if (process.argv.includes("--check")) {
    const current = await readFile(FILE, "utf8").catch(() => "")
    if (current !== text) {
      process.stderr.write("public/openapi/generative-ui.json is out of date. Run: bun run openapi:build\n")
      process.exit(1)
    }
    process.stdout.write("public/openapi/generative-ui.json is up to date.\n")
    return
  }
  await mkdir(dirname(FILE), { recursive: true })
  await writeFile(FILE, text)
  process.stdout.write(`Wrote ${FILE}\n`)
}

main()
