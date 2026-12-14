/**
 * An OpenAPI 3.1 document for a generative UI agent endpoint, built from a
 * catalog: the request the browser sends, the JSONL stream that comes back,
 * and one schema per component. Generate it for your own catalog and hand it
 * to whatever reads OpenAPI: a gateway, a client generator, an agent, a test.
 *
 * No dependencies. The document is plain JSON.
 */
import type { CatalogComponent, CatalogProp, GenerativeUICatalog } from "@/lib/opentui/generative-ui"

type Json = string | number | boolean | null | Json[] | { [key: string]: Json }
type Schema = { [key: string]: Json }

export interface CatalogOpenAPIOptions {
  /** Where your endpoint lives. Defaults to "/api/agent". */
  path?: string
  /** `info.title`. */
  title?: string
  /** `info.version`: the version of your endpoint, not of OpenAPI. Defaults to "1.0.0". */
  version?: string
  /** `servers`, when the endpoint has a fixed address. */
  servers?: readonly { url: string; description?: string }[]
}

export interface OpenAPIDocument {
  openapi: "3.1.0"
  info: { title: string; version: string; description: string }
  servers?: { url: string; description?: string }[]
  paths: Record<string, Schema>
  components: { schemas: Record<string, Schema> }
}

const ref = (name: string): Schema => ({ $ref: `#/components/schemas/${name}` })

/** A schema name is letters, digits, dot, dash or underscore. Anything else in a component name becomes "_". */
function schemaName(component: string) {
  return `${component.replace(/[^A-Za-z0-9._-]/g, "_")}Element`
}

function propSchema(prop: CatalogProp): Schema {
  const schema: Schema = {}
  switch (prop.type) {
    case "string":
      schema.type = "string"
      if (prop.enum?.length) schema.enum = [...prop.enum]
      break
    case "number":
      schema.type = "number"
      break
    case "boolean":
      schema.type = "boolean"
      break
    case "string[]":
      schema.type = "array"
      schema.items = { type: "string" }
      break
    case "number[]":
      schema.type = "array"
      schema.items = { type: "number" }
      break
    case "object[]":
      schema.type = "array"
      schema.items = prop.item ? { type: "object", description: `Fields: ${prop.item}` } : { type: "object" }
      break
  }
  if (prop.description) schema.description = prop.description
  return schema
}

function elementSchema(name: string, component: CatalogComponent): Schema {
  const properties: Schema = {}
  const required: string[] = []
  for (const [prop, definition] of Object.entries(component.props)) {
    properties[prop] = propSchema(definition)
    if (definition.required) required.push(prop)
  }
  const props: Schema = { type: "object", properties, additionalProperties: false }
  if (required.length) props.required = required

  const own: Schema = { type: { const: name }, props }
  if (component.children) {
    own.children = {
      type: "array",
      items: { type: "string" },
      description: "Ids of the elements inside this one, in order.",
    }
  }
  const schema: Schema = {
    type: "object",
    description: component.description,
    properties: own,
    required: required.length ? ["type", "props"] : ["type"],
    additionalProperties: false,
  }
  if (component.actions?.length) schema["x-actions"] = [...component.actions]
  return schema
}

/**
 * The OpenAPI document for an agent endpoint that speaks this catalog.
 *
 *   const document = catalogOpenAPI(terminalCatalog, { path: "/api/agent" })
 *   return Response.json(document)
 */
export function catalogOpenAPI(catalog: GenerativeUICatalog, options: CatalogOpenAPIOptions = {}): OpenAPIDocument {
  const path = options.path ?? "/api/agent"
  const entries = Object.entries(catalog.components)
  const schemas: Record<string, Schema> = {}

  for (const [name, component] of entries) schemas[schemaName(name)] = elementSchema(name, component)

  schemas.Element = {
    description: "One piece of the interface: a component from the catalog, its props and, for a container, its children.",
    oneOf: entries.map(([name]) => ref(schemaName(name))),
    discriminator: {
      propertyName: "type",
      mapping: Object.fromEntries(entries.map(([name]) => [name, `#/components/schemas/${schemaName(name)}`])),
    },
  }

  schemas.Spec = {
    type: "object",
    description: "The interface so far: a flat map of elements and the id of the one at the top.",
    properties: {
      root: { type: ["string", "null"], description: "The id of the top element, or null before the first line arrives." },
      elements: { type: "object", additionalProperties: ref("Element") },
    },
    required: ["root", "elements"],
  }

  const pointer: Schema = {
    type: "string",
    pattern: "^/(root$|elements/.+)",
    description: 'A JSON Pointer into the spec: "/root", "/elements/<id>" or deeper, like "/elements/<id>/props/label".',
  }
  schemas.SpecPatch = {
    description: "One line of the stream: a JSON Patch operation (RFC 6902) that edits the spec.",
    oneOf: [
      {
        type: "object",
        properties: {
          op: { enum: ["add", "replace"] },
          path: pointer,
          value: { description: 'An Element at "/elements/<id>", an id at "/root", otherwise the value at that path.' },
        },
        required: ["op", "path", "value"],
      },
      { type: "object", properties: { op: { const: "remove" }, path: pointer }, required: ["op", "path"] },
    ],
  }

  const acting = entries.filter(([, component]) => component.actions?.length)
  schemas.Action = {
    type: "object",
    description: "What the person did on a generated element: approved, picked or typed something.",
    properties: {
      elementId: { type: "string", description: "The id of the element they acted on." },
      type: acting.length ? { type: "string", enum: acting.map(([name]) => name), description: "The component." } : { type: "string" },
      action: acting.length
        ? { type: "string", enum: [...new Set(acting.flatMap(([, component]) => [...(component.actions ?? [])]))], description: "The action." }
        : { type: "string" },
      value: { type: "string", description: "What came with it: the option picked or the text typed." },
    },
    required: ["elementId", "type", "action"],
  }

  schemas.AgentRequest = {
    type: "object",
    description: "One turn: a request from the person, or an action they took, with the interface so far.",
    properties: {
      prompt: { type: "string", description: "What the person asked for. Empty when the turn is an action." },
      spec: { ...ref("Spec"), description: "The interface so far, so the agent keeps editing it rather than starting over." },
      action: ref("Action"),
    },
    required: ["prompt"],
  }

  const example = [
    '{"op":"add","path":"/root","value":"session"}',
    '{"op":"add","path":"/elements/session","value":{"type":"Stack","children":["status"]}}',
    '{"op":"add","path":"/elements/status","value":{"type":"Status","props":{"label":"Reading the schema"}}}',
    '{"op":"remove","path":"/elements/status"}',
  ].join("\n")
  const stream = (description: string): Schema => ({
    description,
    schema: { type: "string" },
    // OpenAPI 3.1 can't describe the lines of a stream. 3.2 names this field itemSchema.
    "x-itemSchema": ref("SpecPatch"),
    example,
  })

  const document: OpenAPIDocument = {
    openapi: "3.1.0",
    info: {
      title: options.title ?? "Generative UI agent endpoint",
      version: options.version ?? "1.0.0",
      description:
        "An agent that builds a terminal interface. It answers with JSONL: one JSON Patch (RFC 6902) per line, each adding or changing an element from the catalog. Lines that aren't a patch, unknown components and unknown props are dropped by the client.",
    },
    paths: {
      [path]: {
        post: {
          operationId: "streamInterface",
          summary: "Ask the agent, or tell it what the person did",
          description: "Streams the patches that build or update the interface. Read the body line by line and apply each patch as it arrives.",
          requestBody: { required: true, content: { "application/json": { schema: ref("AgentRequest") } } },
          responses: {
            "200": {
              description: "A stream of JSON Patch lines.",
              content: {
                "application/jsonl": stream("One SpecPatch per line."),
                "text/plain": stream("The same lines as plain text, which is what most model SDKs stream."),
              },
            },
          },
        },
      },
    },
    components: { schemas },
  }
  if (options.servers?.length) document.servers = options.servers.map((server) => ({ ...server }))
  return document
}
