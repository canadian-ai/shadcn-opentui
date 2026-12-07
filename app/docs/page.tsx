import { Terminal, BookOpen, Code, Zap, ArrowRight, Github, ExternalLink, CircleDot } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import Link from "next/link"
import { Terminal as TerminalComponent } from "@/components/ui/terminal"
import { OpenTUIRuntimeStatusCard } from "@/components/opentui/runtime-status-card"

const OPENTUI_SOURCE_REPOSITORY = "https://github.com/tyrellshawn/opentui"
const SHADCN_OPENTUI_REPOSITORY = "https://github.com/canadian-ai/shadcn-opentui"
const SHADCN_OPENTUI_ISSUES = `${SHADCN_OPENTUI_REPOSITORY}/issues`

export default function DocsPage() {
  return (
    <div className="space-y-8">
      {/* Hero Section */}
      <div className="space-y-4">
        <div className="flex items-center gap-2">
          <Terminal className="h-8 w-8 text-green-500" />
          <h1 className="text-4xl font-bold tracking-tight">Shadcn OpenTUI</h1>
          <Badge variant="secondary" className="ml-2">
            v1.0.0
          </Badge>
        </div>
        <p className="text-xl text-muted-foreground max-w-2xl">
          An independent shadcn/ui project for bringing OpenTUI-style terminal applications to the web with familiar
          React patterns, complete command handling, and customizable styling.
        </p>
        <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4 text-sm text-muted-foreground">
          <div className="mb-2 font-semibold text-emerald-300">Who this is for</div>
          <p>
            This library is for <span className="font-medium text-foreground">React and Next.js teams</span> who want
            a browser-rendered terminal UI that fits shadcn patterns. It is not the native OpenTUI runtime.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3 pt-4">
          <Button asChild>
            <Link href="/docs/installation">
              Get Started
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={OPENTUI_SOURCE_REPOSITORY} target="_blank" rel="noreferrer">
              <Github className="mr-2 h-4 w-4" />
              OpenTUI GitHub
              <ExternalLink className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button variant="outline" asChild>
            <Link href={SHADCN_OPENTUI_REPOSITORY} target="_blank" rel="noreferrer">
              <Github className="mr-2 h-4 w-4" />
              Shadcn OpenTUI repo
              <ExternalLink className="ml-2 h-4 w-4" />
            </Link>
          </Button>
          <Button variant="ghost" asChild>
            <Link href={SHADCN_OPENTUI_ISSUES} target="_blank" rel="noreferrer">
              <CircleDot className="mr-2 h-4 w-4" />
              Issues & requests
            </Link>
          </Button>
        </div>
        <OpenTUIRuntimeStatusCard />
      </div>

      {/* Interactive Demo */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Terminal className="h-5 w-5" />
            Interactive Terminal Demo
          </CardTitle>
          <CardDescription>
            Try out the shadcn terminal component right here. Type commands like 'help', 'clear', or 'info'.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <TerminalComponent
            variant="default"
            defaultTheme="github-light"
            className="h-64"
            welcomeMessage={["Welcome to Shadcn OpenTUI Terminal!", "Type 'help' to see available commands.", ""]}
          />
        </CardContent>
      </Card>

      {/* Feature Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <BookOpen className="h-5 w-5 text-blue-500" />
              Shadcn Compatible
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Built with shadcn/ui components and design system. Integrates seamlessly with your existing shadcn
              projects and follows the same patterns.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Code className="h-5 w-5 text-green-500" />
              Rich Terminal Features
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Command history, tab completion, keyboard shortcuts, custom commands, and interactive UI modes. Everything
              you need for a professional terminal experience.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Zap className="h-5 w-5 text-yellow-500" />
              Easy Installation
            </CardTitle>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Install with a single shadcn command. No complex setup or configuration required. Works out of the box
              with TypeScript support.
            </p>
          </CardContent>
        </Card>
      </div>

      {/* Quick Start Preview */}
      <Card>
        <CardHeader>
          <CardTitle>Quick Start</CardTitle>
          <CardDescription>Get up and running with the shadcn terminal component in seconds.</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="bg-muted rounded-lg p-4">
            <code className="text-sm">
              {`# Install the terminal component
npx shadcn@latest add https://opentui.canadian-ai.app/r/terminal.json`}
            </code>
          </div>
          <div className="bg-muted rounded-lg p-4">
            <code className="text-sm">
{`import { Terminal } from "@/components/ui/terminal"

function App() {
  const commands = {
    hello: {
      name: "hello",
      description: "Say hello",
      handler: (_args, context) => {
        context?.addLine?.("Hello, World!", "success")
      },
    },
  }

  return (
    <Terminal
      welcomeMessage={["Welcome to my app!"]}
      commands={commands}
    />
  )
}`}
            </code>
          </div>
          <Button asChild variant="outline">
            <Link href="/docs/quick-start">
              View Full Quick Start Guide
              <ArrowRight className="ml-2 h-4 w-4" />
            </Link>
          </Button>
        </CardContent>
      </Card>

      {/* Navigation Links */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-8">
        <Card className="hover:shadow-md transition-shadow">
          <CardHeader>
            <CardTitle className="text-lg">Installation Guide</CardTitle>
            <CardDescription>Step-by-step setup instructions for Shadcn OpenTUI</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" className="p-0 h-auto">
              <Link href="/docs/installation" className="flex items-center gap-2">
                Learn more
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow">
          <CardHeader>
            <CardTitle className="text-lg">Interactive Examples</CardTitle>
            <CardDescription>See real demos before you implement anything in your app</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" className="p-0 h-auto">
              <Link href="/docs/components/examples" className="flex items-center gap-2">
                Browse examples
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>

        <Card className="hover:shadow-md transition-shadow border-amber-500/20 bg-amber-500/5">
          <CardHeader>
            <CardTitle className="text-lg">OpenTUI-to-shadcn Codegen</CardTitle>
            <CardDescription>Parser and generator work for turning real OpenTUI apps into shadcn web code</CardDescription>
          </CardHeader>
          <CardContent>
            <Button asChild variant="ghost" className="p-0 h-auto">
              <Link href="/docs/examples/hunk" className="flex items-center gap-2">
                View Hunk example
                <ArrowRight className="h-4 w-4" />
              </Link>
            </Button>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
