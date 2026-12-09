import { afterEach, describe, expect, it, vi } from "vitest"
import nextConfig from "../../next.config.mjs"

type Redirect = { source: string; destination: string; permanent: boolean }

async function registryRedirects() {
  const all = (await nextConfig.redirects!()) as Redirect[]
  return all.filter((rule) => rule.source.startsWith("/r/") || rule.source.startsWith("/registry/"))
}

// The custom segment pattern from the rule, as a whole-segment regex.
function fileMatcher(source: string) {
  const pattern = source.match(/:file\((.*)\)$/)![1]
  return new RegExp(`^${pattern}$`)
}

afterEach(() => vi.unstubAllEnvs())

describe("registry files served from GitHub via jsDelivr", () => {
  it("redirects /r and /registry to the deployed commit", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "0123abc")
    vi.stubEnv("VERCEL_GIT_PROVIDER", "github")
    vi.stubEnv("VERCEL_GIT_REPO_OWNER", "canadian-ai")
    vi.stubEnv("VERCEL_GIT_REPO_SLUG", "shadcn-opentui")
    const rules = await registryRedirects()
    expect(rules.map((rule) => rule.source.split("/:")[0])).toEqual(["/r", "/registry"])
    for (const rule of rules) {
      expect(rule.destination).toBe("https://cdn.jsdelivr.net/gh/canadian-ai/shadcn-opentui@0123abc/public/registry/:file")
      // Temporary: the target changes with every deploy.
      expect(rule.permanent).toBe(false)
    }
  })

  it("only matches plain registry file names", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "0123abc")
    const [rule] = await registryRedirects()
    const matches = fileMatcher(rule.source)
    expect(matches.test("terminal.json")).toBe(true)
    expect(matches.test("cli-ink-adapter.json")).toBe(true)
    for (const name of ["..json", ".env.json", "terminal.js", "a/b.json", "%2e%2e.json", "x.json?y", ""]) {
      expect(matches.test(name), name).toBe(false)
    }
  })

  it("serves files from the site when there's no commit, it's switched off or not on GitHub", async () => {
    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "")
    expect(await registryRedirects()).toEqual([])

    vi.stubEnv("VERCEL_GIT_COMMIT_SHA", "0123abc")
    vi.stubEnv("REGISTRY_CDN", "off")
    expect(await registryRedirects()).toEqual([])

    vi.stubEnv("REGISTRY_CDN", "")
    vi.stubEnv("VERCEL_GIT_PROVIDER", "gitlab")
    expect(await registryRedirects()).toEqual([])
  })

  it("keeps the old-host redirects", async () => {
    const all = (await nextConfig.redirects!()) as Array<Redirect & { has?: Array<{ value: string }> }>
    expect(all.filter((rule) => rule.has?.[0]?.value === "opentui.vercel.app")).toHaveLength(1)
  })
})
