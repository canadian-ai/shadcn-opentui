export type CommandHandler = {
  name: string
  description: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public type; narrowing it would break existing callers
  handler: (args: string[], context?: any) => Promise<void> | void
  category?: "system" | "ui" | "data" | "custom"
  requiresUI?: boolean
}
