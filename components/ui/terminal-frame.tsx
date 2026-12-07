import * as React from "react"
import { cn } from "@/lib/utils"
import {
  DEFAULT_FRAME_PALETTE,
  FRAME_ATTRIBUTES,
  frameToRows,
  type FramePalette,
  type FrameRow,
  type FrameSegment,
  type SerializedFrame,
} from "@/lib/opentui/captured-frame"

interface TerminalFrameProps extends Omit<React.HTMLAttributes<HTMLPreElement>, "children"> {
  /** A frame from `serializeCapturedFrame(captureSpans())`, rendered by real OpenTUI. */
  frame: SerializedFrame
  /** What the frame shows, for screen readers. */
  label: string
  /** Colours for the terminal's default and ANSI palette colours. */
  palette?: FramePalette
}

const HTML_ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }
const escapeHtml = (value: string) => value.replace(/[&<>"']/g, (character) => HTML_ESCAPES[character])

function segmentStyle(segment: FrameSegment, foreground: string): string {
  let style = ""
  if (segment.color !== foreground) style += `color:${segment.color};`
  if (segment.background !== "transparent") style += `background-color:${segment.background};`
  if (segment.attributes & FRAME_ATTRIBUTES.BOLD) style += "font-weight:700;"
  if (segment.attributes & FRAME_ATTRIBUTES.DIM) style += "opacity:0.6;"
  if (segment.attributes & FRAME_ATTRIBUTES.ITALIC) style += "font-style:italic;"
  const underline = segment.attributes & FRAME_ATTRIBUTES.UNDERLINE
  const strike = segment.attributes & FRAME_ATTRIBUTES.STRIKETHROUGH
  if (underline || strike) style += `text-decoration:${[underline ? "underline" : "", strike ? "line-through" : ""].join(" ").trim()};`
  // Wide characters (日, 🚀) cover two cells; a fixed width keeps the grid aligned in any font.
  if (segment.wide) style += `display:inline-block;width:${segment.width}ch;overflow:hidden;vertical-align:top;`
  return style
}

/** One row as HTML. Text and every style value are escaped. */
function rowHtml(row: FrameRow, foreground: string) {
  let html = ""
  for (const segment of row.segments) {
    const style = segmentStyle(segment, foreground)
    const text = escapeHtml(segment.text)
    html += style ? `<span style="${escapeHtml(style)}">${text}</span>` : text
  }
  return html
}

// A frame can hold thousands of styled cells, so each row is one string of
// HTML rather than a React element per span, and rows are compared by
// content, so a new frame only rebuilds the rows that changed.
const Row = React.memo(
  function Row({ row, foreground }: { row: FrameRow; foreground: string }) {
    return <div className="min-h-[1lh] whitespace-pre" dangerouslySetInnerHTML={{ __html: rowHtml(row, foreground) }} />
  },
  (previous, next) => previous.row.key === next.row.key && previous.foreground === next.foreground,
)

/**
 * Draws a frame captured from a real OpenTUI renderer as plain DOM: no
 * terminal emulator, no canvas, no runtime in the browser. It has no hooks,
 * so it renders on the server and ships no JavaScript of its own.
 */
function TerminalFrame({ frame, label, palette = DEFAULT_FRAME_PALETTE, className, style, ...props }: TerminalFrameProps) {
  const rows = frameToRows(frame, palette)
  return (
    <pre
      aria-label={label}
      className={cn("m-0 overflow-x-auto font-mono text-sm leading-snug", className)}
      style={{
        color: palette.foreground,
        backgroundColor: palette.background,
        ...style,
      }}
      data-cols={frame.cols}
      data-rows={frame.rows}
      {...props}
    >
      {rows.map((row, index) => (
        <Row key={index} row={row} foreground={palette.foreground} />
      ))}
    </pre>
  )
}

export { TerminalFrame }
export type { TerminalFrameProps }
