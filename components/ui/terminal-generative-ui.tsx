"use client"

import * as React from "react"
import { cn } from "@/lib/utils"
import {
  checkElement,
  createSpecStream,
  terminalCatalog,
  type GenerativeUIAction,
  type GenerativeUICatalog,
  type GenerativeUISpec,
  type SpecIssue,
  type SpecStream,
  type SpecStreamOptions,
} from "@/lib/opentui/generative-ui"
import { TerminalEditBlock } from "@/components/ui/terminal-edit-block"
import { TerminalEmailDraft } from "@/components/ui/terminal-email-draft"
import { TerminalJsTable, type JsTableColumn, type JsTableRow } from "@/components/ui/terminal-js-table"
import { TerminalMessage } from "@/components/ui/terminal-message"
import { TerminalParallelTasks, type ParallelTask } from "@/components/ui/terminal-parallel-tasks"
import { TerminalStreamText } from "@/components/ui/terminal-stream-text"
import { TerminalThinkingIndicator } from "@/components/ui/terminal-thinking-indicator"

/** What a component in the map receives. `props` has already been checked against the catalog. */
interface GenerativeUIComponentProps<Props = Record<string, unknown>> {
  id: string
  props: Props
  children?: React.ReactNode
  /** Whether the agent is still streaming. */
  streaming: boolean
  /** Reports something the person did, like approving. */
  emit: (action: string, value?: string) => void
}

// Each component takes its own props type, so the shared map can only say "some props".
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type GenerativeUIComponent = React.ComponentType<GenerativeUIComponentProps<any>>
type GenerativeUIComponents = Record<string, GenerativeUIComponent>

const TONE_CLASS: Record<string, string> = {
  default: "text-terminal-text",
  muted: "text-terminal-muted",
  primary: "text-terminal-primary",
  success: "text-terminal-success",
  warning: "text-terminal-warning",
  error: "text-terminal-error",
  info: "text-terminal-info",
}

const GAP_CLASS = ["gap-0", "gap-1", "gap-2", "gap-3", "gap-4"]

function Stack({ props, children }: GenerativeUIComponentProps<{ direction?: "column" | "row"; gap?: number }>) {
  const gap = GAP_CLASS[Math.min(4, Math.max(0, Math.round(props.gap ?? 3)))]
  return <div className={cn("flex", props.direction === "row" ? "flex-row flex-wrap items-start" : "flex-col", gap)}>{children}</div>
}

function Panel({ props, children }: GenerativeUIComponentProps<{ title?: string }>) {
  return (
    <section className="overflow-hidden rounded border border-terminal-border font-mono">
      {props.title && (
        <div className="border-b border-terminal-border bg-terminal-highlight-bg/20 px-3 py-1.5 text-xs font-semibold text-terminal-primary">
          {props.title}
        </div>
      )}
      <div className="flex flex-col gap-2 p-3">{children}</div>
    </section>
  )
}

function Message({ props }: GenerativeUIComponentProps<{ text: string; prompt?: string }>) {
  return <TerminalMessage prompt={props.prompt}>{props.text}</TerminalMessage>
}

function Text({ props, streaming }: GenerativeUIComponentProps<{ text: string; tone?: string; bold?: boolean }>) {
  // Text that arrives while the agent is streaming is revealed word by word.
  // Text that was already there, like a restored session, is shown at once.
  const [animate] = React.useState(streaming)
  const className = cn("block px-2 text-sm leading-relaxed", TONE_CLASS[props.tone ?? "default"], props.bold && "font-semibold")
  if (!animate) return <p className={className}>{props.text}</p>
  return (
    <p className={className}>
      <TerminalStreamText speed={85} mode="fade">
        {props.text}
      </TerminalStreamText>
    </p>
  )
}

function Status({ props }: GenerativeUIComponentProps<{ label: string; tone?: "default" | "active" }>) {
  return (
    <div className="border-t border-terminal-border/20 pt-2">
      <TerminalThinkingIndicator label={props.label} variant="blob" tone={props.tone ?? "active"} />
    </div>
  )
}

function Code({ props }: GenerativeUIComponentProps<{ code: string; language?: string; title?: string; startLine?: number }>) {
  const start = props.startLine ?? 1
  return (
    <figure className="overflow-hidden rounded border border-terminal-border font-mono">
      {(props.title || props.language) && (
        <figcaption className="flex items-center justify-between border-b border-terminal-border bg-terminal-highlight-bg/20 px-3 py-1.5 text-xs">
          <span className="font-medium text-terminal-primary">{props.title}</span>
          <span className="text-terminal-muted">{props.language}</span>
        </figcaption>
      )}
      <pre className="terminal-scrollbar overflow-x-auto py-1 text-xs">
        <code>
          {props.code.split("\n").map((line, index) => (
            <span key={index} className="flex px-2 py-0.5">
              <span aria-hidden="true" className="w-8 shrink-0 select-none pr-2 text-right text-terminal-muted">
                {start + index}
              </span>
              <span className="whitespace-pre text-terminal-text">{line}</span>
            </span>
          ))}
        </code>
      </pre>
    </figure>
  )
}

function EditBlock({
  props,
}: GenerativeUIComponentProps<{
  file: string
  code: string
  startLine?: number
  highlightLines?: number[]
  removed?: Array<{ lineNumber?: unknown; content?: unknown }>
}>) {
  const removed = React.useMemo(
    () =>
      (props.removed ?? []).flatMap((line) =>
        typeof line.lineNumber === "number" && typeof line.content === "string"
          ? [{ lineNumber: line.lineNumber, content: line.content }]
          : [],
      ),
    [props.removed],
  )
  return (
    <TerminalEditBlock
      file={props.file}
      code={props.code}
      startLine={props.startLine}
      highlightLines={props.highlightLines}
      removed={removed}
    />
  )
}

function Table({ props }: GenerativeUIComponentProps<{ columns: Array<Record<string, unknown>>; rows: JsTableRow[] }>) {
  const columns = React.useMemo(
    () =>
      props.columns.flatMap((column): JsTableColumn[] => {
        if (typeof column.key !== "string") return []
        const align = column.align === "center" || column.align === "right" ? column.align : "left"
        return [
          {
            key: column.key,
            header: typeof column.header === "string" ? column.header : column.key,
            align,
            width: typeof column.width === "string" ? column.width : undefined,
          },
        ]
      }),
    [props.columns],
  )
  return <TerminalJsTable columns={columns} data={props.rows} />
}

function EmailDraft({ props }: GenerativeUIComponentProps<{ from: string; to: string; subject: string; body: string }>) {
  return <TerminalEmailDraft {...props} />
}

const TASK_STATUS = new Set(["pending", "running", "success", "error"])

function Tasks({ props }: GenerativeUIComponentProps<{ tasks: Array<Record<string, unknown>> }>) {
  const tasks = React.useMemo(
    () =>
      props.tasks.flatMap((task, index): ParallelTask[] => {
        if (typeof task.label !== "string") return []
        return [
          {
            id: typeof task.id === "string" ? task.id : String(index),
            label: task.label,
            status: TASK_STATUS.has(task.status as string) ? (task.status as ParallelTask["status"]) : "pending",
            progress: typeof task.progress === "number" ? task.progress : undefined,
            duration: typeof task.duration === "string" ? task.duration : undefined,
          },
        ]
      }),
    [props.tasks],
  )
  return <TerminalParallelTasks tasks={tasks} />
}

function Progress({ props }: GenerativeUIComponentProps<{ label: string; value: number }>) {
  const value = Math.min(100, Math.max(0, Math.round(props.value)))
  return (
    <div className="flex items-center gap-3 px-2 font-mono text-xs">
      <span className="shrink-0 text-terminal-text">{props.label}</span>
      <div
        role="progressbar"
        aria-label={props.label}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={value}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-terminal-highlight-bg"
      >
        <div className="h-full rounded-full bg-terminal-primary transition-[width] duration-300 ease-out" style={{ width: `${value}%` }} />
      </div>
      <span className="w-10 shrink-0 text-right tabular-nums text-terminal-muted">{value}%</span>
    </div>
  )
}

const BUTTON_CLASS =
  "rounded border px-3 py-1 text-xs font-mono transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-offset-2 focus-visible:outline-terminal-primary disabled:cursor-default disabled:opacity-50"

const FIELD_CLASS =
  "min-w-0 flex-1 border-terminal-border bg-transparent py-1 text-terminal-text placeholder:text-terminal-muted focus-visible:border-terminal-primary focus-visible:outline-none disabled:opacity-60"

function Approval({
  props,
  emit,
}: GenerativeUIComponentProps<{ title: string; detail?: string; confirmLabel?: string; declineLabel?: string; tone?: "default" | "danger" }>) {
  const [answer, setAnswer] = React.useState<"approve" | "decline" | null>(null)
  const choose = (next: "approve" | "decline") => {
    setAnswer(next)
    emit(next)
  }
  const danger = props.tone === "danger"
  return (
    <div
      role="group"
      aria-label={props.title}
      className={cn(
        "rounded border px-3 py-2 font-mono",
        danger ? "border-terminal-error/60 bg-terminal-error/5" : "border-terminal-warning/50 bg-terminal-warning/5",
      )}
    >
      <div className="text-xs font-semibold text-terminal-text">{props.title}</div>
      {props.detail && <div className="mt-1 text-xs text-terminal-muted">{props.detail}</div>}
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {answer ? (
          <span role="status" className={cn("text-xs", answer === "approve" ? "text-terminal-success" : "text-terminal-muted")}>
            {answer === "approve" ? "✓ Approved" : "✗ Declined"}
          </span>
        ) : (
          <>
            <button
              type="button"
              onClick={() => choose("approve")}
              className={cn(
                BUTTON_CLASS,
                danger
                  ? "border-terminal-error bg-terminal-error/15 text-terminal-error hover:bg-terminal-error/25"
                  : "border-terminal-primary bg-terminal-primary/15 text-terminal-primary hover:bg-terminal-primary/25",
              )}
            >
              {props.confirmLabel ?? "Approve"}
            </button>
            <button
              type="button"
              onClick={() => choose("decline")}
              className={cn(BUTTON_CLASS, "border-terminal-border text-terminal-muted hover:text-terminal-text")}
            >
              {props.declineLabel ?? "Decline"}
            </button>
          </>
        )}
      </div>
    </div>
  )
}

function Select({ props, emit }: GenerativeUIComponentProps<{ label: string; options: Array<Record<string, unknown>> }>) {
  const [picked, setPicked] = React.useState<string | null>(null)
  const options = props.options.flatMap((option) =>
    typeof option.value === "string"
      ? [
          {
            value: option.value,
            label: typeof option.label === "string" ? option.label : option.value,
            description: typeof option.description === "string" ? option.description : undefined,
          },
        ]
      : [],
  )
  return (
    <fieldset className="rounded border border-terminal-border px-3 py-2 font-mono" disabled={picked !== null}>
      <legend className="px-1 text-xs font-semibold text-terminal-text">{props.label}</legend>
      <div className="flex flex-col gap-1">
        {options.map((option) => (
          <button
            key={option.value}
            type="button"
            aria-pressed={picked === option.value}
            onClick={() => {
              setPicked(option.value)
              emit("select", option.value)
            }}
            className={cn(
              "flex items-baseline gap-2 rounded px-2 py-1 text-left text-xs transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-terminal-primary",
              picked === option.value
                ? "bg-terminal-primary/20 text-terminal-primary"
                : "text-terminal-text hover:bg-terminal-highlight-bg/40 disabled:hover:bg-transparent",
              picked !== null && picked !== option.value && "opacity-50",
            )}
          >
            <span aria-hidden="true" className="text-terminal-primary">
              {picked === option.value ? "●" : "○"}
            </span>
            <span>{option.label}</span>
            {option.description && <span className="text-terminal-muted">{option.description}</span>}
          </button>
        ))}
      </div>
    </fieldset>
  )
}

function Tabs({ props, emit }: GenerativeUIComponentProps<{ label: string; options: Array<Record<string, unknown>>; value?: string }>) {
  const options = props.options.flatMap((option) =>
    typeof option.value === "string" ? [{ value: option.value, label: typeof option.label === "string" ? option.label : option.value }] : [],
  )
  const [selected, setSelected] = React.useState(props.value ?? options[0]?.value)
  const choose = (value: string) => {
    if (value === selected) return
    setSelected(value)
    emit("select", value)
  }
  return (
    <div
      role="radiogroup"
      aria-label={props.label}
      className="flex flex-wrap items-center gap-1 border-b border-terminal-border/40 px-2 pb-1 font-mono text-xs"
      onKeyDown={(event) => {
        const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0
        if (!step || !options.length) return
        event.preventDefault()
        const next = options[(options.findIndex((option) => option.value === selected) + step + options.length) % options.length]
        choose(next.value)
        event.currentTarget.querySelector<HTMLElement>(`[data-value="${CSS.escape(next.value)}"]`)?.focus()
      }}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={selected === option.value}
          data-value={option.value}
          tabIndex={selected === option.value ? 0 : -1}
          onClick={() => choose(option.value)}
          className={cn(
            "rounded-md px-3 py-1 transition-colors focus-visible:outline focus-visible:outline-1 focus-visible:outline-terminal-primary",
            selected === option.value ? "bg-terminal-primary/20 text-terminal-primary" : "text-terminal-muted hover:text-terminal-text",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

function Banner({ props }: GenerativeUIComponentProps<{ text: string; tone?: string }>) {
  return (
    <div
      role="heading"
      aria-level={2}
      className={cn("px-2 font-mono text-4xl font-black uppercase leading-none tracking-[0.2em]", TONE_CLASS[props.tone ?? "primary"])}
    >
      {props.text}
    </div>
  )
}

function Input({
  id,
  props,
  emit,
}: GenerativeUIComponentProps<{ label: string; placeholder?: string; submitLabel?: string; multiline?: boolean }>) {
  const [sent, setSent] = React.useState<string | null>(null)
  const inputId = `${React.useId()}-${id}`
  return (
    <form
      className="flex flex-col gap-1 px-2 font-mono text-xs"
      onSubmit={(event) => {
        event.preventDefault()
        const value = String(new FormData(event.currentTarget).get("value") ?? "").trim()
        if (!value) return
        setSent(value)
        emit("submit", value)
      }}
    >
      <label htmlFor={inputId} className="font-semibold text-terminal-text">
        {props.label}
      </label>
      <div className={cn("flex gap-2", props.multiline ? "items-start" : "items-center")}>
        <span aria-hidden="true" className="font-bold text-terminal-primary">
          {">"}
        </span>
        {props.multiline ? (
          <textarea
            id={inputId}
            name="value"
            rows={3}
            disabled={sent !== null}
            placeholder={props.placeholder}
            className={cn(FIELD_CLASS, "resize-y self-stretch rounded border px-2")}
          />
        ) : (
          <input
            id={inputId}
            name="value"
            type="text"
            autoComplete="off"
            disabled={sent !== null}
            placeholder={props.placeholder}
            className={cn(FIELD_CLASS, "border-b")}
          />
        )}
        <button
          type="submit"
          disabled={sent !== null}
          className={cn(BUTTON_CLASS, "border-terminal-primary bg-terminal-primary/15 text-terminal-primary hover:bg-terminal-primary/25")}
        >
          {sent !== null ? "Sent" : (props.submitLabel ?? "Send")}
        </button>
      </div>
    </form>
  )
}

// A small, safe Markdown subset. Nothing here sets HTML from the model: every
// piece of text becomes a React text node, and links only keep web and mail
// addresses.
const SAFE_LINK = /^(https?:\/\/|mailto:)/i
const INLINE = /(\*\*[^*]+\*\*|`[^`]+`|\[[^\]]+\]\([^)\s]+\))/g

function inlineMarkdown(text: string): React.ReactNode[] {
  return text.split(INLINE).map((part, index) => {
    if (part.startsWith("**") && part.endsWith("**") && part.length > 4) {
      return (
        <strong key={index} className="font-semibold text-terminal-text">
          {part.slice(2, -2)}
        </strong>
      )
    }
    if (part.startsWith("`") && part.endsWith("`") && part.length > 2) {
      return (
        <code key={index} className="rounded bg-terminal-highlight-bg/40 px-1 text-terminal-primary">
          {part.slice(1, -1)}
        </code>
      )
    }
    const link = /^\[([^\]]+)\]\(([^)\s]+)\)$/.exec(part)
    if (link) {
      if (!SAFE_LINK.test(link[2])) return link[1]
      return (
        <a key={index} href={link[2]} target="_blank" rel="noreferrer noopener" className="text-terminal-primary underline underline-offset-2">
          {link[1]}
        </a>
      )
    }
    return part
  })
}

function Markdown({ props }: GenerativeUIComponentProps<{ text: string }>) {
  const blocks: React.ReactNode[] = []
  const lines = props.text.split("\n")
  let list: string[] = []
  const flushList = () => {
    if (!list.length) return
    blocks.push(
      <ul key={blocks.length} className="list-disc space-y-0.5 pl-5">
        {list.map((item, index) => (
          <li key={index}>{inlineMarkdown(item)}</li>
        ))}
      </ul>,
    )
    list = []
  }

  for (let index = 0; index < lines.length; index++) {
    const line = lines[index]
    if (line.trimStart().startsWith("```")) {
      flushList()
      const code: string[] = []
      index += 1
      while (index < lines.length && !lines[index].trimStart().startsWith("```")) code.push(lines[index++])
      blocks.push(
        <pre key={blocks.length} className="terminal-scrollbar overflow-x-auto rounded border border-terminal-border px-3 py-2 text-xs">
          <code>{code.join("\n")}</code>
        </pre>,
      )
      continue
    }
    const item = /^\s*[-*]\s+(.*)$/.exec(line)
    if (item) {
      list.push(item[1])
      continue
    }
    flushList()
    const heading = /^(#{1,3})\s+(.*)$/.exec(line)
    if (heading) {
      blocks.push(
        <div key={blocks.length} role="heading" aria-level={heading[1].length + 2} className="font-semibold text-terminal-primary">
          {inlineMarkdown(heading[2])}
        </div>,
      )
    } else if (line.trim()) {
      blocks.push(<p key={blocks.length}>{inlineMarkdown(line)}</p>)
    }
  }
  flushList()

  return <div className="flex flex-col gap-2 px-2 text-sm leading-relaxed text-terminal-text">{blocks}</div>
}

/** The browser renderer for every component in `terminalCatalog`. */
const terminalComponents: GenerativeUIComponents = {
  Stack,
  Panel,
  Message,
  Text,
  Markdown,
  Status,
  Code,
  EditBlock,
  Table,
  EmailDraft,
  Tasks,
  Progress,
  Approval,
  Select,
  Tabs,
  Input,
  Banner,
}

interface TerminalGenerativeUIProps {
  /** The interface to draw. Pass the spec from `useGenerativeUIStream`, or one you stored. */
  spec: GenerativeUISpec
  /** What the agent may use. Defaults to `terminalCatalog`. */
  catalog?: GenerativeUICatalog
  /** Renderers by component name. Yours are merged over the built-in ones. */
  components?: GenerativeUIComponents
  /** Whether the agent is still streaming. New text animates in while it is. */
  streaming?: boolean
  /** Called when the person approves, picks or submits something. Send it back to your agent. */
  onAction?: (action: GenerativeUIAction) => void
  /** Called for each element that was refused: a component outside the catalog, or a missing required prop. */
  onIssue?: (issue: SpecIssue) => void
  /** How deep the tree may go. Defaults to 16. */
  maxDepth?: number
  className?: string
}

/**
 * Draws a generated interface. Every element is checked against the catalog
 * first, so the agent can only use the components and props you listed. An
 * element that fails the check, or whose children haven't arrived yet, is left
 * out; the rest of the interface still draws.
 */
function TerminalGenerativeUI({
  spec,
  catalog = terminalCatalog,
  components,
  streaming = false,
  onAction,
  onIssue,
  maxDepth = 16,
  className,
}: TerminalGenerativeUIProps) {
  const map = React.useMemo(() => (components ? { ...terminalComponents, ...components } : terminalComponents), [components])
  const onActionRef = React.useRef(onAction)
  const onIssueRef = React.useRef(onIssue)
  React.useEffect(() => {
    onActionRef.current = onAction
    onIssueRef.current = onIssue
  })

  const issues: SpecIssue[] = []
  const seen = new Set<string>()

  const draw = (id: string, depth: number): React.ReactNode => {
    const element = spec.elements[id]
    if (!element || seen.has(id) || depth > maxDepth) return null
    seen.add(id)

    const checked = checkElement(catalog, element)
    const Component = map[element.type]
    if (!checked.ok || !Component) {
      issues.push({ elementId: id, message: checked.ok ? `There is no renderer for "${element.type}".` : checked.reason })
      return null
    }

    const takesChildren = catalog.components[element.type]?.children
    const children = takesChildren ? (element.children ?? []).map((child) => draw(child, depth + 1)) : undefined
    return (
      <ElementView
        key={id}
        id={id}
        type={element.type}
        component={Component}
        // The same object until a patch touches this element, so an
        // unchanged element doesn't render again.
        source={element.props}
        props={checked.props}
        streaming={streaming}
        actionRef={onActionRef}
      >
        {children}
      </ElementView>
    )
  }

  const tree = spec.root ? draw(spec.root, 0) : null

  const issueKey = issues.map((issue) => `${issue.elementId}:${issue.message}`).join("|")
  React.useEffect(() => {
    if (!issueKey) return
    for (const issue of issues) onIssueRef.current?.(issue)
    // Reported once per distinct set of problems, not on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [issueKey])

  return (
    <div className={cn("font-mono", className)} data-generative-ui="" aria-busy={streaming || undefined}>
      {tree}
    </div>
  )
}

interface ElementViewProps {
  id: string
  type: string
  component: GenerativeUIComponent
  source: Record<string, unknown> | undefined
  props: Record<string, unknown>
  streaming: boolean
  actionRef: React.RefObject<((action: GenerativeUIAction) => void) | undefined>
  children?: React.ReactNode
}

const ElementView = React.memo(
  function ElementView({ id, type, component: Component, props, streaming, actionRef, children }: ElementViewProps) {
    const emit = React.useCallback(
      (action: string, value?: string) => actionRef.current?.({ elementId: id, type, action, value }),
      [actionRef, id, type],
    )
    return (
      <Component id={id} props={props} streaming={streaming} emit={emit}>
        {children}
      </Component>
    )
  },
  (previous, next) =>
    previous.source === next.source &&
    previous.component === next.component &&
    previous.streaming === next.streaming &&
    // Containers get fresh children every render; leaves have none.
    previous.children === next.children,
)

interface GenerativeUIStream {
  spec: GenerativeUISpec
  /** True from the first chunk until `finish`. */
  streaming: boolean
  /** Lines the stream refused, and why. */
  issues: SpecIssue[]
  /** Feed a chunk of JSONL. Lines can be split across chunks. */
  push: (chunk: string) => void
  /** The stream is over. */
  finish: () => void
  /** Start again from an empty interface, or from `initialSpec`. */
  reset: (initialSpec?: GenerativeUISpec) => void
  /** Reads a `fetch` response body, or any stream of text or bytes, to the end. */
  consume: (source: Response | ReadableStream<Uint8Array | string> | AsyncIterable<Uint8Array | string>) => Promise<void>
}

async function* chunksOf(
  source: Response | ReadableStream<Uint8Array | string> | AsyncIterable<Uint8Array | string>,
): AsyncGenerator<string> {
  const body = typeof Response !== "undefined" && source instanceof Response ? source.body : source
  if (!body) return
  const decoder = new TextDecoder()
  const read = (chunk: Uint8Array | string) => (typeof chunk === "string" ? chunk : decoder.decode(chunk, { stream: true }))
  if (Symbol.asyncIterator in body) {
    for await (const chunk of body as AsyncIterable<Uint8Array | string>) yield read(chunk)
    return
  }
  const reader = (body as ReadableStream<Uint8Array | string>).getReader()
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) return
      yield read(value)
    }
  } finally {
    reader.releaseLock()
  }
}

/**
 * Holds the spec for one generated interface and updates it as the agent
 * streams. Works with any source of text: a `fetch` response, the AI SDK's
 * `textStream`, a WebSocket, or lines you replay yourself.
 */
function useGenerativeUIStream(options: SpecStreamOptions = {}): GenerativeUIStream {
  const optionsRef = React.useRef(options)
  const streamRef = React.useRef<SpecStream | null>(null)
  if (!streamRef.current) streamRef.current = createSpecStream(optionsRef.current)

  const [spec, setSpec] = React.useState<GenerativeUISpec>(() => streamRef.current!.spec)
  const [streaming, setStreaming] = React.useState(false)
  const [issues, setIssues] = React.useState<SpecIssue[]>([])
  // A stream that was replaced by `reset` must not write into the new one.
  const generation = React.useRef(0)

  const apply = React.useCallback((update: { spec: GenerativeUISpec; issues: SpecIssue[] }) => {
    setSpec(update.spec)
    if (update.issues.length) setIssues((current) => [...current, ...update.issues])
  }, [])

  const push = React.useCallback(
    (chunk: string) => {
      setStreaming(true)
      apply(streamRef.current!.push(chunk))
    },
    [apply],
  )

  const finish = React.useCallback(() => {
    apply(streamRef.current!.end())
    setStreaming(false)
  }, [apply])

  const reset = React.useCallback((initialSpec?: GenerativeUISpec) => {
    generation.current += 1
    streamRef.current = createSpecStream({ ...optionsRef.current, initialSpec: initialSpec ?? optionsRef.current.initialSpec })
    setSpec(streamRef.current.spec)
    setIssues([])
    setStreaming(false)
  }, [])

  const consume = React.useCallback<GenerativeUIStream["consume"]>(
    async (source) => {
      const mine = generation.current
      try {
        for await (const chunk of chunksOf(source)) {
          if (generation.current !== mine) return
          push(chunk)
        }
      } finally {
        if (generation.current === mine) finish()
      }
    },
    [finish, push],
  )

  return { spec, streaming, issues, push, finish, reset, consume }
}

export { TerminalGenerativeUI, terminalComponents, useGenerativeUIStream }
export type { GenerativeUIComponent, GenerativeUIComponentProps, GenerativeUIComponents, GenerativeUIStream, TerminalGenerativeUIProps }
