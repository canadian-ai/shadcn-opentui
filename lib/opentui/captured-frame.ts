/**
 * Turns a frame captured from a real OpenTUI renderer (`captureSpans()` from
 * `@opentui/core/testing`) into JSON-safe data and then into styled rows the
 * browser can draw. It imports nothing from OpenTUI, so it runs anywhere:
 * serialize where OpenTUI runs (Bun, CI, a build step), draw in the browser.
 */

/** A colour as OpenTUI reports it: the terminal's default, an ANSI palette index, or RGB. */
export type FrameColor =
  | { kind: "default" }
  | { kind: "index"; index: number }
  | { kind: "rgb"; r: number; g: number; b: number; a: number }

export interface FrameSpan {
  text: string
  /** Terminal cells the text covers. Wide characters like 日 or 🚀 take two. */
  width: number
  fg: FrameColor
  bg: FrameColor
  /** OpenTUI TextAttributes bits: bold, dim, italic, underline, blink, inverse, hidden, strikethrough. */
  attributes: number
}

export interface SerializedFrame {
  version: 1
  cols: number
  rows: number
  cursor: [number, number]
  lines: { spans: FrameSpan[] }[]
}

export const FRAME_ATTRIBUTES = {
  BOLD: 1,
  DIM: 2,
  ITALIC: 4,
  UNDERLINE: 8,
  BLINK: 16,
  INVERSE: 32,
  HIDDEN: 64,
  STRIKETHROUGH: 128,
} as const

// OpenTUI keeps flags in the high bits of each channel: 512 marks the
// terminal's default colour and 256 marks a palette index in the low byte.
const META_DEFAULT = 512
const META_INDEXED = 256

type RGBALike = { toInts?: () => number[]; meta?: number; buffer?: ArrayLike<number> | Record<string, number> }

const clampByte = (value: unknown) => {
  const number = typeof value === "number" && Number.isFinite(value) ? value : 0
  return Math.min(255, Math.max(0, Math.round(number)))
}

function channels(color: RGBALike): number[] {
  if (typeof color.toInts === "function") return color.toInts()
  const buffer = color.buffer
  if (!buffer) return [0, 0, 0, 0]
  // A buffer that went through JSON.stringify arrives as {"0":..,"1":..}.
  const values = Array.from({ length: 4 }, (_, index) => Number((buffer as Record<string, number>)[index] ?? 0))
  return values.map((value) => value & 0xff)
}

/** Normalises any colour OpenTUI or its JSON produces. Unknown input becomes the default colour. */
export function serializeColor(color: unknown): FrameColor {
  if (!color || typeof color !== "object") return { kind: "default" }
  const known = color as Partial<FrameColor> & RGBALike
  if (known.kind === "default") return { kind: "default" }
  if (known.kind === "index" && typeof known.index === "number") return { kind: "index", index: clampByte(known.index) }
  if (known.kind === "rgb") {
    return { kind: "rgb", r: clampByte(known.r), g: clampByte(known.g), b: clampByte(known.b), a: clampByte(known.a ?? 255) }
  }

  const meta = typeof known.meta === "number" ? known.meta : 0
  if (meta & META_DEFAULT) return { kind: "default" }
  if (meta & META_INDEXED) return { kind: "index", index: meta & 0xff }
  const [r, g, b, a] = channels(known)
  return { kind: "rgb", r: clampByte(r), g: clampByte(g), b: clampByte(b), a: clampByte(a ?? 255) }
}

const positiveInt = (value: unknown, fallback = 0) =>
  typeof value === "number" && Number.isFinite(value) && value > 0 ? Math.floor(value) : fallback

/**
 * Converts what `captureSpans()` returns into JSON-safe data. Malformed lines
 * or spans are skipped rather than thrown on, so a partial frame still draws.
 */
export function serializeCapturedFrame(frame: unknown): SerializedFrame {
  if (!frame || typeof frame !== "object") throw new Error("serializeCapturedFrame needs the object captureSpans() returns.")
  const source = frame as { cols?: unknown; rows?: unknown; cursor?: unknown; lines?: unknown }
  const lines = Array.isArray(source.lines) ? source.lines : []
  const cursor = Array.isArray(source.cursor) ? source.cursor : [0, 0]

  return {
    version: 1,
    cols: positiveInt(source.cols),
    rows: positiveInt(source.rows, lines.length),
    cursor: [positiveInt(cursor[0]), positiveInt(cursor[1])],
    lines: lines.map((line) => {
      const spans = line && typeof line === "object" && Array.isArray((line as { spans?: unknown }).spans)
        ? ((line as { spans: unknown[] }).spans)
        : []
      return {
        spans: spans.flatMap((span): FrameSpan[] => {
          if (!span || typeof span !== "object") return []
          const value = span as { text?: unknown; width?: unknown; fg?: unknown; bg?: unknown; attributes?: unknown }
          if (typeof value.text !== "string") return []
          return [
            {
              text: value.text,
              width: positiveInt(value.width, value.text.length),
              fg: serializeColor(value.fg),
              bg: serializeColor(value.bg),
              attributes: positiveInt(value.attributes) & 0xff,
            },
          ]
        }),
      }
    }),
  }
}

/** The colours a frame's default and palette colours map to. */
export interface FramePalette {
  foreground: string
  background: string
  /** ANSI colours 0–15. Indexes past the list fall back to the xterm 256-colour cube. */
  ansi: string[]
  /**
   * The colours the capturing renderer used for unstyled text and background.
   * OpenTUI's headless renderer reports them as plain white and black, so
   * they're mapped back to `foreground` and `background` and follow the page
   * theme. Set to null if the frame really means white or black.
   */
  rendererForeground?: [number, number, number] | null
  rendererBackground?: [number, number, number] | null
}

export const DEFAULT_FRAME_PALETTE: FramePalette = {
  foreground: "var(--terminal-foreground, #e5e5e5)",
  background: "transparent",
  ansi: [
    "#000000", "#cd3131", "#0dbc79", "#e5e510", "#2472c8", "#bc3fbc", "#11a8cd", "#e5e5e5",
    "#666666", "#f14c4c", "#23d18b", "#f5f543", "#3b8eea", "#d670d6", "#29b8db", "#ffffff",
  ],
  rendererForeground: [255, 255, 255],
  rendererBackground: [0, 0, 0],
}

function xterm256(index: number) {
  if (index >= 232) {
    const level = 8 + (index - 232) * 10
    return `rgb(${level},${level},${level})`
  }
  const cube = index - 16
  const step = (value: number) => (value === 0 ? 0 : 55 + value * 40)
  return `rgb(${step(Math.floor(cube / 36))},${step(Math.floor(cube / 6) % 6)},${step(cube % 6)})`
}

export function colorToCss(color: FrameColor, role: "fg" | "bg", palette: FramePalette = DEFAULT_FRAME_PALETTE): string {
  if (color.kind === "default") return role === "fg" ? palette.foreground : palette.background
  if (color.kind === "index") return palette.ansi[color.index] ?? (color.index >= 16 ? xterm256(color.index) : palette.foreground)
  if (color.a === 0) return role === "fg" ? palette.foreground : "transparent"
  const rendererDefault = role === "fg" ? palette.rendererForeground : palette.rendererBackground
  if (color.a === 255 && rendererDefault && rendererDefault[0] === color.r && rendererDefault[1] === color.g && rendererDefault[2] === color.b) {
    return role === "fg" ? palette.foreground : palette.background
  }
  if (color.a === 255) return `rgb(${color.r},${color.g},${color.b})`
  return `rgba(${color.r},${color.g},${color.b},${+(color.a / 255).toFixed(3)})`
}

export interface FrameSegment {
  text: string
  width: number
  /** True when some character covers two cells, so the segment needs a fixed width to stay aligned. */
  wide: boolean
  color: string
  background: string
  attributes: number
}

export interface FrameRow {
  /** Stable for identical content, so a renderer can skip rows that didn't change. */
  key: string
  segments: FrameSegment[]
}

const isClear = (color: FrameColor) => color.kind === "default" || (color.kind === "rgb" && color.a === 0)

const sameColor = (a: FrameColor, b: FrameColor) =>
  a.kind === "rgb" && b.kind === "rgb"
    ? a.r === b.r && a.g === b.g && a.b === b.b
    : a.kind === "index" && b.kind === "index"
      ? a.index === b.index
      : a.kind === b.kind

const solidInk = (palette: FramePalette) => (palette.background !== "transparent" ? palette.background : "#000000")

const sameStyle = (a: FrameSegment, b: FrameSegment) =>
  a.color === b.color && a.background === b.background && a.attributes === b.attributes

/**
 * Builds the rows to draw. Adjacent spans with the same look merge into one
 * segment, inverse swaps colours, hidden text keeps its cells but no ink, and
 * trailing blank cells with no background are dropped.
 */
export function frameToRows(frame: SerializedFrame, palette: FramePalette = DEFAULT_FRAME_PALETTE): FrameRow[] {
  return frame.lines.map((line) => {
    const segments: FrameSegment[] = []
    for (const span of line.spans) {
      if (!span.text) continue
      let color: string
      let background: string
      if (span.attributes & FRAME_ATTRIBUTES.INVERSE) {
        // The text colour becomes the block. The ink is the old background,
        // unless that is clear or the same colour, which would hide the text.
        background = colorToCss(span.fg, "fg", palette)
        color = isClear(span.bg) || sameColor(span.fg, span.bg) ? solidInk(palette) : colorToCss(span.bg, "bg", palette)
      } else {
        color = colorToCss(span.fg, "fg", palette)
        background = colorToCss(span.bg, "bg", palette)
      }
      if (span.attributes & FRAME_ATTRIBUTES.HIDDEN) color = "transparent"
      const attributes = span.attributes & ~(FRAME_ATTRIBUTES.INVERSE | FRAME_ATTRIBUTES.HIDDEN)
      const segment: FrameSegment = {
        text: span.text,
        width: span.width,
        wide: span.width !== Array.from(span.text).length,
        color,
        background,
        attributes,
      }
      const previous = segments[segments.length - 1]
      if (previous && sameStyle(previous, segment) && !previous.wide && !segment.wide) {
        previous.text += segment.text
        previous.width += segment.width
      } else {
        segments.push(segment)
      }
    }

    while (segments.length) {
      const last = segments[segments.length - 1]
      if (last.background !== "transparent" || last.attributes & (FRAME_ATTRIBUTES.UNDERLINE | FRAME_ATTRIBUTES.STRIKETHROUGH)) break
      const trimmed = last.text.replace(/ +$/, "")
      if (trimmed.length === last.text.length) break
      if (!trimmed) {
        segments.pop()
        continue
      }
      last.width -= last.text.length - trimmed.length
      last.text = trimmed
      break
    }

    const key = segments.map((segment) => `${segment.color}|${segment.background}|${segment.attributes}|${segment.text}`).join("\u0000")
    return { key, segments }
  })
}

/** The frame as plain text, one line per row, like `captureCharFrame()`. */
export function frameToText(frame: SerializedFrame): string {
  return frame.lines.map((line) => line.spans.map((span) => span.text).join("").replace(/ +$/, "")).join("\n")
}
