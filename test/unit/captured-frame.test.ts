import { describe, expect, it } from "vitest"
import fixture from "../fixtures/opentui-frame.json"
import {
  DEFAULT_FRAME_PALETTE,
  FRAME_ATTRIBUTES,
  colorToCss,
  frameToRows,
  frameToText,
  serializeCapturedFrame,
  serializeColor,
  type FrameSpan,
  type SerializedFrame,
} from "@/lib/opentui/captured-frame"

const real = fixture.frame as SerializedFrame
const rgb = (r: number, g: number, b: number, a = 255) => ({ kind: "rgb" as const, r, g, b, a })
const span = (text: string, extra: Partial<FrameSpan> = {}): FrameSpan => ({
  text,
  width: Array.from(text).length,
  fg: rgb(200, 200, 200),
  bg: rgb(0, 0, 0, 0),
  attributes: 0,
  ...extra,
})
const frameOf = (...lines: FrameSpan[][]): SerializedFrame => ({
  version: 1,
  cols: 20,
  rows: lines.length,
  cursor: [0, 0],
  lines: lines.map((spans) => ({ spans })),
})

describe("a frame captured from real OpenTUI 0.9", () => {
  it("prints the same text the renderer drew", () => {
    expect(frameToText(real)).toBe(fixture.text)
  })

  it("keeps colour and bold", () => {
    const status = frameToRows(real).flatMap((row) => row.segments).find((segment) => segment.text === "status: ok")
    expect(status?.color).toBe("rgb(0,255,136)")
    expect(status!.attributes & FRAME_ATTRIBUTES.BOLD).toBeTruthy()
  })

  it("maps the renderer's plain white text to the theme colour", () => {
    const border = frameToRows(real)[0].segments[0]
    expect(border.color).toBe(DEFAULT_FRAME_PALETTE.foreground)
  })

  it("draws inverse text readable even when the renderer reports the same colour twice", () => {
    const production = frameToRows(real).flatMap((row) => row.segments).find((segment) => segment.text.includes("production"))!
    expect(production.background).toBe(DEFAULT_FRAME_PALETTE.foreground)
    expect(production.color).not.toBe(production.background)
  })

  it("marks wide characters so the grid stays aligned", () => {
    const wide = frameToRows(real).flatMap((row) => row.segments).find((segment) => segment.text.includes("日本"))!
    expect(wide.wide).toBe(true)
    expect(wide.width).toBe(19)
  })
})

describe("serializeColor", () => {
  it("reads OpenTUI's default and palette markers", () => {
    expect(serializeColor({ toInts: () => [255, 255, 255, 255], meta: 512 })).toEqual({ kind: "default" })
    expect(serializeColor({ toInts: () => [0, 128, 0, 255], meta: 258 })).toEqual({ kind: "index", index: 2 })
  })

  it("reads an RGBA that already went through JSON", () => {
    expect(serializeColor({ buffer: { 0: 0, 1: 255, 2: 136, 3: 255 } })).toEqual(rgb(0, 255, 136))
  })

  it("clamps out-of-range channels and treats junk as the default colour", () => {
    expect(serializeColor({ kind: "rgb", r: 300, g: -4, b: Number.NaN, a: 255 })).toEqual(rgb(255, 0, 0))
    expect(serializeColor(null)).toEqual({ kind: "default" })
    expect(serializeColor("red")).toEqual({ kind: "default" })
  })
})

describe("serializeCapturedFrame", () => {
  it("throws a clear error for something that isn't a frame", () => {
    expect(() => serializeCapturedFrame(undefined)).toThrow(/captureSpans/)
  })

  it("skips broken lines and spans instead of failing", () => {
    const frame = serializeCapturedFrame({
      cols: 10,
      rows: 3,
      lines: [{ spans: [{ text: "ok", width: 2 }, null, { width: 3 }] }, null, { spans: "nope" }],
    })
    expect(frame.lines.map((line) => line.spans.map((s) => s.text))).toEqual([["ok"], [], []])
    expect(frame.cursor).toEqual([0, 0])
  })

  it("falls back to the line count when rows is missing", () => {
    expect(serializeCapturedFrame({ lines: [{ spans: [] }, { spans: [] }] }).rows).toBe(2)
  })
})

describe("frameToRows", () => {
  it("merges neighbouring spans that look the same", () => {
    const [row] = frameToRows(frameOf([span("ab"), span("cd"), span("ef", { attributes: FRAME_ATTRIBUTES.BOLD })]))
    expect(row.segments.map((s) => s.text)).toEqual(["abcd", "ef"])
    expect(row.segments[0].width).toBe(4)
  })

  it("never merges into a wide segment", () => {
    const [row] = frameToRows(frameOf([span("a"), span("日", { width: 2 }), span("b")]))
    expect(row.segments.map((s) => s.text)).toEqual(["a", "日", "b"])
  })

  it("drops trailing blank cells but keeps blanks with a background or underline", () => {
    const rows = frameToRows(
      frameOf(
        [span("hi   "), span("    ")],
        [span("hi"), span("   ", { bg: rgb(255, 0, 0) })],
        [span("hi"), span("   ", { attributes: FRAME_ATTRIBUTES.UNDERLINE })],
      ),
    )
    expect(rows[0].segments.map((s) => s.text)).toEqual(["hi"])
    expect(rows[0].segments[0].width).toBe(2)
    expect(rows[1].segments.at(-1)?.text).toBe("   ")
    expect(rows[2].segments.at(-1)?.text).toBe("   ")
  })

  it("keeps hidden text's cells without ink", () => {
    const [row] = frameToRows(frameOf([span("x"), span("secret", { attributes: FRAME_ATTRIBUTES.HIDDEN }), span("y")]))
    const hidden = row.segments.find((s) => s.text === "secret")!
    expect(hidden.color).toBe("transparent")
  })

  it("gives a blank row an empty, stable key", () => {
    const rows = frameToRows(frameOf([span("     ")], []))
    expect(rows[0].segments).toEqual([])
    expect(rows[0].key).toBe(rows[1].key)
  })

  it("changes a row's key only when the row changes", () => {
    const before = frameToRows(frameOf([span("one")], [span("two")]))
    const after = frameToRows(frameOf([span("one")], [span("TWO")]))
    expect(after[0].key).toBe(before[0].key)
    expect(after[1].key).not.toBe(before[1].key)
  })
})

describe("colorToCss", () => {
  it("uses the palette for ANSI colours and the xterm cube past 16", () => {
    expect(colorToCss({ kind: "index", index: 1 }, "fg")).toBe("#cd3131")
    expect(colorToCss({ kind: "index", index: 196 }, "fg")).toBe("rgb(255,0,0)")
    expect(colorToCss({ kind: "index", index: 244 }, "fg")).toBe("rgb(128,128,128)")
  })

  it("keeps partial transparency and maps fully clear colours to the theme", () => {
    expect(colorToCss(rgb(10, 20, 30, 128), "bg")).toBe("rgba(10,20,30,0.502)")
    expect(colorToCss(rgb(10, 20, 30, 0), "bg")).toBe("transparent")
    expect(colorToCss(rgb(10, 20, 30, 0), "fg")).toBe(DEFAULT_FRAME_PALETTE.foreground)
  })

  it("can keep real white when the renderer defaults are turned off", () => {
    expect(colorToCss(rgb(255, 255, 255), "fg", { ...DEFAULT_FRAME_PALETTE, rendererForeground: null })).toBe("rgb(255,255,255)")
  })
})
