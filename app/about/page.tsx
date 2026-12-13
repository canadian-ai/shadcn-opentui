import type { Metadata } from "next"
import Link from "next/link"
import { ArrowRight, Github, Terminal as TerminalIcon } from "lucide-react"
import { OpenTUIRuntimeStatusCard } from "@/components/opentui/runtime-status-card"
import { OPENTUI_VERIFIED_VERSION } from "@/lib/opentui/browser-runtime"
import { OPENTUI_ELEMENT_COVERAGE, summarizeOpenTUICoverage, type FrameCoverage } from "@/lib/opentui/compat"

export const metadata: Metadata = {
  title: "About",
  description:
    "What Shadcn OpenTUI is, how it relates to the official OpenTUI project, which OpenTUI release it is verified against, and how each OpenTUI element is covered.",
  alternates: { canonical: "/about" },
}

const frameLabel: Record<FrameCoverage, string> = {
  captured: "Captured",
  fallback: "Partly",
  none: "No",
}

const frameClass: Record<FrameCoverage, string> = {
  captured: "text-emerald-400",
  fallback: "text-amber-400",
  none: "text-muted-foreground",
}

export default function AboutPage() {
  const summary = summarizeOpenTUICoverage()

  return (
    <div className="min-h-screen">
      <nav className="border-b border-primary/10 bg-background/80 backdrop-blur-xl">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between px-6">
          <Link href="/" className="flex items-center gap-2">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg border border-primary/30 bg-primary/20">
              <TerminalIcon className="h-4 w-4 text-primary" />
            </div>
            <span className="text-lg font-semibold text-primary">Shadcn OpenTUI</span>
          </Link>
          <div className="flex items-center gap-6 text-sm">
            <Link href="/docs" className="text-muted-foreground transition-colors hover:text-primary">
              Docs
            </Link>
            <Link href="/docs/generative-ui" className="text-muted-foreground transition-colors hover:text-primary">
              Generative UI
            </Link>
            <Link href="/about" aria-current="page" className="text-primary">
              About
            </Link>
            <Link
              href="https://github.com/canadian-ai/shadcn-opentui"
              target="_blank"
              rel="noreferrer"
              aria-label="Open Shadcn OpenTUI on GitHub"
              className="text-muted-foreground transition-colors hover:text-primary"
            >
              <Github className="h-4 w-4" />
            </Link>
          </div>
        </div>
      </nav>

      <main className="mx-auto max-w-5xl space-y-12 px-6 py-14">
        <header className="space-y-4">
          <h1 className="text-4xl font-bold tracking-tight">About Shadcn OpenTUI</h1>
          <p className="max-w-3xl text-lg text-muted-foreground">
            Terminal components for React apps in the browser: agent consoles, in-app terminals, deploy and debug
            surfaces. You install them as source through a shadcn registry, so the code is yours to read and change.
            It is open source from Canadian AI, built in Montréal.
          </p>
        </header>

        <section aria-labelledby="strategy" className="space-y-4">
          <h2 id="strategy" className="sr-only">
            Strategy
          </h2>
          <OpenTUIRuntimeStatusCard />
        </section>

        <section aria-labelledby="compatibility" className="space-y-4">
          <h2 id="compatibility" className="text-2xl font-semibold">
            OpenTUI {OPENTUI_VERIFIED_VERSION} compatibility
          </h2>
          <p className="max-w-3xl text-muted-foreground">
            Every element of OpenTUI&apos;s React API is rendered with the real renderer in CI and checked against this
            table. Of {summary.total} elements, {summary.captured} draw in the browser from a captured frame,{" "}
            {summary.fallback} draw with a limit, and {summary.uncovered} can&apos;t be captured. {summary.generative}{" "}
            have a component an agent can generate, drawn in the browser and in a real terminal from the same stream.
          </p>
          <div className="overflow-x-auto rounded-xl border border-border">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-border text-left text-muted-foreground">
                  <th className="px-4 py-2 font-medium">OpenTUI element</th>
                  <th className="px-4 py-2 font-medium">For</th>
                  <th className="px-4 py-2 font-medium">Captured frame</th>
                  <th className="px-4 py-2 font-medium">Generative UI</th>
                </tr>
              </thead>
              <tbody>
                {OPENTUI_ELEMENT_COVERAGE.map((item) => (
                  <tr key={item.element} className="border-b border-border align-top last:border-0">
                    <td className="px-4 py-2 font-mono text-emerald-400">&lt;{item.element}&gt;</td>
                    <td className="px-4 py-2">
                      {item.purpose}
                      {item.note && <div className="mt-0.5 text-xs text-muted-foreground">{item.note}</div>}
                    </td>
                    <td className={`px-4 py-2 ${frameClass[item.frame]}`}>{frameLabel[item.frame]}</td>
                    <td className="px-4 py-2 font-mono text-xs">{item.generative ?? <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="flex flex-wrap gap-3 text-sm">
            <Link href="/docs/opentui-frames" className="inline-flex items-center gap-1 text-primary hover:underline">
              Real OpenTUI frames <ArrowRight className="h-3.5 w-3.5" />
            </Link>
            <Link href="/docs/generative-ui" className="inline-flex items-center gap-1 text-primary hover:underline">
              Generative UI <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>
        </section>

        <section aria-labelledby="project" className="space-y-3">
          <h2 id="project" className="text-2xl font-semibold">
            The project
          </h2>
          <ul className="max-w-3xl list-disc space-y-2 pl-5 text-muted-foreground">
            <li>
              Independent. It is not the official OpenTUI, which is a native terminal UI library at{" "}
              <a href="https://opentui.com" target="_blank" rel="noreferrer" className="text-primary hover:underline">
                opentui.com
              </a>
              .
            </li>
            <li>
              MIT licensed. Source and issues are at{" "}
              <a
                href="https://github.com/canadian-ai/shadcn-opentui"
                target="_blank"
                rel="noreferrer"
                className="text-primary hover:underline"
              >
                github.com/canadian-ai/shadcn-opentui
              </a>
              .
            </li>
            <li>
              Made by{" "}
              <a href="https://canadian-ai.ca" target="_blank" rel="noopener noreferrer" className="text-primary hover:underline">
                Canadian AI
              </a>
              .
            </li>
          </ul>
        </section>
      </main>
    </div>
  )
}
