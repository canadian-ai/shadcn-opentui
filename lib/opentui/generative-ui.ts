/**
 * Generative UI for terminal sessions.
 *
 * An agent doesn't send markup. It sends a spec: a flat map of elements, each
 * naming a component from a catalog you control, plus the id of the root. The
 * spec arrives as JSONL, one RFC 6902 JSON Patch per line, so the interface
 * builds up while the model is still writing:
 *
 *   {"op":"add","path":"/root","value":"session"}
 *   {"op":"add","path":"/elements/session","value":{"type":"Stack","children":["status"]}}
 *   {"op":"add","path":"/elements/status","value":{"type":"Status","props":{"label":"Reading button.tsx"}}}
 *   {"op":"replace","path":"/elements/status/props/label","value":"Writing the edit"}
 *   {"op":"remove","path":"/elements/status"}
 *
 * The spec and the patch stream have the same shape as json-render's
 * (`{ root, elements }` and SpecStream), so a model or tool that already
 * writes that format works here.
 *
 * This file has no dependencies and no React. It runs in the browser, on a
 * server and under Bun next to a real OpenTUI renderer.
 */

export interface GenerativeUIElement {
  /** A component name from the catalog, like "EditBlock". */
  type: string
  props?: Record<string, unknown>
  /** Ids of child elements, in order. */
  children?: string[]
}

export interface GenerativeUISpec {
  root: string | null
  elements: Record<string, GenerativeUIElement>
}

export type SpecPatch =
  | { op: "add" | "replace"; path: string; value: unknown }
  | { op: "remove"; path: string }

export interface SpecIssue {
  /** 1-based line of the stream, when the issue came from one. */
  line?: number
  /** The element the issue is about, when there is one. */
  elementId?: string
  message: string
}

export function createEmptySpec(): GenerativeUISpec {
  return { root: null, elements: {} }
}

// ---------------------------------------------------------------------------
// Patches
// ---------------------------------------------------------------------------

/** Keys a patch may never write: they reach Object.prototype. */
const UNSAFE_KEYS = new Set(["__proto__", "constructor", "prototype"])

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

function parsePointer(path: string): string[] {
  if (typeof path !== "string" || !path.startsWith("/")) {
    throw new Error(`A patch path starts with "/", like "/elements/intro". Got ${JSON.stringify(path)}.`)
  }
  const keys = path
    .slice(1)
    .split("/")
    .map((key) => key.replace(/~1/g, "/").replace(/~0/g, "~"))
  for (const key of keys) {
    if (UNSAFE_KEYS.has(key)) throw new Error(`A patch can't write to "${key}".`)
  }
  return keys
}

function arrayIndex(key: string, length: number, forAdd: boolean): number {
  if (key === "-" && forAdd) return length
  const index = Number(key)
  const max = forAdd ? length : length - 1
  if (!/^\d+$/.test(key) || index > max) {
    throw new Error(`"${key}" isn't a position in a list of ${length}.`)
  }
  return index
}

/**
 * Returns a copy of `target` with the change applied. Only the objects on the
 * path are copied; everything else keeps its identity, so a renderer can skip
 * what didn't change.
 */
function writeAt(target: unknown, keys: string[], patch: SpecPatch): unknown {
  const [key, ...rest] = keys
  const last = rest.length === 0

  if (Array.isArray(target)) {
    const copy = target.slice()
    if (last) {
      if (patch.op === "remove") copy.splice(arrayIndex(key, copy.length, false), 1)
      else if (patch.op === "add") copy.splice(arrayIndex(key, copy.length, true), 0, patch.value)
      else copy[arrayIndex(key, copy.length, false)] = patch.value
      return copy
    }
    const index = arrayIndex(key, copy.length, false)
    copy[index] = writeAt(copy[index], rest, patch)
    return copy
  }

  // A model often adds /elements/x/props/label before /elements/x/props
  // exists. Creating the missing object is more useful than refusing.
  const source = isRecord(target) ? target : {}
  if (last) {
    if (patch.op === "remove") {
      if (!(key in source)) return source
      const { [key]: _removed, ...kept } = source
      return kept
    }
    return { ...source, [key]: patch.value }
  }
  if (patch.op === "remove" && !(key in source)) return source
  return { ...source, [key]: writeAt(source[key], rest, patch) }
}

function isElement(value: unknown): value is GenerativeUIElement {
  if (!isRecord(value) || typeof value.type !== "string" || !value.type) return false
  if (value.props !== undefined && !isRecord(value.props)) return false
  if (value.children !== undefined && !(Array.isArray(value.children) && value.children.every((id) => typeof id === "string"))) {
    return false
  }
  return true
}

/**
 * Applies one patch and returns the new spec. The spec you pass in is never
 * changed. Throws when the patch is malformed or would leave the spec in a
 * shape a renderer can't trust.
 */
export function applySpecPatch(spec: GenerativeUISpec, patch: SpecPatch): GenerativeUISpec {
  if (!isRecord(patch) || (patch.op !== "add" && patch.op !== "replace" && patch.op !== "remove")) {
    throw new Error('A patch needs "op": "add", "replace" or "remove".')
  }
  const keys = parsePointer(patch.path)
  const [top, id, ...inside] = keys

  if (top === "root" && keys.length === 1) {
    if (patch.op === "remove") return { ...spec, root: null }
    if (typeof patch.value !== "string" || !patch.value) throw new Error("/root is the id of an element, like \"session\".")
    return { ...spec, root: patch.value }
  }

  if (top !== "elements" || id === undefined || id === "") {
    throw new Error(`A patch writes to /root or /elements/<id>. Got ${patch.path}.`)
  }

  if (inside.length === 0) {
    if (patch.op === "remove") {
      if (!(id in spec.elements)) return spec
      const { [id]: _removed, ...elements } = spec.elements
      return { ...spec, elements }
    }
    if (!isElement(patch.value)) {
      throw new Error(`/elements/${id} needs a "type", and optional "props" (an object) and "children" (a list of ids).`)
    }
    return { ...spec, elements: { ...spec.elements, [id]: patch.value } }
  }

  const current = spec.elements[id]
  if (!current) throw new Error(`There is no element "${id}" yet. Add /elements/${id} first.`)
  const next = writeAt(current, inside, patch)
  if (!isElement(next)) throw new Error(`${patch.path} would leave element "${id}" without a valid type, props or children.`)
  if (next === current) return spec
  return { ...spec, elements: { ...spec.elements, [id]: next } }
}

// ---------------------------------------------------------------------------
// The JSONL stream
// ---------------------------------------------------------------------------

export interface SpecStreamOptions {
  /** Start from an existing spec, for a follow-up turn. */
  initialSpec?: GenerativeUISpec
  /** Refuse to grow past this many elements. Defaults to 200. */
  maxElements?: number
}

export interface SpecStreamUpdate {
  spec: GenerativeUISpec
  /** Patches applied by this call. */
  applied: SpecPatch[]
  /** Lines that weren't patches: prose a model wrote around the JSONL. */
  text: string[]
  /** Lines this call refused, and why. The spec is unchanged by them. */
  issues: SpecIssue[]
}

export interface SpecStream {
  /** Feed any chunk of the stream. Lines can be split across chunks. */
  push(chunk: string): SpecStreamUpdate
  /** Call when the stream ends, to read a last line that had no newline. */
  end(): SpecStreamUpdate
  readonly spec: GenerativeUISpec
}

/**
 * Reads a JSONL patch stream chunk by chunk. A bad line never stops the
 * stream: it is reported in `issues` and the spec stays as it was, so one
 * malformed line from a model costs one element, not the session.
 */
export function createSpecStream(options: SpecStreamOptions = {}): SpecStream {
  const maxElements = options.maxElements ?? 200
  let spec = options.initialSpec ?? createEmptySpec()
  let pending = ""
  let lineNumber = 0

  const read = (lines: string[]): SpecStreamUpdate => {
    const update: SpecStreamUpdate = { spec, applied: [], text: [], issues: [] }
    for (const raw of lines) {
      lineNumber += 1
      const line = raw.trim()
      // Models like to wrap JSONL in a code fence.
      if (!line || line.startsWith("```")) continue
      if (!line.startsWith("{")) {
        update.text.push(line)
        continue
      }
      try {
        const patch = JSON.parse(line) as SpecPatch
        const next = applySpecPatch(spec, patch)
        if (Object.keys(next.elements).length > maxElements) {
          throw new Error(`The interface is limited to ${maxElements} elements.`)
        }
        spec = next
        update.applied.push(patch)
      } catch (error) {
        update.issues.push({ line: lineNumber, message: error instanceof Error ? error.message : String(error) })
      }
    }
    update.spec = spec
    return update
  }

  return {
    push(chunk) {
      pending += chunk
      const lines = pending.split("\n")
      pending = lines.pop() ?? ""
      return read(lines)
    },
    end() {
      const rest = pending
      pending = ""
      return read(rest ? [rest] : [])
    },
    get spec() {
      return spec
    },
  }
}

/** Builds a spec from a whole JSONL string. */
export function compileSpecStream(jsonl: string, options?: SpecStreamOptions): SpecStreamUpdate {
  const stream = createSpecStream(options)
  const first = stream.push(jsonl)
  const last = stream.end()
  return {
    spec: last.spec,
    applied: [...first.applied, ...last.applied],
    text: [...first.text, ...last.text],
    issues: [...first.issues, ...last.issues],
  }
}

/** One step of a recorded stream: wait `after` milliseconds, then send `line`. */
export interface SpecStreamStep {
  after: number
  line: string
}

/**
 * Replays a recorded stream on a timer, for demos, tests and offline
 * previews. Returns a function that stops it.
 */
export function playSpecStream(
  steps: readonly SpecStreamStep[],
  onLine: (line: string) => void,
  onDone?: () => void,
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined
  let index = 0
  let stopped = false
  const next = () => {
    if (stopped) return
    if (index >= steps.length) {
      onDone?.()
      return
    }
    const step = steps[index]
    timer = setTimeout(() => {
      if (stopped) return
      index += 1
      onLine(step.line)
      next()
    }, Math.max(0, step.after))
  }
  next()
  return () => {
    stopped = true
    if (timer !== undefined) clearTimeout(timer)
  }
}

// ---------------------------------------------------------------------------
// Catalog
// ---------------------------------------------------------------------------

export type CatalogPropType = "string" | "number" | "boolean" | "string[]" | "number[]" | "object[]"

export interface CatalogProp {
  type: CatalogPropType
  required?: boolean
  /** The only values a string prop may take. */
  enum?: readonly string[]
  /** For "object[]": the fields of each item, as the model should write them. */
  item?: string
  description?: string
}

export interface CatalogComponent {
  /** One sentence for the model: when to use this. */
  description: string
  props: Record<string, CatalogProp>
  /** Whether the component holds other elements. */
  children?: boolean
  /** Actions a person can take on it, reported to `onAction`. */
  actions?: readonly string[]
}

export interface GenerativeUICatalog {
  components: Record<string, CatalogComponent>
}

export function defineCatalog<const T extends GenerativeUICatalog>(catalog: T): T {
  return catalog
}

function matchesType(value: unknown, prop: CatalogProp): boolean {
  switch (prop.type) {
    case "string":
      return typeof value === "string" && (!prop.enum || prop.enum.includes(value))
    case "number":
      return typeof value === "number" && Number.isFinite(value)
    case "boolean":
      return typeof value === "boolean"
    case "string[]":
      return Array.isArray(value) && value.every((item) => typeof item === "string")
    case "number[]":
      return Array.isArray(value) && value.every((item) => typeof item === "number" && Number.isFinite(item))
    case "object[]":
      return Array.isArray(value) && value.every(isRecord)
  }
}

export type CheckedElement =
  | { ok: true; props: Record<string, unknown> }
  | { ok: false; reason: string }

/**
 * Checks an element against the catalog before it is drawn. Props the catalog
 * doesn't list are dropped, an optional prop of the wrong type is dropped, and
 * an unknown component or a missing required prop fails the element. A
 * component only ever receives what its catalog entry describes.
 */
export function checkElement(catalog: GenerativeUICatalog, element: GenerativeUIElement): CheckedElement {
  const component = Object.prototype.hasOwnProperty.call(catalog.components, element.type)
    ? catalog.components[element.type]
    : undefined
  if (!component) return { ok: false, reason: `"${element.type}" isn't in the catalog.` }

  const props: Record<string, unknown> = {}
  const given = element.props ?? {}
  for (const [name, prop] of Object.entries(component.props)) {
    const value = given[name]
    if (value !== undefined && value !== null && matchesType(value, prop)) {
      props[name] = value
    } else if (prop.required) {
      const expected = prop.enum ? prop.enum.map((option) => `"${option}"`).join(" | ") : prop.type
      return { ok: false, reason: `${element.type} needs "${name}" (${expected}).` }
    }
  }
  return { ok: true, props }
}

/** Every problem in a finished spec: unknown components, bad props, missing children, no root. */
export function validateSpec(spec: GenerativeUISpec, catalog: GenerativeUICatalog): SpecIssue[] {
  const issues: SpecIssue[] = []
  if (!spec.root) issues.push({ message: "The spec has no /root." })
  else if (!spec.elements[spec.root]) issues.push({ message: `/root points at "${spec.root}", which doesn't exist.` })

  for (const [id, element] of Object.entries(spec.elements)) {
    const checked = checkElement(catalog, element)
    if (!checked.ok) issues.push({ elementId: id, message: checked.reason })
    for (const child of element.children ?? []) {
      if (!spec.elements[child]) issues.push({ elementId: id, message: `Child "${child}" doesn't exist.` })
    }
    if (element.children?.length && checked.ok && !catalog.components[element.type].children) {
      issues.push({ elementId: id, message: `${element.type} doesn't take children.` })
    }
  }
  return issues
}

/**
 * The ids to draw, in document order, starting at the root. A child that
 * hasn't arrived yet is skipped, and an element is never visited twice, so a
 * cycle or a half-streamed spec can't hang or crash the renderer.
 */
export function orderedElementIds(spec: GenerativeUISpec, maxDepth = 16): string[] {
  const seen = new Set<string>()
  const order: string[] = []
  const visit = (id: string, depth: number) => {
    if (seen.has(id) || depth > maxDepth) return
    const element = spec.elements[id]
    if (!element) return
    seen.add(id)
    order.push(id)
    for (const child of element.children ?? []) visit(child, depth + 1)
  }
  if (spec.root) visit(spec.root, 0)
  return order
}

function describeProp(name: string, prop: CatalogProp): string {
  const type = prop.enum
    ? prop.enum.map((option) => `"${option}"`).join(" | ")
    : prop.type === "object[]" && prop.item
      ? `${prop.item}[]`
      : prop.type
  return `${name}${prop.required ? "" : "?"}: ${type}${prop.description ? ` (${prop.description})` : ""}`
}

export interface CatalogPromptOptions {
  /** Extra rules for the model, one sentence each. */
  rules?: readonly string[]
}

/**
 * The system prompt that teaches a model the stream format and your
 * components. Pass it as `system` to any model call and pipe the text it
 * streams back into `createSpecStream`.
 */
export function catalogPrompt(catalog: GenerativeUICatalog, options: CatalogPromptOptions = {}): string {
  const components = Object.entries(catalog.components).map(([name, component]) => {
    const props = Object.entries(component.props).map(([prop, definition]) => describeProp(prop, definition))
    const parts = [`- ${name}: ${component.description}`, `  props: { ${props.join("; ")} }`]
    if (component.children) parts.push("  takes children")
    if (component.actions?.length) parts.push(`  actions the person can take: ${component.actions.join(", ")}`)
    return parts.join("\n")
  })

  const rules = [
    "Write only JSONL: one JSON object per line, no prose and no code fence.",
    "Add /root and the root element first, then add each child as you get to it, so the interface appears as you work.",
    'List a child\'s id in its parent\'s "children" before or right after you add the child. Use short ids like "intro" or "edit-1".',
    "Use only the components and props listed below. Anything else is dropped.",
    "Show what you are doing with one Status element. Replace its label as the work changes and remove it when you finish. Never leave a Status on screen after the last line.",
    "Ask with an Approval element before anything destructive, expensive or that changes production.",
    ...(options.rules ?? []),
  ]

  return [
    "You build a terminal interface by streaming JSON Patch (RFC 6902) lines that edit a spec.",
    'The spec is { "root": "<id>", "elements": { "<id>": { "type": "<Component>", "props": { ... }, "children": ["<id>", ...] } } }.',
    "",
    "Lines you can write:",
    '{"op":"add","path":"/root","value":"session"}',
    '{"op":"add","path":"/elements/session","value":{"type":"Stack","children":[]}}',
    '{"op":"add","path":"/elements/session/children/-","value":"status"}',
    '{"op":"add","path":"/elements/status","value":{"type":"Status","props":{"label":"Reading the file"}}}',
    '{"op":"replace","path":"/elements/status/props/label","value":"Writing the edit"}',
    '{"op":"remove","path":"/elements/status"}',
    "",
    "Rules:",
    ...rules.map((rule) => `- ${rule}`),
    "",
    "Components:",
    ...components,
  ].join("\n")
}

// ---------------------------------------------------------------------------
// The terminal catalog
// ---------------------------------------------------------------------------

const TONES = ["default", "muted", "primary", "success", "warning", "error", "info"] as const

/**
 * The components an agent can use in a terminal session. Each one has a
 * browser renderer in `components/ui/terminal-generative-ui.tsx`, and a native
 * one for real OpenTUI in `lib/opentui/generative-ui-opentui.ts`.
 */
export const terminalCatalog = defineCatalog({
  components: {
    Stack: {
      description: "Lays its children out one after another. Use it as the root of a session.",
      props: {
        direction: { type: "string", enum: ["column", "row"], description: "defaults to column" },
        gap: { type: "number", description: "space between children, 0 to 4" },
      },
      children: true,
    },
    Panel: {
      description: "A bordered box with an optional title, to group related output.",
      props: { title: { type: "string" } },
      children: true,
    },
    Message: {
      description: "What the person asked for: their command or request, shown after a prompt.",
      props: {
        text: { type: "string", required: true },
        prompt: { type: "string", description: 'defaults to ">"' },
      },
    },
    Text: {
      description: "A paragraph from you. To stream a long one, add it short and replace /props/text as it grows.",
      props: {
        text: { type: "string", required: true },
        tone: { type: "string", enum: TONES },
        bold: { type: "boolean" },
      },
    },
    Markdown: {
      description: "Formatted prose: headings, lists, **bold**, `code`, links and fenced code.",
      props: { text: { type: "string", required: true } },
    },
    Status: {
      description: "What you are doing right now, with a working indicator. Keep one, update it, remove it when done.",
      props: {
        label: { type: "string", required: true, description: 'a short present-tense phrase, like "Running the tests"' },
        tone: { type: "string", enum: ["default", "active"] },
      },
    },
    Code: {
      description: "A block of code or command output with line numbers.",
      props: {
        code: { type: "string", required: true },
        language: { type: "string" },
        title: { type: "string", description: "a file name or caption" },
        startLine: { type: "number" },
      },
    },
    EditBlock: {
      description: "An edit you made to a file: the new code, with the lines you added highlighted.",
      props: {
        file: { type: "string", required: true },
        code: { type: "string", required: true },
        startLine: { type: "number", description: "line number of the first line of code" },
        highlightLines: { type: "number[]", description: "line numbers you added or changed" },
        removed: { type: "object[]", item: "{ lineNumber: number, content: string }", description: "lines you removed" },
      },
    },
    Table: {
      description: "Rows of data with named columns.",
      props: {
        columns: {
          type: "object[]",
          required: true,
          item: '{ key: string, header: string, align?: "left" | "center" | "right", width?: string }',
        },
        rows: { type: "object[]", required: true, item: "{ [key]: string | number }" },
      },
    },
    EmailDraft: {
      description: "An email you drafted for the person to review.",
      props: {
        from: { type: "string", required: true },
        to: { type: "string", required: true },
        subject: { type: "string", required: true },
        body: { type: "string", required: true },
      },
    },
    Tasks: {
      description: "Several jobs running at once. Replace a task's status and progress as it moves.",
      props: {
        tasks: {
          type: "object[]",
          required: true,
          item: '{ id: string, label: string, status: "pending" | "running" | "success" | "error", progress?: number, duration?: string }',
        },
      },
    },
    Progress: {
      description: "One long job with a known amount done.",
      props: {
        label: { type: "string", required: true },
        value: { type: "number", required: true, description: "0 to 100" },
      },
    },
    Approval: {
      description: "Asks the person to approve or decline before you go on. Required before destructive or production changes.",
      props: {
        title: { type: "string", required: true, description: "the question, in plain words" },
        detail: { type: "string", description: "what will happen if they approve" },
        confirmLabel: { type: "string" },
        declineLabel: { type: "string" },
        tone: { type: "string", enum: ["default", "danger"] },
      },
      actions: ["approve", "decline"],
    },
    Select: {
      description: "Asks the person to pick one option from a short list.",
      props: {
        label: { type: "string", required: true },
        options: { type: "object[]", required: true, item: "{ value: string, label: string, description?: string }" },
      },
      actions: ["select"],
    },
    Tabs: {
      description: "Asks the person to switch between a few views or modes, laid out in a row.",
      props: {
        label: { type: "string", required: true },
        options: { type: "object[]", required: true, item: "{ value: string, label: string }" },
        value: { type: "string", description: "the option that starts selected" },
      },
      actions: ["select"],
    },
    Input: {
      description: "Asks the person for text: one line, or several with multiline.",
      props: {
        label: { type: "string", required: true },
        placeholder: { type: "string" },
        submitLabel: { type: "string" },
        multiline: { type: "boolean" },
      },
      actions: ["submit"],
    },
    Banner: {
      description: "A few words in very large type, for a title or a result worth celebrating.",
      props: {
        text: { type: "string", required: true, description: "keep it under 12 characters" },
        tone: { type: "string", enum: TONES },
      },
    },
  },
})

export type TerminalCatalogComponent = keyof typeof terminalCatalog.components

/** An action a person took on a generated element, to send back to the agent. */
export interface GenerativeUIAction {
  elementId: string
  /** The component, like "Approval". */
  type: string
  /** The action, like "approve". */
  action: string
  /** What came with it: the option picked, the text typed. */
  value?: string
}

// ---------------------------------------------------------------------------
// Writing streams
// ---------------------------------------------------------------------------

/**
 * Helpers that write patch lines, for recorded demos, tests and server code
 * that builds interface without a model.
 */
export const specLine = {
  root(id: string) {
    return JSON.stringify({ op: "add", path: "/root", value: id })
  },
  add(id: string, type: string, props?: Record<string, unknown>, children?: string[]) {
    const value: GenerativeUIElement = { type }
    if (props) value.props = props
    if (children) value.children = children
    return JSON.stringify({ op: "add", path: `/elements/${id}`, value })
  },
  /** Adds `childId` to the end of `parentId`'s children. */
  append(parentId: string, childId: string) {
    return JSON.stringify({ op: "add", path: `/elements/${parentId}/children/-`, value: childId })
  },
  set(id: string, prop: string, value: unknown) {
    return JSON.stringify({ op: "replace", path: `/elements/${id}/props/${prop}`, value })
  },
  /** Removes the element. Its id can stay in the parent's children: renderers skip ids that don't exist. */
  remove(id: string) {
    return JSON.stringify({ op: "remove", path: `/elements/${id}` })
  },
}
