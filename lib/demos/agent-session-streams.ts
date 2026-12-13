/**
 * Recorded agent sessions for the site's demos. Each one is the JSONL an
 * agent would stream: the page plays it back line by line into the same
 * `useGenerativeUIStream` + `TerminalGenerativeUI` pair a live model feeds.
 */
import { specLine, type SpecStreamStep } from "@/lib/opentui/generative-ui"

export interface AgentSessionStream {
  label: string
  command: string
  steps: SpecStreamStep[]
  /** What the agent streams after the person acts, keyed by "<elementId>:<action>". */
  responses?: Record<string, SpecStreamStep[]>
}

/** About how long TerminalStreamText takes to reveal `text` at the speed the session uses. */
const readTime = (text: string) => (text.match(/\S+/g)?.length ?? 0) * 80 + 250

const step = (after: number, line: string): SpecStreamStep => ({ after, line })

/** The opening every session shares: the root, the person's command and the first status. */
function open(command: string, children: string[], firstStatus: string): SpecStreamStep[] {
  return [
    step(0, specLine.root("session")),
    step(0, specLine.add("session", "Stack", { gap: 3 }, [...children, "status"])),
    step(0, specLine.add("ask", "Message", { text: command })),
    step(350, specLine.add("status", "Status", { label: firstStatus })),
  ]
}

const buttonCode = `export function PrimaryButton({ children, className }: ButtonProps) {
  return (
    <button
      type="button"
      className={cn(
        "inline-flex items-center justify-center rounded-md",
        "px-4 py-2 bg-[var(--terminal-white)]",
        "text-[var(--terminal-bg)]",
        "transition-[opacity,transform]",
        "duration-150 ease-out",
        "hover:opacity-90 active:scale-[0.98]",
        className,
      )}
      {...props}
    >
      {children}
    </button>
  )
}`

const promptCode = `const prompt = \`You are a React component generator.

Generate a TypeScript React component with:
1. A props interface: title (string) and onClick (callback)
2. Tailwind classes, with hover:scale-105 and active:scale-95
3. A default export

Output format:
\\\`\\\`\\\`tsx
// component code
\\\`\\\`\\\`

Example:
interface ButtonProps { title: string; onClick: () => void }
export default function Button({ title, onClick }: ButtonProps) {
  return <button onClick={onClick} className="...">{title}</button>
}\``

const codeIntro = "I'll improve the primary button hover — easing the opacity transition and adding a motion-safe press scale."
const codeFinal = "Done — hover now eases to 90% opacity with a subtle press-in effect."

const code: AgentSessionStream = {
  label: "Code",
  command: "/improve-the-ui",
  steps: [
    ...open("/improve-the-ui", ["ask", "intro", "edit", "final", "next"], "Reading components/ui/button.tsx"),
    step(900, specLine.add("intro", "Text", { text: codeIntro })),
    step(readTime(codeIntro), specLine.set("status", "label", "Editing components/ui/button.tsx")),
    step(600, specLine.add("edit", "EditBlock", { file: "components/ui/button.tsx", startLine: 12, highlightLines: [20, 21, 22], code: buttonCode })),
    step(500, specLine.set("status", "label", "Checking types")),
    step(900, specLine.add("final", "Text", { text: codeFinal })),
    step(readTime(codeFinal), specLine.remove("status")),
    step(
      0,
      specLine.add("next", "Approval", {
        title: "Apply the same pass to the secondary and ghost variants?",
        detail: "Edits 2 more variants in components/ui/button.tsx.",
        confirmLabel: "Apply",
        declineLabel: "Not now",
      }),
    ),
  ],
  responses: {
    "next:approve": [
      step(0, specLine.append("session", "more")),
      step(0, specLine.append("session", "more-done")),
      step(0, specLine.append("session", "status")),
      step(200, specLine.add("status", "Status", { label: "Editing 2 variants" })),
      step(
        700,
        specLine.add("more", "Tasks", {
          tasks: [
            { id: "secondary", label: "secondary variant", status: "running", progress: 40 },
            { id: "ghost", label: "ghost variant", status: "pending" },
          ],
        }),
      ),
      step(700, specLine.set("more", "tasks/0", { id: "secondary", label: "secondary variant", status: "success", duration: "0.7s" })),
      step(0, specLine.set("more", "tasks/1", { id: "ghost", label: "ghost variant", status: "running", progress: 55 })),
      step(700, specLine.set("more", "tasks/1", { id: "ghost", label: "ghost variant", status: "success", duration: "0.7s" })),
      step(300, specLine.add("more-done", "Text", { text: "All three variants now share the same hover and press behaviour.", tone: "success" })),
      step(900, specLine.remove("status")),
    ],
    "next:decline": [
      step(0, specLine.append("session", "more-done")),
      step(200, specLine.add("more-done", "Text", { text: "Left the secondary and ghost variants as they are.", tone: "muted" })),
    ],
  },
}

const emailIntro = "The original email reads too passive. I'll restructure it with a clearer subject line and a direct ask."
const emailFinal = "Rewritten — 127 → 89 words, and the ask is now in the first paragraph."

const email: AgentSessionStream = {
  label: "Email",
  command: "/rewrite-email",
  steps: [
    ...open("/rewrite-email", ["ask", "intro", "draft", "final"], "Reading the draft"),
    step(800, specLine.add("intro", "Text", { text: emailIntro })),
    step(readTime(emailIntro), specLine.set("status", "label", "Rewriting for a direct tone")),
    step(
      800,
      specLine.add("draft", "EmailDraft", {
        from: "you@company.com",
        to: "client@acme.com",
        subject: "Proposal Follow-Up",
        body: "Hi Alex,\n\nThanks for the great call earlier.\n\nAs discussed, I've attached the updated proposal reflecting your feedback on timeline and scope.\n\nKey changes:\n- Phase 1 delivery: Oct 15 → Oct 30\n- Added Q2 maintenance retainer\n- Removed legacy migration scope\n\nLet me know if you'd like to walk through it together.\n\nBest,\nJordan",
      }),
    ),
    step(700, specLine.add("final", "Text", { text: emailFinal })),
    step(readTime(emailFinal), specLine.remove("status")),
  ],
}

const databaseIntro = "The users table needs a timezone column and the preferences JSONB needs a migration path. Here's what would change:"

const migrationRows = [
  { table: "users", action: "ADD COLUMN", status: "pending", rows: 12480, eta: "1.2s" },
  { table: "users", action: "CREATE INDEX", status: "pending", rows: 12480, eta: "0.8s" },
  { table: "preferences", action: "ALTER JSONB", status: "pending", rows: 8920, eta: "2.4s" },
  { table: "audit_log", action: "ADD CONSTRAINT", status: "pending", rows: 0, eta: "0.1s" },
]

const database: AgentSessionStream = {
  label: "Database",
  command: "/migrate-schema",
  steps: [
    ...open("/migrate-schema", ["ask", "intro", "plan", "confirm"], "Reading the schema"),
    step(800, specLine.add("intro", "Text", { text: databaseIntro })),
    step(readTime(databaseIntro), specLine.set("status", "label", "Planning the migration")),
    step(
      700,
      specLine.add("plan", "Table", {
        columns: [
          { key: "table", header: "Table", width: "25%" },
          { key: "action", header: "Action", width: "24%" },
          { key: "status", header: "Status", width: "18%" },
          { key: "rows", header: "Rows", align: "right", width: "15%" },
          { key: "eta", header: "ETA", align: "right", width: "15%" },
        ],
        rows: migrationRows,
      }),
    ),
    step(600, specLine.remove("status")),
    step(
      0,
      specLine.add("confirm", "Approval", {
        title: "Run this migration on production?",
        detail: "4 changes across 3 tables, about 21,400 rows. Takes around 5 seconds.",
        confirmLabel: "Run migration",
        declineLabel: "Cancel",
        tone: "danger",
      }),
    ),
  ],
  responses: {
    "confirm:approve": [
      step(0, specLine.append("session", "result")),
      step(0, specLine.append("session", "status")),
      step(200, specLine.add("status", "Status", { label: "Running the migration" })),
      ...migrationRows.map((row, index) => step(550, specLine.set("plan", `rows/${index}`, { ...row, status: "done" }))),
      step(400, specLine.add("result", "Text", { text: "Migration complete — 1 column added, 1 index created, 1 JSONB migrated, 1 constraint added.", tone: "success" })),
      step(1300, specLine.remove("status")),
    ],
    "confirm:decline": [
      step(0, specLine.append("session", "result")),
      step(200, specLine.add("result", "Text", { text: "Cancelled. Nothing was changed.", tone: "muted" })),
    ],
  },
}

const promptIntro = "The original prompt lacks specificity. I'll add an output format and a worked example to make it more reliable."
const promptFinal = "Done — the prompt now states its output format and includes one example."

const prompt: AgentSessionStream = {
  label: "Prompt",
  command: "/prompt-optimize",
  steps: [
    ...open("/prompt-optimize", ["ask", "intro", "edit", "final"], "Reading prompts/generate-component.ts"),
    step(800, specLine.add("intro", "Text", { text: promptIntro })),
    step(readTime(promptIntro), specLine.set("status", "label", "Adding an output format and an example")),
    step(700, specLine.add("edit", "EditBlock", { file: "prompts/generate-component.ts", startLine: 1, highlightLines: [8, 9, 10, 11, 13, 14, 15, 16, 17], code: promptCode })),
    step(600, specLine.add("final", "Text", { text: promptFinal })),
    step(readTime(promptFinal), specLine.remove("status")),
  ],
}

/** Four jobs with staggered starts; a patch every 200 ms moves the ones that are running. */
function pipelineSteps(): SpecStreamStep[] {
  const jobs = [
    { id: "lint", label: "lint --fix", start: 0, length: 0.8 },
    { id: "typecheck", label: "typecheck", start: 0.4, length: 1.2 },
    { id: "test", label: "test --run", start: 1, length: 1.4 },
    { id: "build", label: "build --prod", start: 1.6, length: 1.8 },
  ]
  const at = (time: number) =>
    jobs.map((job) => {
      const ran = time - job.start
      if (ran < 0) return { id: job.id, label: job.label, status: "pending", duration: "---" }
      if (ran >= job.length) return { id: job.id, label: job.label, status: "success", progress: 100, duration: `${job.length.toFixed(1)}s` }
      return { id: job.id, label: job.label, status: "running", progress: Math.round((ran / job.length) * 100), duration: `${ran.toFixed(1)}s` }
    })

  const steps: SpecStreamStep[] = [step(500, specLine.add("jobs", "Tasks", { tasks: at(0) }))]
  let previous = at(0)
  for (let tick = 1; tick <= 17; tick++) {
    const current = at(tick * 0.2)
    let first = true
    current.forEach((task, index) => {
      if (JSON.stringify(task) === JSON.stringify(previous[index])) return
      steps.push(step(first ? 200 : 0, specLine.set("jobs", `tasks/${index}`, task)))
      first = false
    })
    if (first) steps.push(step(200, specLine.set("status", "label", "Running 4 jobs in parallel")))
    previous = current
  }
  return steps
}

const parallelIntro = "Running the CI pipeline. Lint, typecheck, test and build run at the same time where they can."

const parallel: AgentSessionStream = {
  label: "Parallel",
  command: "/run-pipeline",
  steps: [
    ...open("/run-pipeline", ["ask", "intro", "jobs", "final"], "Starting the pipeline"),
    step(600, specLine.add("intro", "Text", { text: parallelIntro })),
    step(readTime(parallelIntro) - 400, specLine.set("status", "label", "Running 4 jobs in parallel")),
    ...pipelineSteps(),
    step(300, specLine.add("final", "Text", { text: "Pipeline complete — 4 of 4 jobs passed in 3.4s.", tone: "success" })),
    step(1100, specLine.remove("status")),
  ],
}

export const agentSessionStreams = { code, email, database, prompt, parallel } satisfies Record<string, AgentSessionStream>

export type AgentSessionUseCase = keyof typeof agentSessionStreams
