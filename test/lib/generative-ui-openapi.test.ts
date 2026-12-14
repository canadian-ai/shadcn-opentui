import { readFileSync } from "node:fs"
import { join } from "node:path"
import { describe, expect, it } from "vitest"
import { defineCatalog, terminalCatalog } from "@/lib/opentui/generative-ui"
import { catalogOpenAPI } from "@/lib/opentui/generative-ui-openapi"

function refs(value: unknown, found: string[] = []): string[] {
  if (Array.isArray(value)) value.forEach((item) => refs(item, found))
  else if (value && typeof value === "object") {
    for (const [key, item] of Object.entries(value)) {
      if (key === "$ref" && typeof item === "string") found.push(item)
      else if (key === "mapping" && item && typeof item === "object") found.push(...(Object.values(item) as string[]))
      else refs(item, found)
    }
  }
  return found
}

describe("catalogOpenAPI", () => {
  const document = catalogOpenAPI(terminalCatalog)

  it("describes the endpoint: a JSON request and a JSONL stream of patches", () => {
    expect(document.openapi).toBe("3.1.0")
    const post = (document.paths["/api/agent"] as any).post
    expect(post.requestBody.content["application/json"].schema.$ref).toBe("#/components/schemas/AgentRequest")
    const jsonl = post.responses["200"].content["application/jsonl"]
    expect(jsonl["x-itemSchema"].$ref).toBe("#/components/schemas/SpecPatch")
    for (const line of jsonl.example.split("\n")) expect(() => JSON.parse(line)).not.toThrow()
  })

  it("has one schema per catalog component, with its props, required props and enums", () => {
    const names = Object.keys(terminalCatalog.components)
    expect((document.components.schemas.Element as any).oneOf).toHaveLength(names.length)
    for (const name of names) expect(document.components.schemas[`${name}Element`]).toBeDefined()

    const approval = document.components.schemas.ApprovalElement as any
    expect(approval.properties.type.const).toBe("Approval")
    expect(approval.properties.props.required).toContain("title")
    expect(approval.properties.props.additionalProperties).toBe(false)
    expect(approval["x-actions"]).toEqual(["approve", "decline"])
    expect(approval.properties.children).toBeUndefined()

    const stack = document.components.schemas.StackElement as any
    expect(stack.properties.props.properties.direction.enum).toEqual(["column", "row"])
    expect(stack.properties.children.type).toBe("array")
    expect(stack.required).toEqual(["type"])
  })

  it("lists only the components and actions a person can act on", () => {
    const action = document.components.schemas.Action as any
    expect(action.properties.type.enum).toEqual(["Approval", "Select", "Tabs", "Input"])
    expect(action.properties.action.enum).toEqual(["approve", "decline", "select", "submit"])
  })

  it("resolves every reference", () => {
    const found = refs(document)
    expect(found.length).toBeGreaterThan(20)
    for (const pointer of found) {
      expect(pointer.startsWith("#/components/schemas/")).toBe(true)
      expect(document.components.schemas[pointer.slice("#/components/schemas/".length)]).toBeDefined()
    }
  })

  it("follows your own catalog, path and servers", () => {
    const mine = catalogOpenAPI(
      defineCatalog({ components: { "Deploy Card": { description: "A deployment.", props: { url: { type: "string", required: true } }, actions: ["promote"] } } }),
      { path: "/agent", version: "2.0.0", servers: [{ url: "https://example.com" }] },
    )
    expect(Object.keys(mine.paths)).toEqual(["/agent"])
    expect(mine.info.version).toBe("2.0.0")
    expect(mine.servers).toEqual([{ url: "https://example.com" }])
    expect((mine.components.schemas.Deploy_CardElement as any).properties.type.const).toBe("Deploy Card")
    expect((mine.components.schemas.Action as any).properties.action.enum).toEqual(["promote"])
  })

  it("matches the published file", () => {
    const published = readFileSync(join(process.cwd(), "public", "openapi", "generative-ui.json"), "utf8")
    const expected = catalogOpenAPI(terminalCatalog, { title: "Shadcn OpenTUI generative UI agent endpoint" })
    expect(JSON.parse(published)).toEqual(JSON.parse(JSON.stringify(expected)))
  })
})
