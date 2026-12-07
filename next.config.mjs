/** @type {import('next').NextConfig} */
const nextConfig = {
  eslint: {
    ignoreDuringBuilds: true,
  },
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
    return ["opentui.vercel.app", "v0-terminal-shadcn-component.vercel.app"].map((host) => ({
      source: "/:path*",
      has: [{ type: "host", value: host }],
      destination: "https://opentui.canadian-ai.app/:path*",
      permanent: true,
    }))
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
