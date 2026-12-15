// Registry JSON is open source and already on GitHub, so installs are served
// by jsDelivr's free CDN instead of a Vercel function. The URL is pinned to
// the commit being deployed: files are immutable, cached forever and always
// match the site. Set REGISTRY_CDN=off and redeploy to serve them from here.
const REGISTRY_FILE = ":file([A-Za-z0-9][A-Za-z0-9._-]*\\.json)"

function registryCdnBase() {
  const sha = process.env.VERCEL_GIT_COMMIT_SHA
  if (!sha || process.env.REGISTRY_CDN === "off") return null
  if (process.env.VERCEL_GIT_PROVIDER && process.env.VERCEL_GIT_PROVIDER !== "github") return null
  const owner = process.env.VERCEL_GIT_REPO_OWNER || "canadian-ai"
  const slug = process.env.VERCEL_GIT_REPO_SLUG || "shadcn-opentui"
  return `https://cdn.jsdelivr.net/gh/${owner}/${slug}@${sha}/public/registry`
}

/** @type {import('next').NextConfig} */
const nextConfig = {
  // Lint fails the required "test" check instead (bun run lint).
  eslint: {
    ignoreDuringBuilds: true,
  },
  // Type errors fail the "test" check that main requires (bun run typecheck).
  // Builds skip them because the ANTLR parser the DSL code imports is
  // generated in CI and not committed.
  typescript: {
    ignoreBuildErrors: true,
  },
  images: {
    unoptimized: true,
  },
  // The site moved to opentui.canadian-ai.app. Old hosts redirect with the
  // path and query kept, so existing links and components.json registry URLs
  // keep working. 308 keeps the request method.
  async redirects() {
    const hosts = ["opentui.vercel.app", "v0-terminal-shadcn-component.vercel.app"].map((host) => ({
      source: "/:path*",
      has: [{ type: "host", value: host }],
      destination: "https://opentui.canadian-ai.app/:path*",
      permanent: true,
    }))
    const cdn = registryCdnBase()
    // 307, not 308: the target changes with every deploy, so clients must
    // not remember it. Anything that doesn't look like a registry file
    // falls through to app/r, which validates it.
    const registry = cdn
      ? ["/r", "/registry"].map((prefix) => ({
          source: `${prefix}/${REGISTRY_FILE}`,
          destination: `${cdn}/:file`,
          permanent: false,
        }))
      : []
    return [...hosts, ...registry]
  },
  async headers() {
    return [
      {
        source: "/r/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET" },
        ],
      },
      {
        source: "/registry/:path*",
        headers: [
          { key: "Access-Control-Allow-Origin", value: "*" },
          { key: "Access-Control-Allow-Methods", value: "GET" },
        ],
      },
    ]
  },
}

export default nextConfig
