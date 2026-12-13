/**
 * Draws a generated interface in a real terminal with OpenTUI.
 *
 * It takes the same spec, catalog and patch stream as the browser renderer
 * (`components/ui/terminal-generative-ui.tsx`), so one agent can drive a web
 * console and a native TUI with the same output. Runs where OpenTUI runs:
 * Bun, or Node 26.4+. Don't import it from browser code.
 *
 *   import { createCliRenderer } from "@opentui/core"
 *   import { createRoot } from "@opentui/react"
 *   import { createElement } from "react"
 *   import { OpenTUIGenerativeUI } from "@/lib/opentui/generative-ui-opentui"
 *
 *   createRoot(await createCliRenderer()).render(createElement(OpenTUIGenerativeUI, { spec, onAction }))
 */
import { createElement as h, useEffect, useState, type ReactNode } from "react"
import { useKeyboard } from "@opentui/react"
import {
  checkElement,
  orderedElementIds,
  terminalCatalog,
  type GenerativeUIAction,
  type GenerativeUICatalog,
  type GenerativeUISpec,
} from "./generative-ui"

export interface OpenTUIPalette {
  text: string
  muted: string
  primary: string
  success: string
  warning: string
  error: string
  info: string
  border: string
  /** Background of a line an edit added. */
  added: string
}

export const defaultOpenTUIPalette: OpenTUIPalette = {
  text: "#d1fae5",
  muted: "#6b8f7d",
  primary: "#34d399",
  success: "#22c55e",
  warning: "#eab308",
  error: "#ef4444",
  info: "#38bdf8",
  border: "#1f6f4a",
  added: "#0f3d2a",
}

export interface OpenTUIGenerativeUIProps {
  spec: GenerativeUISpec
  catalog?: GenerativeUICatalog
  palette?: Partial<OpenTUIPalette>
  /** Called when the person approves (y), declines (n), picks an option (1-9) or submits text. */
  onAction?: (action: GenerativeUIAction) => void
  /** Set to false to draw a still frame: no spinner, no key handling. */
  interactive?: boolean
}

const BOLD = 1
const SPINNER = ["⠋", "⠙", "⠹", "⠸", "⠼", "⠴", "⠦", "⠧", "⠇", "⠏"]
// Every box is drawn at its full height (flexShrink: 0). When the interface is
// taller than the terminal, put it in a <scrollbox> instead of squeezing rows.
/** Components that wait for the person. The first one without an answer has the keyboard. */
const ASKS = new Set(["Approval", "Select", "Tabs", "Input"])

type Props = Record<string, unknown>
type Draw = (id: string, depth: number) => ReactNode

const str = (value: unknown, fallback = "") => (typeof value === "string" ? value : fallback)
const num = (value: unknown, fallback: number) => (typeof value === "number" && Number.isFinite(value) ? value : fallback)
const records = (value: unknown) => (Array.isArray(value) ? (value as Props[]) : [])

function bar(percent: number, width: number) {
  const filled = Math.round((Math.min(100, Math.max(0, percent)) / 100) * width)
  return "█".repeat(filled) + "░".repeat(width - filled)
}

function Spinner({ color, animate }: { color: string; animate: boolean }) {
  const [frame, setFrame] = useState(0)
  useEffect(() => {
    if (!animate) return
    const timer = setInterval(() => setFrame((current) => (current + 1) % SPINNER.length), 80)
    return () => clearInterval(timer)
  }, [animate])
  return h("span", { fg: color }, animate ? SPINNER[frame] : "●")
}

/** Headings, list items and fenced code as plain styled lines. Inline marks are removed. */
function markdownLines(text: string, palette: OpenTUIPalette): ReactNode[] {
  const plain = (line: string) => line.replace(/\*\*([^*]+)\*\*/g, "$1").replace(/`([^`]+)`/g, "$1").replace(/\[([^\]]+)\]\(([^)\s]+)\)/g, "$1 ($2)")
  let fenced = false
  return text.split("\n").flatMap((line, index) => {
    if (line.trimStart().startsWith("```")) {
      fenced = !fenced
      return []
    }
    if (fenced) return [h("text", { key: index, fg: palette.muted }, `  ${line}`)]
    const heading = /^#{1,3}\s+(.*)$/.exec(line)
    if (heading) return [h("text", { key: index, fg: palette.primary, attributes: BOLD }, plain(heading[1]))]
    const item = /^\s*[-*]\s+(.*)$/.exec(line)
    if (item) return [h("text", { key: index, fg: palette.text }, `• ${plain(item[1])}`)]
    if (!line.trim()) return []
    return [h("text", { key: index, fg: palette.text }, plain(line))]
  })
}

/**
 * The generated interface as OpenTUI elements. Every element is checked
 * against the catalog first, exactly as in the browser.
 */
export function OpenTUIGenerativeUI({
  spec,
  catalog = terminalCatalog,
  palette: paletteOverrides,
  onAction,
  interactive = true,
}: OpenTUIGenerativeUIProps): ReactNode {
  const palette = { ...defaultOpenTUIPalette, ...paletteOverrides }
  const [answers, setAnswers] = useState<Record<string, string>>({})

  const order = orderedElementIds(spec)
  const active = interactive
    ? order.find((id) => ASKS.has(spec.elements[id].type) && answers[id] === undefined && checkElement(catalog, spec.elements[id]).ok)
    : undefined

  const answer = (id: string, action: string, value?: string) => {
    setAnswers((current) => ({ ...current, [id]: value ?? action }))
    onAction?.({ elementId: id, type: spec.elements[id].type, action, value })
  }

  useKeyboard((key) => {
    if (!active) return
    const element = spec.elements[active]
    if (element.type === "Approval") {
      if (key.name === "y") answer(active, "approve")
      else if (key.name === "n") answer(active, "decline")
    } else if ((element.type === "Select" || element.type === "Tabs") && /^[1-9]$/.test(key.name)) {
      const option = records(element.props?.options)[Number(key.name) - 1]
      if (option && typeof option.value === "string") answer(active, "select", option.value)
    }
  })

  const tone = (name: unknown) => {
    const key = str(name, "text")
    return key in palette ? palette[key as keyof OpenTUIPalette] : palette.text
  }

  const seen = new Set<string>()
  const draw: Draw = (id, depth) => {
    const element = spec.elements[id]
    if (!element || seen.has(id) || depth > 16) return null
    seen.add(id)
    const checked = checkElement(catalog, element)
    if (!checked.ok) return null
    const props = checked.props
    const children = () => (element.children ?? []).map((child) => draw(child, depth + 1))

    switch (element.type) {
      case "Stack":
        return h(
          "box",
          { key: id, style: { flexShrink: 0, flexDirection: props.direction === "row" ? "row" : "column", gap: Math.min(1, num(props.gap, 1)) } },
          children(),
        )

      case "Panel":
        return h(
          "box",
          { key: id, border: true, borderColor: palette.border, title: str(props.title) || undefined, style: { flexShrink: 0, flexDirection: "column", paddingLeft: 1, paddingRight: 1 } },
          children(),
        )

      case "Message":
        return h("text", { key: id, fg: palette.text }, h("span", { fg: palette.primary, attributes: BOLD }, `${str(props.prompt, ">")} `), str(props.text))

      case "Text":
        return h("text", { key: id, fg: tone(props.tone), attributes: props.bold ? BOLD : 0 }, str(props.text))

      case "Markdown":
        return h("box", { key: id, style: { flexShrink: 0, flexDirection: "column" } }, markdownLines(str(props.text), palette))

      case "Status":
        return h(
          "text",
          { key: id, fg: palette.primary },
          h(Spinner, { color: palette.primary, animate: interactive }),
          ` ${str(props.label)}`,
        )

      case "Code": {
        const start = num(props.startLine, 1)
        const lines = str(props.code).split("\n")
        const gutter = String(start + lines.length - 1).length
        return h(
          "box",
          { key: id, border: true, borderColor: palette.border, title: str(props.title) || str(props.language) || undefined, style: { flexShrink: 0, flexDirection: "column" } },
          lines.map((line, index) =>
            h("text", { key: index, fg: palette.text }, h("span", { fg: palette.muted }, `${String(start + index).padStart(gutter)} `), line),
          ),
        )
      }

      case "EditBlock": {
        const start = num(props.startLine, 1)
        const lines = str(props.code).split("\n")
        const added = new Set(Array.isArray(props.highlightLines) ? (props.highlightLines as number[]) : [])
        const removed = records(props.removed)
        const gutter = String(start + lines.length - 1).length
        const counts = [added.size ? `+${added.size}` : "", removed.length ? `-${removed.length}` : ""].filter(Boolean).join(" ")
        return h(
          "box",
          { key: id, border: true, borderColor: palette.border, title: `${str(props.file)}${counts ? `  ${counts}` : ""}`, style: { flexShrink: 0, flexDirection: "column" } },
          removed.map((line, index) =>
            h("text", { key: `r${index}`, fg: palette.error }, `${String(num(line.lineNumber, 0)).padStart(gutter)} - ${str(line.content)}`),
          ),
          lines.map((line, index) => {
            const isAdded = added.has(start + index)
            return h(
              "text",
              { key: index, fg: isAdded ? palette.success : palette.text, bg: isAdded ? palette.added : undefined },
              h("span", { fg: palette.muted }, `${String(start + index).padStart(gutter)} `),
              `${isAdded ? "+" : " "} ${line}`,
            )
          }),
        )
      }

      case "Table": {
        const columns = records(props.columns).filter((column) => typeof column.key === "string")
        const rows = records(props.rows)
        const cell = (row: Props, key: string) => String(row[key] ?? "")
        const widths = columns.map((column) =>
          Math.max(str(column.header, str(column.key)).length, ...rows.map((row) => cell(row, str(column.key)).length)),
        )
        const line = (values: string[]) =>
          values
            .map((value, index) => (columns[index].align === "right" ? value.padStart(widths[index]) : value.padEnd(widths[index])))
            .join("  ")
        return h(
          "box",
          { key: id, style: { flexShrink: 0, flexDirection: "column" } },
          h("text", { fg: palette.muted, attributes: BOLD }, line(columns.map((column) => str(column.header, str(column.key))))),
          h("text", { fg: palette.border }, widths.map((width) => "─".repeat(width)).join("  ")),
          rows.map((row, index) => h("text", { key: index, fg: palette.text }, line(columns.map((column) => cell(row, str(column.key)))))),
        )
      }

      case "EmailDraft":
        return h(
          "box",
          { key: id, border: true, borderColor: palette.border, title: "email draft", style: { flexShrink: 0, flexDirection: "column", paddingLeft: 1, paddingRight: 1 } },
          h("text", { fg: palette.text }, h("span", { fg: palette.muted }, "From:    "), str(props.from)),
          h("text", { fg: palette.text }, h("span", { fg: palette.muted }, "To:      "), str(props.to)),
          h("text", { fg: palette.primary }, h("span", { fg: palette.muted }, "Subject: "), str(props.subject)),
          h("text", { fg: palette.text }, `\n${str(props.body)}`),
        )

      case "Tasks": {
        const tasks = records(props.tasks).filter((task) => typeof task.label === "string")
        const label = Math.max(0, ...tasks.map((task) => str(task.label).length))
        const look: Record<string, [string, string]> = {
          success: ["✓", palette.success],
          error: ["✗", palette.error],
          running: ["●", palette.primary],
          pending: ["○", palette.muted],
        }
        return h(
          "box",
          { key: id, border: true, borderColor: palette.border, title: "task runner", style: { flexShrink: 0, flexDirection: "column", paddingLeft: 1, paddingRight: 1 } },
          tasks.map((task, index) => {
            const [icon, color] = look[str(task.status)] ?? look.pending
            const progress = task.status === "running" && typeof task.progress === "number" ? `  ${bar(task.progress, 12)}` : ""
            return h("text", { key: index, fg: color }, `${icon} ${str(task.label).padEnd(label)}${progress}  ${str(task.duration)}`)
          }),
        )
      }

      case "Progress": {
        const value = Math.min(100, Math.max(0, Math.round(num(props.value, 0))))
        return h("text", { key: id, fg: palette.text }, `${str(props.label)}  `, h("span", { fg: palette.primary }, bar(value, 24)), `  ${value}%`)
      }

      case "Approval": {
        const given = answers[id]
        const danger = props.tone === "danger"
        const hint = given
          ? h("text", { fg: given === "approve" ? palette.success : palette.muted }, given === "approve" ? "✓ Approved" : "✗ Declined")
          : h(
              "text",
              { fg: palette.text },
              h("span", { fg: danger ? palette.error : palette.primary, attributes: BOLD }, "[y] "),
              `${str(props.confirmLabel, "Approve")}   `,
              h("span", { fg: palette.muted, attributes: BOLD }, "[n] "),
              str(props.declineLabel, "Decline"),
            )
        return h(
          "box",
          { key: id, border: true, borderColor: danger ? palette.error : palette.warning, style: { flexShrink: 0, flexDirection: "column", paddingLeft: 1, paddingRight: 1 } },
          h("text", { fg: palette.text, attributes: BOLD }, str(props.title)),
          props.detail ? h("text", { fg: palette.muted }, str(props.detail)) : null,
          hint,
        )
      }

      case "Select": {
        const given = answers[id]
        const options = records(props.options).filter((option) => typeof option.value === "string")
        return h(
          "box",
          { key: id, style: { flexShrink: 0, flexDirection: "column" } },
          h("text", { fg: palette.text, attributes: BOLD }, str(props.label)),
          options.map((option, index) => {
            const picked = given === option.value
            return h(
              "text",
              { key: index, fg: picked ? palette.primary : given ? palette.muted : palette.text },
              `${picked ? "●" : `${index + 1}`} ${str(option.label, str(option.value))}`,
              option.description ? h("span", { fg: palette.muted }, `  ${str(option.description)}`) : null,
            )
          }),
        )
      }

      case "Tabs": {
        const options = records(props.options).filter((option) => typeof option.value === "string")
        const selected = answers[id] ?? str(props.value, str(options[0]?.value))
        return h(
          "text",
          { key: id, fg: palette.muted },
          `${str(props.label)}  `,
          options.map((option, index) =>
            h(
              "span",
              { key: index, fg: option.value === selected ? palette.primary : palette.muted, attributes: option.value === selected ? BOLD : 0 },
              `${index + 1} ${str(option.label, str(option.value))}   `,
            ),
          ),
        )
      }

      case "Banner":
        return h("ascii-font", { key: id, text: str(props.text).slice(0, 24), font: "tiny", color: tone(props.tone ?? "primary") })

      case "Input": {
        const given = answers[id]
        return h(
          "box",
          { key: id, style: { flexShrink: 0, flexDirection: "column" } },
          h("text", { fg: palette.text, attributes: BOLD }, str(props.label)),
          given !== undefined
            ? h("text", { fg: palette.muted }, `> ${given}`)
            : h(
                "box",
                { style: { flexShrink: 0, flexDirection: "row" } },
                h("text", { fg: palette.primary, attributes: BOLD }, "> "),
                // A native multiline field submits with its own key binding,
                // so both kinds are one line here: Enter sends it.
                h("input", {
                  focused: active === id,
                  placeholder: str(props.placeholder),
                  style: { flexGrow: 1 },
                  onSubmit: (value: string) => {
                    if (value.trim()) answer(id, "submit", value.trim())
                  },
                }),
              ),
        )
      }

      default:
        return null
    }
  }

  return h("box", { style: { flexDirection: "column" } }, spec.root ? draw(spec.root, 0) : null)
}
