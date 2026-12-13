/**
 * How each element of OpenTUI's React API is covered here. Two paths:
 *
 * - frame: render it with real OpenTUI (Bun, a server, CI), capture the frame
 *   and draw it in the browser with TerminalFrame.
 * - generative: the catalog component an agent can stream, drawn natively in
 *   the browser and, from the same spec, in a real OpenTUI terminal.
 *
 * `bun scripts/verify-opentui-elements.ts` renders every element below with
 * the installed OpenTUI and fails when a "captured" claim stops being true, or
 * when OpenTUI adds an element this list doesn't know.
 */
export type FrameCoverage = "captured" | "fallback" | "none"

export interface OpenTUIElementCoverage {
  /** The JSX element, as written in an OpenTUI React app. */
  element: string
  /** What it is for. */
  purpose: string
  frame: FrameCoverage
  /** The catalog component that plays the same role, if there is one. */
  generative: string | null
  note?: string
}

export const OPENTUI_ELEMENT_COVERAGE: readonly OpenTUIElementCoverage[] = [
  { element: "box", purpose: "Layout, borders and titles", frame: "captured", generative: "Stack, Panel" },
  { element: "text", purpose: "Styled text", frame: "captured", generative: "Text" },
  { element: "span", purpose: "A styled run inside text", frame: "captured", generative: "Text, Markdown" },
  { element: "b", purpose: "Bold", frame: "captured", generative: "Markdown" },
  { element: "strong", purpose: "Bold", frame: "captured", generative: "Markdown" },
  { element: "i", purpose: "Italic", frame: "captured", generative: null, note: "Captured frames keep italics. The Markdown component has no italic mark." },
  { element: "em", purpose: "Italic", frame: "captured", generative: null, note: "Same as i." },
  { element: "u", purpose: "Underline", frame: "captured", generative: null, note: "Captured frames keep underlines. No catalog equivalent." },
  { element: "br", purpose: "Line break", frame: "captured", generative: "Text, Markdown" },
  {
    element: "a",
    purpose: "Hyperlink",
    frame: "fallback",
    generative: "Markdown",
    note: "The link text is captured, but captureSpans() doesn't report the address, so a drawn frame has no link to follow.",
  },
  { element: "code", purpose: "Syntax-highlighted code", frame: "captured", generative: "Code" },
  { element: "line-number", purpose: "Line-number gutter", frame: "captured", generative: "Code" },
  { element: "diff", purpose: "Unified or split diff", frame: "captured", generative: "EditBlock" },
  { element: "markdown", purpose: "Rendered Markdown", frame: "captured", generative: "Markdown" },
  { element: "input", purpose: "One-line text field", frame: "captured", generative: "Input", note: "A frame is a still picture. For a field people type in, use the catalog Input." },
  { element: "textarea", purpose: "Multi-line text field", frame: "captured", generative: "Input", note: "Input with multiline. Same note as input." },
  { element: "select", purpose: "Pick one from a list", frame: "captured", generative: "Select" },
  { element: "tab-select", purpose: "Pick one from a row of tabs", frame: "captured", generative: "Tabs" },
  { element: "scrollbox", purpose: "Scrolling region", frame: "captured", generative: "Stack", note: "A frame shows the visible rows. In the browser the page or the session scrolls." },
  { element: "ascii-font", purpose: "Large block letters", frame: "captured", generative: "Banner" },
  {
    element: "image",
    purpose: "Bitmap image",
    frame: "fallback",
    generative: null,
    note: "Captured as block characters. Kitty and Sixel pixels never reach captureSpans(). The catalog has no image on purpose: a model-chosen image address can leak data.",
  },
  {
    element: "video",
    purpose: "Video playback",
    frame: "none",
    generative: null,
    note: "Frames come from a decoder at run time, so there is nothing to capture in a still.",
  },
]

/** How many elements each path covers, for a one-line summary. */
export function summarizeOpenTUICoverage(coverage: readonly OpenTUIElementCoverage[] = OPENTUI_ELEMENT_COVERAGE) {
  return {
    total: coverage.length,
    captured: coverage.filter((item) => item.frame === "captured").length,
    fallback: coverage.filter((item) => item.frame === "fallback").length,
    uncovered: coverage.filter((item) => item.frame === "none").length,
    generative: coverage.filter((item) => item.generative !== null).length,
  }
}
