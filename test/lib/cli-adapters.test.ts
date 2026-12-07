import { describe, expect, it } from "vitest"

// Imported through the adapters entry point, as the `cli-adapters` registry
// item ships it. A module that exports the same name twice fails to load here.
import { compareVersions, parseVersion, satisfiesRange, versionNegotiator } from "@/lib/opentui/plugins/cli/adapters"

describe("CLI adapter version helpers", () => {
  it("parses semantic versions", () => {
    expect(parseVersion("v6.6.0")).toMatchObject({ major: 6, minor: 6, patch: 0 })
    expect(parseVersion("4.0.0-beta.1").prerelease).toBe("beta.1")
    expect(() => parseVersion("six")).toThrow("Invalid version format")
  })

  it("compares versions", () => {
    expect(compareVersions(parseVersion("6.6.0"), parseVersion("6.10.0"))).toBe(-1)
    expect(compareVersions(parseVersion("6.6.0"), parseVersion("6.6.0"))).toBe(0)
  })

  it("checks version ranges", () => {
    expect(satisfiesRange("6.6.1", "^6.6.0")).toBe(true)
    expect(satisfiesRange("7.0.0", "^6.6.0")).toBe(false)
  })

  it("exports the shared negotiator", () => {
    expect(typeof versionNegotiator.getRegisteredVersions).toBe("function")
  })
})
