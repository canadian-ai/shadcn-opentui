export const OPENTUI_PACKAGE_NAMES = ["@opentui/core", "@opentui/react"] as const

/** The OpenTUI release the render check and frame capture are verified against. */
export const OPENTUI_VERIFIED_VERSION = "0.9.17"

export type OpenTUIBrowserRenderer = "shadcn-web" | "future-zig-wasm"

export interface OpenTUIBrowserCapability {
  renderer: OpenTUIBrowserRenderer
  /** Whether official OpenTUI can render inside a browser. It can't yet: it loads a native library per platform. */
  browserRuntimeAvailable: boolean
  /** Whether frames rendered by real OpenTUI (in Bun, a server or CI) can be drawn in the browser with TerminalFrame. */
  frameCaptureAvailable: boolean
  verifiedVersion: string
  packages: readonly string[]
  shadcnCompatible: boolean
  reason: string
  recommendation: string
}

export function getOpenTUIBrowserCapability(): OpenTUIBrowserCapability {
  return {
    renderer: "shadcn-web",
    browserRuntimeAvailable: false,
    frameCaptureAvailable: true,
    verifiedVersion: OPENTUI_VERIFIED_VERSION,
    packages: OPENTUI_PACKAGE_NAMES,
    shadcnCompatible: true,
    reason: `Shadcn OpenTUI is an independent project, not the official OpenTUI. OpenTUI ${OPENTUI_VERIFIED_VERSION} still has no browser build: it loads a native Zig library through Bun or Node 26.4+, so the stable path stays inspectable shadcn/React code.`,
    recommendation:
      "Use the registry components in the browser. To show real OpenTUI output, render it headlessly with createTestRenderer in Bun or CI, serialize captureSpans() and draw it with TerminalFrame: plain DOM, server-rendered, no emulator. Generated sessions draw in both: one spec stream feeds TerminalGenerativeUI in the browser and OpenTUIGenerativeUI in a terminal. The Zig/WASM packages stay parked research.",
  }
}

export function getOpenTUIInstallCommand(): string {
  return `bun add @opentui/core@^${OPENTUI_VERIFIED_VERSION} @opentui/react@^${OPENTUI_VERIFIED_VERSION}`
}
