import { describe, expect, it } from "vitest"

import {
  getOpenTUIBrowserCapability,
  getOpenTUIInstallCommand,
  OPENTUI_PACKAGE_NAMES,
  OPENTUI_VERIFIED_VERSION,
} from "@/lib/opentui/browser-runtime"

describe("browser OpenTUI capability", () => {
  it("documents the installed OpenTUI package boundary", () => {
    const capability = getOpenTUIBrowserCapability()

    expect(capability.packages).toEqual(OPENTUI_PACKAGE_NAMES)
    expect(capability.renderer).toBe("shadcn-web")
    expect(capability.shadcnCompatible).toBe(true)
    expect(capability.browserRuntimeAvailable).toBe(false)
    expect(capability.frameCaptureAvailable).toBe(true)
    expect(capability.verifiedVersion).toBe(OPENTUI_VERIFIED_VERSION)
  })

  it("verifies the same OpenTUI version the project depends on", async () => {
    const { default: packageJson } = await import("../../package.json")
    for (const name of OPENTUI_PACKAGE_NAMES) {
      expect(packageJson.dependencies[name]).toBe(`^${OPENTUI_VERIFIED_VERSION}`)
    }
  })

  it("provides a single install command for automation", () => {
    expect(getOpenTUIInstallCommand()).toBe("bun add @opentui/core@^0.9.15 @opentui/react@^0.9.15")
  })
})
