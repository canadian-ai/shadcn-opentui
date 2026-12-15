"use client"

import React, { useState, useRef, useCallback, useContext, createContext, useEffect, useLayoutEffect, useMemo } from "react"
import { Input } from "@ui-sdk/react/input"
import { cn } from "@/lib/utils"
import type { CommandHandler } from "@/lib/types" // Declare or import CommandHandler
import { useOptionalTerminalTheme, getThemeCSS, prebuiltThemes, type ThemeConfig } from "@/lib/opentui/themes"
import { renderAsciiBanner, renderTable, sampleTerminalTableData } from "@/lib/opentui/renderers"
import { TerminalThemeSelector } from "@/components/ui/terminal-theme-selector"

interface TerminalLine {
  id: string
  type: "input" | "output" | "error" | "success"
  content: string
  timestamp: Date
}

interface TerminalCommand {
  name: string
  description: string
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public type; narrowing it would break existing callers
  handler: (args: string[], context?: any) => Promise<void> | void
  category?: "system" | "ui" | "data" | "custom"
  requiresUI?: boolean
}

/**
 * Drives a Terminal from code, such as an agent bridge or a test, through the
 * same path as a typed command. Pass a ref as `controllerRef`.
 */
interface TerminalController {
  /** Runs a command as if it was typed and submitted. Resolves when it finishes. Throws while another command runs. */
  run: (command: string) => Promise<void>
  /** Clears the output. */
  clear: () => void
  /** Writes a line to the output. */
  print: (content: string, type?: TerminalLine["type"]) => void
  /** The current output lines, including lines written by the command that just finished. */
  getLines: () => TerminalLine[]
  /** Whether a command is running. */
  isBusy: () => boolean
}

interface TerminalProps extends React.HTMLAttributes<HTMLDivElement> {
  prompt?: string
  /** Receives a TerminalController for running commands from code. */
  controllerRef?: React.Ref<TerminalController>
  /** Called with the output lines whenever they change. */
  onLinesChange?: (lines: TerminalLine[]) => void
  welcomeMessage?: string[]
  commands?: Record<string, CommandHandler>
  onCommand?: (command: string, args: string[]) => Promise<void> | void
  maxLines?: number
  showTimestamp?: boolean
  variant?: "default" | "compact" | "minimal"
  autoScroll?: boolean
  smoothScroll?: boolean
  theme?: Record<string, string>
  defaultTheme?: string
  themes?: ThemeConfig[]
}

interface TerminalUIComponent {
  id: string
  type: "form" | "menu" | "slider" | "progress" | "table" | "chart"
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public type; narrowing it would break existing callers
  props: Record<string, any>
  active: boolean
}

type TerminalLineInput = string | { content: string; type?: TerminalLine["type"] }

type TerminalThemeContextValue = {
  theme: ThemeConfig
  setTheme: (name: string) => void
  themes: ThemeConfig[]
}

interface TerminalState {
  mode: "command" | "ui" | "form"
  activeComponent?: TerminalUIComponent
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public type; narrowing it would break existing callers
  formData: Record<string, any>
  menuSelection: number
}

interface CommandCompletion {
  name: string
  description: string
  category?: TerminalCommand["category"]
}

  interface OpenTUIContext {
    state: TerminalState
    setState: React.Dispatch<React.SetStateAction<TerminalState>>
    addUIComponent: (component: TerminalUIComponent) => void
    removeUIComponent: (id: string) => void
    // eslint-disable-next-line @typescript-eslint/no-explicit-any -- public type; narrowing it would break existing callers
    updateFormData: (key: string, value: any) => void
    addLine: (content: string, type?: TerminalLine["type"]) => void
    addLines: (lines: TerminalLineInput[]) => void
    clearLines: () => void
    updateLastLine: (content: string, type?: TerminalLine["type"]) => void
  }

const OpenTUIContext = createContext<OpenTUIContext | null>(null)

export const useOpenTUI = () => {
  const context = useContext(OpenTUIContext)
  if (!context) {
    throw new Error("useOpenTUI must be used within an OpenTUI provider")
  }
  return context
}

const getInputParts = (value: string) => {
  const trimmedStart = value.trimStart()
  const leadingWhitespaceLength = value.length - trimmedStart.length
  const firstSpaceIndex = trimmedStart.indexOf(" ")

  if (firstSpaceIndex === -1) {
    return {
      leadingWhitespaceLength,
      commandPart: trimmedStart,
      argsPart: "",
    }
  }

  return {
    leadingWhitespaceLength,
    commandPart: trimmedStart.slice(0, firstSpaceIndex),
    argsPart: trimmedStart.slice(firstSpaceIndex),
  }
}

const createBuiltInCommands = (
  addLine: (content: string, type?: TerminalLine["type"]) => void,
  clearLines: () => void,
  updateLastLine: (content: string, type?: TerminalLine["type"]) => void,
  commandHistory: string[],
  opentuiContext?: OpenTUIContext,
  themeCtx?: TerminalThemeContextValue | null,
  openThemeSelector?: () => void,
  storeOriginalTheme?: () => string | null,
): TerminalCommand[] => [
  {
    name: "clear",
    description: "Clear the terminal screen",
    handler: () => clearLines(),
  },
  {
    name: "help",
    description: "Show available commands",
    handler: () => {
      addLine("Available commands:", "success")
      addLine("  clear      - Clear the terminal screen")
      addLine("  help       - Show this help message")
      addLine("  history    - Show command history")
      addLine("  date       - Show current date and time")
      addLine("  opentui    - Show OpenTUI information")
      addLine("  ui         - Enter UI mode for interactive components")
      addLine("  form       - Create an interactive form")
      addLine("  menu       - Create an interactive menu")
      addLine("  theme      - Preview and select terminal themes")
      addLine("  progress   - Show a progress bar")
      addLine("  ascii      - Generate ASCII art")
      addLine("  table      - Display data in table format")
    },
  },
  {
    name: "history",
    description: "Show command history",
    handler: () => {
      if (commandHistory.length === 0) {
        addLine("No commands in history")
        return
      }
      addLine("Command history:", "success")
      commandHistory.forEach((cmd, index) => {
        addLine(`  ${(index + 1).toString().padStart(3)} ${cmd}`)
      })
    },
  },
  {
    name: "date",
    description: "Show current date and time",
    handler: () => {
      addLine(new Date().toLocaleString(), "success")
    },
  },
  {
    name: "opentui",
    description: "Show OpenTUI information",
    category: "system",
    handler: () => {
      addLine("🚀 OpenTUI Terminal Component", "success")
      addLine("Built with React and shadcn/ui")
      addLine("GitHub: https://github.com/anomalyco/opentui")
      addLine("Type 'help' for available commands")
    },
  },
  {
    name: "theme",
    description: "Preview and select terminal themes",
    category: "ui",
    handler: (args) => {
      if (!themeCtx) {
        addLine("Theme selection unavailable", "error")
        return
      }

      const themeName = args[0]
      if (themeName) {
        const found = themeCtx.themes.find((t) => t.name === themeName)
        if (!found) {
          addLine(`Theme not found: ${themeName}`, "error")
          addLine("Run 'theme' to open the theme selector.")
          return
        }

        themeCtx.setTheme(found.name)
        addLine(`Theme changed to: ${found.displayName}`, "success")
        return
      }

      storeOriginalTheme?.()
      openThemeSelector?.()
    },
  },
  {
    name: "ui",
    description: "Enter UI mode for interactive components",
    category: "ui",
    requiresUI: true,
    handler: (args) => {
      if (!opentuiContext) {
        addLine("OpenTUI context not available", "error")
        return
      }

      const [componentType] = args
      if (!componentType) {
        addLine("Available UI components: form, menu, slider, progress", "success")
        addLine("Usage: ui <component-type>")
        return
      }

      opentuiContext.setState((prev) => ({
        ...prev,
        mode: "ui",
        activeComponent: {
          id: `ui-${Date.now()}`,
          type: componentType as TerminalUIComponent["type"],
          props: {},
          active: true,
        },
      }))

      addLine(`Entering ${componentType} UI mode...`, "success")
      addLine("Press ESC to return to command mode")
    },
  },
  {
    name: "form",
    description: "Create an interactive form",
    category: "ui",
    requiresUI: true,
    handler: (args) => {
      if (!opentuiContext) {
        addLine("OpenTUI context not available", "error")
        return
      }

      const formFields = args.length > 0 ? args : ["name", "email"]

      opentuiContext.setState((prev) => ({
        ...prev,
        mode: "form",
        activeComponent: {
          id: `form-${Date.now()}`,
          type: "form",
          props: { fields: formFields },
          active: true,
        },
      }))

      addLine(`Creating form with fields: ${formFields.join(", ")}`, "success")
      addLine("Use TAB to navigate, ENTER to submit, ESC to cancel")
    },
  },
  {
    name: "menu",
    description: "Create an interactive menu",
    category: "ui",
    requiresUI: true,
    handler: (args) => {
      if (!opentuiContext) {
        addLine("OpenTUI context not available", "error")
        return
      }

      const menuItems = args.length > 0 ? args : ["Option 1", "Option 2", "Option 3"]

      opentuiContext.setState((prev) => ({
        ...prev,
        mode: "ui",
        activeComponent: {
          id: `menu-${Date.now()}`,
          type: "menu",
          props: { items: menuItems },
          active: true,
        },
        menuSelection: 0,
      }))

      addLine(`Creating menu with options: ${menuItems.join(", ")}`, "success")
      addLine("Use ↑↓ arrows to navigate, ENTER to select, ESC to cancel")
    },
  },
  {
    name: "progress",
    description: "Show a progress bar",
    category: "ui",
    handler: async (args) => {
      const duration = Number.parseInt(args[0]) || 3000
      const steps = 20
      const stepDuration = duration / steps

      addLine("Starting progress...")

      // Add the initial progress line
      addLine(`Progress: [░░░░░░░░░░░░░░░░░░░░] 0%`)

      for (let i = 1; i <= steps; i++) {
        const percent = Math.round((i / steps) * 100)
        const filled = "█".repeat(i)
        const empty = "░".repeat(steps - i)
        const bar = `[${filled}${empty}] ${percent}%`

        // Always update the last line - never add a new one
        updateLastLine(`Progress: ${bar}`)

        if (i < steps) {
          await new Promise((resolve) => setTimeout(resolve, stepDuration))
        }
      }

      addLine("Progress complete!", "success")
    },
  },
  {
    name: "ascii",
    description: "Generate ASCII art",
    category: "ui",
    handler: (args) => {
      const text = args.join(" ") || "OpenTUI"
      addLine("Generating ASCII art...", "success")
      renderAsciiBanner(text).forEach((line) => addLine(line, "success"))
    },
  },
  {
    name: "table",
    description: "Display data in table format",
    category: "data",
    handler: () => {
      addLine("Sample Data Table:", "success")
      renderTable(sampleTerminalTableData).forEach((line) => addLine(line, "output"))
    },
  },
]

function parseCSSVars(css: string): Record<string, string> {
  const vars: Record<string, string> = {}
  for (const line of css.split("\n")) {
    const trimmed = line.trim()
    if (!trimmed || !trimmed.endsWith(";")) continue
    const colonIdx = trimmed.indexOf(":")
    if (colonIdx === -1) continue
    const key = trimmed.slice(0, colonIdx).trim()
    const value = trimmed.slice(colonIdx + 1, -1).trim()
    vars[key] = value
  }
  return vars
}

function getMenuItemLabel(item: unknown): string {
  if (typeof item === "string") return item
  if (item && typeof item === "object") {
    const maybeLabel = (item as { label?: unknown; name?: unknown; value?: unknown }).label
    if (typeof maybeLabel === "string") return maybeLabel
    const maybeName = (item as { name?: unknown }).name
    if (typeof maybeName === "string") return maybeName
    const maybeValue = (item as { value?: unknown }).value
    if (typeof maybeValue === "string") return maybeValue
  }
  return String(item)
}

const Terminal = React.forwardRef<HTMLDivElement, TerminalProps>(
  (
    {
      className,
      prompt = "$",
      welcomeMessage = ["Welcome to OpenTUI Terminal", 'Type "help" to see available commands'],
      commands = {},
      onCommand,
      maxLines = 1000,
      showTimestamp = false,
      variant = "default",
      autoScroll = true,
      smoothScroll = true,
      theme,
      style,
      defaultTheme,
      themes,
      controllerRef,
      onLinesChange,
      ...props
    },
    ref,
  ) => {
    const [lines, setLines] = useState<TerminalLine[]>(() =>
      welcomeMessage.map((msg, i) => ({
        id: `welcome-${i}`,
        type: "output" as const,
        content: msg,
        timestamp: new Date(),
      })),
    )
    // Mirrors `lines` without waiting for a render, so a controller can read
    // the output of a command as soon as it finishes. Every change goes
    // through commitLines.
    const linesRef = useRef(lines)
    const onLinesChangeRef = useRef(onLinesChange)
    onLinesChangeRef.current = onLinesChange
    const commitLines = useCallback((update: (prev: TerminalLine[]) => TerminalLine[]) => {
      const next = update(linesRef.current)
      if (next === linesRef.current) return
      linesRef.current = next
      setLines(next)
      onLinesChangeRef.current?.(next)
    }, [])
    const welcomeMessageSignature = welcomeMessage.join("\u0000")

    useEffect(() => {
      commitLines((prev) => {
        const nonWelcomeLines = prev.filter((line) => !line.id.startsWith("welcome-"))
        const nextWelcomeLines = welcomeMessage.map((msg, i) => ({
          id: `welcome-${i}`,
          type: "output" as const,
          content: msg,
          timestamp: new Date(),
        }))
        return [...nextWelcomeLines, ...nonWelcomeLines].slice(-maxLines)
      })
      // welcomeMessageSignature stands in for welcomeMessage, so a new array with the same lines doesn't reset them.
      // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [welcomeMessageSignature, maxLines, commitLines])

    const [currentInput, setCurrentInput] = useState("")
    const [isProcessing, setIsProcessing] = useState(false)
    const [commandHistory, setCommandHistory] = useState<string[]>([])
    const [historyIndex, setHistoryIndex] = useState(-1)
    const [cursorPosition, setCursorPosition] = useState(0)
    const [inputFocused, setInputFocused] = useState(false)
    const [userScrolledUp, setUserScrolledUp] = useState(false)
    const [activeCompletionIndex, setActiveCompletionIndex] = useState(0)

    const inputRef = useRef<HTMLInputElement>(null)
    const inputOverlayRef = useRef<HTMLDivElement>(null)
    const terminalRef = useRef<HTMLDivElement>(null)
    const lineIdCounter = useRef(0)
    const scrollAnimationRef = useRef<number | null>(null)
    const updateTimestampsRef = useRef<number[]>([])
    const pendingScrollRef = useRef<number | null>(null)
    const velocityRef = useRef<number>(0)
    const isAnimatingRef = useRef<boolean>(false)
    const targetScrollRef = useRef<number>(0)

    const parentThemeCtx = useOptionalTerminalTheme()

    const [localTheme, setLocalTheme] = useState<ThemeConfig>(() => {
      const list = (themes && themes.length > 0 ? themes : prebuiltThemes)
      return list.find((t) => t.name === (defaultTheme ?? "matrix")) ?? list[0]
    })

    const localThemes = useMemo(
      () => (themes && themes.length > 0 ? themes : prebuiltThemes),
      [themes],
    )

    const localSetTheme = useCallback(
      (name: string) => {
        const found = localThemes.find((t) => t.name === name)
        if (found) setLocalTheme(found)
      },
      [localThemes],
    )

    const themeCtx: TerminalThemeContextValue | null = useMemo(() => {
      if (parentThemeCtx) return parentThemeCtx
      return { theme: localTheme, setTheme: localSetTheme, themes: localThemes }
    }, [parentThemeCtx, localTheme, localSetTheme, localThemes])

    const [themeSelectorOpen, setThemeSelectorOpen] = useState(false)
    const originalThemeRef = useRef<string | null>(null)

    const themeCSSVars = useMemo(() => {
      if (!themeCtx) return {}
      return parseCSSVars(getThemeCSS(themeCtx.theme))
    }, [themeCtx])

    const combinedTheme = useMemo(() => ({
      ...themeCSSVars,
      ...theme,
    }), [themeCSSVars, theme])

    const opentuiState = useState<TerminalState>({
      mode: "command",
      formData: {},
      menuSelection: 0,
    })

    const [, setCurrentFormFieldIndex] = useState(0)
    const formInputRefs = useRef<(HTMLInputElement | null)[]>([])

    const addLine = useCallback(
      (content: string, type: TerminalLine["type"] = "output") => {
        const newLine: TerminalLine = {
          id: `line-${lineIdCounter.current++}`,
          type,
          content,
          timestamp: new Date(),
        }

        commitLines((prev) => {
          const newLines = [...prev, newLine]
          return newLines.length > maxLines ? newLines.slice(-maxLines) : newLines
        })
      },
      [maxLines, commitLines],
    )

    const updateLastLine = useCallback(
      (content: string, type?: TerminalLine["type"]) => {
        commitLines((prev) => {
          if (prev.length === 0) return prev
          const newLines = [...prev]
          const lastLine = newLines[newLines.length - 1]
          newLines[newLines.length - 1] = {
            ...lastLine,
            content,
            type: type || lastLine.type,
            timestamp: new Date(),
          }
          return newLines
        })
      },
      [commitLines],
    )

    const clearLines = useCallback(() => {
      commitLines(() => [])
    }, [commitLines])

    // A new object every render, like commandMap below; callbacks that use it are rebuilt with it.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const opentuiContext: OpenTUIContext = {
      state: opentuiState[0],
      setState: opentuiState[1],
      addUIComponent: (component) => {
        opentuiState[1]((prev) => ({
          ...prev,
          activeComponent: component,
        }))
      },
      removeUIComponent: (id) => {
        opentuiState[1]((prev) => {
          if (prev.activeComponent?.id !== id) return prev
          return { ...prev, activeComponent: undefined, mode: "command", formData: {} }
        })
      },
      updateFormData: (key, value) => {
        opentuiState[1]((prev) => ({
          ...prev,
          formData: { ...prev.formData, [key]: value },
        }))
      },
      addLine,
      addLines: (lines) => {
        lines.forEach((line) => {
          if (typeof line === "string") {
            addLine(line)
          } else {
            addLine(line.content, line.type)
          }
        })
      },
      clearLines,
      updateLastLine,
    }

    const selectorJustOpenedRef = useRef(false)
    const openThemeSelectorWithRef = useCallback(() => {
      selectorJustOpenedRef.current = true
      setThemeSelectorOpen(true)
    }, [])

    const builtInCommands = createBuiltInCommands(
      addLine, clearLines, updateLastLine, commandHistory, opentuiContext, themeCtx,
      openThemeSelectorWithRef,
      () => {
        const name = themeCtx?.theme.name ?? null
        originalThemeRef.current = name
        return name
      },
    )
    const allCommands = [...builtInCommands, ...Object.values(commands)]
    const commandNames = allCommands.map((command) => command.name)
    // Rebuilt every render on purpose: built-in commands close over opentuiContext, which is too.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const commandMap = new Map(allCommands.map((command) => [command.name, command]))

    const { commandPart, argsPart, leadingWhitespaceLength } = getInputParts(currentInput)
    const currentPlaceholder = isProcessing
      ? "Processing..."
      : opentuiState[0].mode !== "command"
        ? `${opentuiState[0].mode.toUpperCase()} mode - ESC to exit`
        : "Type a command..."
    const canShowCompletions =
      !themeSelectorOpen && opentuiState[0].mode === "command" && !isProcessing && currentInput.trim().length > 0 && argsPart.length === 0
    const completionSuggestions: CommandCompletion[] = canShowCompletions
      ? allCommands
          .filter((command) => command.name.startsWith(commandPart))
          .sort((a, b) => a.name.localeCompare(b.name))
          .slice(0, 8)
          .map((command) => ({
            name: command.name,
            description: command.description,
            category: command.category,
          }))
      : []

    const applyCompletion = useCallback(
      (completionName: string) => {
        const nextValue = `${currentInput.slice(0, leadingWhitespaceLength)}${completionName} `
        const nextCursorPosition = nextValue.length

        setCurrentInput(nextValue)
        setCursorPosition(nextCursorPosition)

        requestAnimationFrame(() => {
          if (inputRef.current) {
            inputRef.current.focus()
            inputRef.current.setSelectionRange(nextCursorPosition, nextCursorPosition)
          }
        })
      },
      [currentInput, leadingWhitespaceLength],
    )

    const showCursor = !isProcessing && !themeSelectorOpen

    // A long command scrolls the input sideways. Keep the drawn text and cursor
    // scrolled the same amount so they stay on top of the real characters.
    const syncInputOverlay = useCallback(() => {
      const input = inputRef.current
      const overlay = inputOverlayRef.current
      if (!input || !overlay) return
      setCursorPosition(input.selectionStart ?? input.value.length)
      overlay.scrollLeft = input.scrollLeft
    }, [])

    useLayoutEffect(() => {
      const input = inputRef.current
      const overlay = inputOverlayRef.current
      if (input && overlay) overlay.scrollLeft = input.scrollLeft
    }, [currentInput, cursorPosition])

    // Arrow keys, Home/End, shift-selection and mouse drags all move the caret.
    useEffect(() => {
      if (!inputFocused) return
      const onSelectionChange = () => {
        if (document.activeElement === inputRef.current) syncInputOverlay()
      }
      document.addEventListener("selectionchange", onSelectionChange)
      return () => document.removeEventListener("selectionchange", onSelectionChange)
    }, [inputFocused, syncInputOverlay])

    // The block cursor is drawn inside the highlighted text, over the character
    // it sits on, so it lines up with the real glyph widths of whatever font,
    // size, wide character or emoji is in use.
    const renderHighlightedInput = useCallback(() => {
      const cursorProps = {
        "data-terminal-cursor": "",
        "data-idle": inputFocused ? undefined : "",
        className: "terminal-cursor",
      }

      if (!currentInput) {
        return (
          <>
            {showCursor && <span {...cursorProps}>{" "}</span>}
            <span className="text-terminal-primary/40">{currentPlaceholder}</span>
          </>
        )
      }

      const hasExactCommandMatch = commandMap.has(commandPart)
      const hasPartialCommandMatch = commandNames.some((name) => name.startsWith(commandPart))

      const commandClass = hasExactCommandMatch
        ? "text-terminal-success"
        : hasPartialCommandMatch
          ? "text-terminal-warning"
          : "text-terminal-error"

      const commandEnd = leadingWhitespaceLength + commandPart.length
      const pieces: Array<{ text: string; className: string }> = [
        { text: currentInput.slice(0, leadingWhitespaceLength), className: "text-transparent" },
        { text: currentInput.slice(leadingWhitespaceLength, commandEnd), className: commandClass },
        { text: currentInput.slice(commandEnd), className: "text-terminal-info" },
      ]

      // selectionStart counts UTF-16 units, like String.slice. Keep a whole
      // code point under the cursor so emoji and surrogate pairs aren't split.
      const cursor = Math.min(Math.max(cursorPosition, 0), currentInput.length)
      const out: React.ReactNode[] = []
      let offset = 0
      let cursorDrawn = !showCursor
      pieces.forEach((piece, index) => {
        const start = offset
        const end = offset + piece.text.length
        offset = end
        if (!piece.text) return
        if (cursorDrawn || cursor < start || cursor >= end) {
          out.push(
            <span key={index} className={piece.className}>
              {piece.text}
            </span>,
          )
          return
        }
        const local = cursor - start
        const under = String.fromCodePoint(piece.text.codePointAt(local) ?? 32)
        out.push(
          <span key={index} className={piece.className}>
            {piece.text.slice(0, local)}
            <span {...cursorProps}>
              {under === " " ? " " : under}
            </span>
            {piece.text.slice(local + under.length)}
          </span>,
        )
        cursorDrawn = true
      })
      if (!cursorDrawn) {
        out.push(
          <span key="cursor" {...cursorProps}>
            {" "}
          </span>,
        )
      }
      return out
    }, [
      commandMap,
      commandNames,
      commandPart,
      currentInput,
      currentPlaceholder,
      cursorPosition,
      inputFocused,
      leadingWhitespaceLength,
      showCursor,
    ])

    useEffect(() => {
      setActiveCompletionIndex(0)
    }, [currentInput])

    const processCommand = useCallback(
      async (input: string) => {
        const [commandName, ...args] = input.trim().split(/\s+/)
        const command = commandMap.get(commandName)

        if (command) {
          try {
            await command.handler(args, opentuiContext)
          } catch (error) {
            addLine(
              `Error executing ${commandName}: ${error instanceof Error ? error.message : "Unknown error"}`,
              "error",
            )
          }
        } else if (onCommand) {
          try {
            await onCommand(input, args)
          } catch (error) {
            addLine(`Error: ${error instanceof Error ? error.message : "Unknown error"}`, "error")
          }
        } else {
          addLine(`Command not found: ${commandName}`, "error")
          addLine("Type 'help' for available commands")
        }
      },
      [commandMap, onCommand, addLine, opentuiContext],
    )

    const handleCommand = async (command: string) => {
      if (!command.trim()) return

      setCommandHistory((prev) => [...prev, command])
      setHistoryIndex(-1)

      const inputLine = showTimestamp
        ? `[${new Date().toLocaleTimeString()}] ${prompt} ${command}`
        : `${prompt} ${command}`

      addLine(inputLine, "input")
      setCurrentInput("")
      setIsProcessing(true)

      try {
        await processCommand(command)
      } catch (error) {
        addLine(`Error: ${error instanceof Error ? error.message : "Unknown error"}`, "error")
      } finally {
        setIsProcessing(false)
        setTimeout(() => {
          if (!selectorJustOpenedRef.current) {
            inputRef.current?.focus()
          }
          selectorJustOpenedRef.current = false
        }, 0)
      }
    }

    const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
      if (opentuiState[0].mode === "ui" && opentuiState[0].activeComponent?.type === "menu") {
        const activeComponent = opentuiState[0].activeComponent
        const menuItems = activeComponent.props.items || []
        if (e.key === "ArrowUp") {
          e.preventDefault()
          const nextSelection = Math.max(0, opentuiState[0].menuSelection - 1)
          activeComponent.props.onPreview?.(menuItems[nextSelection], nextSelection)
          opentuiState[1]((prev) => ({ ...prev, menuSelection: nextSelection }))
          return
        } else if (e.key === "ArrowDown") {
          e.preventDefault()
          const maxItems = menuItems.length || 0
          const nextSelection = Math.min(maxItems - 1, opentuiState[0].menuSelection + 1)
          activeComponent.props.onPreview?.(menuItems[nextSelection], nextSelection)
          opentuiState[1]((prev) => ({ ...prev, menuSelection: nextSelection }))
          return
        } else if (e.key === "Enter") {
          e.preventDefault()
          const selectedItem = menuItems[opentuiState[0].menuSelection]
          if (selectedItem) {
            if (activeComponent.props.onSelect) {
              activeComponent.props.onSelect(selectedItem, opentuiState[0].menuSelection)
            } else {
              addLine(`Selected: ${getMenuItemLabel(selectedItem)}`, "success")
            }
            opentuiState[1]((prev) => ({ ...prev, mode: "command", activeComponent: undefined }))
          }
          return
        }
      }

      if (e.key === "Escape" && opentuiState[0].mode !== "command") {
        e.preventDefault()
        if (opentuiState[0].activeComponent?.type === "menu") {
          opentuiState[0].activeComponent.props.onCancel?.()
        }
        opentuiState[1]((prev) => ({ ...prev, mode: "command", activeComponent: undefined, formData: {} }))
        setCurrentFormFieldIndex(0)
        addLine("Exited UI mode", "success")
        return
      }

      setTimeout(() => {
        if (inputRef.current) {
          setCursorPosition(inputRef.current.selectionStart || 0)
        }
      }, 0)

      if (e.key === "Enter") {
        e.preventDefault()
        handleCommand(currentInput)
      } else if (e.key === "ArrowUp") {
        if (completionSuggestions.length > 0) {
          e.preventDefault()
          setActiveCompletionIndex((prev) =>
            prev <= 0 ? completionSuggestions.length - 1 : prev - 1,
          )
          return
        }

        e.preventDefault()
        if (commandHistory.length > 0) {
          const newIndex = historyIndex === -1 ? commandHistory.length - 1 : Math.max(0, historyIndex - 1)
          const nextCommand = commandHistory[newIndex]
          setHistoryIndex(newIndex)
          setCurrentInput(nextCommand)
          setCursorPosition(nextCommand.length)
        }
      } else if (e.key === "ArrowDown") {
        if (completionSuggestions.length > 0) {
          e.preventDefault()
          setActiveCompletionIndex((prev) =>
            prev >= completionSuggestions.length - 1 ? 0 : prev + 1,
          )
          return
        }

        e.preventDefault()
        if (historyIndex !== -1) {
          const newIndex = historyIndex + 1
          if (newIndex >= commandHistory.length) {
            setHistoryIndex(-1)
            setCurrentInput("")
            setCursorPosition(0)
          } else {
            const nextCommand = commandHistory[newIndex]
            setHistoryIndex(newIndex)
            setCurrentInput(nextCommand)
            setCursorPosition(nextCommand.length)
          }
        }
      } else if (e.key === "Tab") {
        e.preventDefault()
        const selectedCompletion = completionSuggestions[activeCompletionIndex] ?? completionSuggestions[0]

        if (selectedCompletion) {
          applyCompletion(selectedCompletion.name)
        }
      } else if (e.key === "l" && e.ctrlKey) {
        e.preventDefault()
        clearLines()
      }
    }

    const handleFormKeyDown = (e: React.KeyboardEvent<HTMLInputElement>, fieldIndex: number) => {
      const fields = opentuiState[0].activeComponent?.props.fields || []
      
      if (e.key === "Enter") {
        e.preventDefault()
        
        // Collect all form data
        const formData: Record<string, string> = {}
        formInputRefs.current.forEach((input, idx) => {
          if (input) {
            formData[fields[idx]] = input.value
          }
        })
        
        // Display form submission
        addLine("Form submitted:", "success")
        Object.entries(formData).forEach(([key, value]) => {
          addLine(`  ${key}: ${value}`)
        })
        
        // Reset form and return to command mode
        opentuiState[1]((prev) => ({ 
          ...prev, 
          mode: "command", 
          activeComponent: undefined,
          formData: {} 
        }))
        setCurrentFormFieldIndex(0)
        formInputRefs.current = []
        
        // Focus back on command input
        setTimeout(() => {
          inputRef.current?.focus()
        }, 0)
        
        return
      }
      
      if (e.key === "Tab") {
        e.preventDefault()
        const nextIndex = e.shiftKey 
          ? Math.max(0, fieldIndex - 1)
          : Math.min(fields.length - 1, fieldIndex + 1)
        setCurrentFormFieldIndex(nextIndex)
        formInputRefs.current[nextIndex]?.focus()
        return
      }
      
      if (e.key === "Escape") {
        e.preventDefault()
        opentuiState[1]((prev) => ({ 
          ...prev, 
          mode: "command", 
          activeComponent: undefined,
          formData: {} 
        }))
        setCurrentFormFieldIndex(0)
        formInputRefs.current = []
        addLine("Form cancelled", "error")
        setTimeout(() => {
          inputRef.current?.focus()
        }, 0)
        return
      }
    }

    const renderUIComponent = () => {
      if (!opentuiState[0].activeComponent) return null

      const { type, props } = opentuiState[0].activeComponent

      switch (type) {
        case "menu":
          return (
            <div className="border border-terminal-border rounded p-2 mb-2 bg-terminal-bg/50">
              <div className="text-terminal-primary text-xs mb-2">MENU (Use ↑↓ arrows, ENTER to select)</div>
              {props.items?.map((item: unknown, index: number) => (
                <div
                  key={index}
                  className={cn(
                    "px-2 py-1 font-mono text-sm",
                    index === opentuiState[0].menuSelection ? "bg-terminal-cursor text-black" : "text-terminal-primary",
                  )}
                >
                  {index === opentuiState[0].menuSelection ? "► " : "  "}
                  {getMenuItemLabel(item)}
                </div>
              ))}
            </div>
          )
        case "form":
          return (
            <div className="border border-terminal-border rounded p-2 mb-2 bg-terminal-bg/50">
              <div className="text-terminal-primary text-xs mb-2">FORM (TAB to navigate, ENTER to submit, ESC to cancel)</div>
              {props.fields?.map((field: string, index: number) => (
                <div key={index} className="mb-2">
                  <label className="text-terminal-primary text-sm block mb-1">{field}:</label>
                  <input
                    ref={(el) => {
                      formInputRefs.current[index] = el
                      if (index === 0 && el && opentuiState[0].mode === "form") {
                        setTimeout(() => el.focus(), 50)
                      }
                    }}
                    type="text"
                    className="w-full bg-transparent border border-terminal-border rounded px-2 py-1 text-terminal-primary font-mono text-sm focus:border-terminal-primary outline-none"
                    placeholder={`Enter ${field}`}
                    onKeyDown={(e) => handleFormKeyDown(e, index)}
                    defaultValue={opentuiState[0].formData[field] || ""}
                  />
                </div>
              ))}
            </div>
          )
        default:
          return null
      }
    }

    const getVariantStyles = () => {
      switch (variant) {
        case "compact":
          return "p-2 text-xs sm:text-sm"
        case "minimal":
          return "p-3 border-0 shadow-none"
        default:
          return "p-3 text-xs shadow-2xl shadow-terminal-shadow sm:p-4 sm:text-sm"
      }
    }

    const getHeightClass = () => {
      switch (variant) {
        case "compact":
          return "h-[22rem] sm:h-64"
        case "minimal":
          return "h-48 sm:h-52"
        default:
          return "h-[55vh] min-h-72 max-h-[36rem] sm:h-96"
      }
    }

    const scrollToBottom = useCallback(
      (forceInstant = false) => {
        if (!terminalRef.current || !autoScroll || userScrolledUp) return

        const now = performance.now()
        const element = terminalRef.current
        const targetScrollTop = element.scrollHeight - element.clientHeight

        // Track update timestamps for data rate calculation
        updateTimestampsRef.current.push(now)
        // Keep only last 10 timestamps for rate calculation
        if (updateTimestampsRef.current.length > 10) {
          updateTimestampsRef.current.shift()
        }

        // Calculate data rate (updates per second)
        const timestamps = updateTimestampsRef.current
        let dataRate = 0
        if (timestamps.length >= 2) {
          const timeSpan = timestamps[timestamps.length - 1] - timestamps[0]
          dataRate = timeSpan > 0 ? (timestamps.length - 1) / (timeSpan / 1000) : 0
        }

        // Store target for animation
        targetScrollRef.current = targetScrollTop

        // Determine scroll strategy based on data rate
        const isRapidUpdate = dataRate > 10 // More than 10 updates/second
        const isVeryRapidUpdate = dataRate > 30 // More than 30 updates/second

        // For instant scroll scenarios
        if (forceInstant || !smoothScroll || isVeryRapidUpdate) {
          // Cancel any pending animation
          if (scrollAnimationRef.current) {
            cancelAnimationFrame(scrollAnimationRef.current)
            scrollAnimationRef.current = null
          }
          if (pendingScrollRef.current) {
            clearTimeout(pendingScrollRef.current)
            pendingScrollRef.current = null
          }
          isAnimatingRef.current = false
          element.scrollTop = targetScrollTop
          return
        }

        // For rapid updates, batch them with debounce to hide intermediary states
        if (isRapidUpdate) {
          if (pendingScrollRef.current) {
            clearTimeout(pendingScrollRef.current)
          }

          // Batch updates - only animate to final position after brief pause
          pendingScrollRef.current = window.setTimeout(() => {
            pendingScrollRef.current = null
            performSmoothScroll(element, targetScrollRef.current, dataRate)
          }, 16) as unknown as number // ~1 frame delay for batching

          return
        }

        // For normal updates, animate immediately
        performSmoothScroll(element, targetScrollTop, dataRate)
      },
      // performSmoothScroll has no dependencies (it never changes) and is declared below this hook.
      // eslint-disable-next-line react-hooks/exhaustive-deps
      [autoScroll, userScrolledUp, smoothScroll],
    )

    const performSmoothScroll = useCallback((element: HTMLDivElement, targetScrollTop: number, dataRate: number) => {
      // Cancel existing animation
      if (scrollAnimationRef.current) {
        cancelAnimationFrame(scrollAnimationRef.current)
        scrollAnimationRef.current = null
      }

      const currentScrollTop = element.scrollTop
      const distance = targetScrollTop - currentScrollTop

      // Skip animation for tiny distances
      if (Math.abs(distance) < 2) {
        element.scrollTop = targetScrollTop
        return
      }

      // Adaptive duration based on data rate and distance
      // Faster data rate = shorter duration for responsiveness
      // Larger distance = slightly longer duration for smoothness
      const baseSpeed = Math.max(0.1, 1 - dataRate / 50) // 0.1 to 1.0
      const distanceFactor = Math.min(1.5, 1 + Math.abs(distance) / 500)
      const duration = Math.max(50, Math.min(200, 120 * baseSpeed * distanceFactor))

      const startTime = performance.now()
      const startScrollTop = currentScrollTop
      isAnimatingRef.current = true

      // Calculate initial velocity for momentum
      const initialVelocity = velocityRef.current

      const animateScroll = (currentTime: number) => {
        if (!isAnimatingRef.current) return

        const elapsed = currentTime - startTime
        const progress = Math.min(elapsed / duration, 1)

        // Spring-inspired easing: fast start, smooth deceleration
        // Uses critically damped spring formula approximation
        const springProgress = 1 - Math.pow(1 - progress, 3) * (1 + 3 * progress)

        // Add momentum influence for natural feel
        const momentumFactor =
          Math.max(0, 1 - progress * 2) * Math.sign(initialVelocity) * Math.min(Math.abs(initialVelocity) * 0.01, 10)

        const newScrollTop = startScrollTop + distance * springProgress + momentumFactor

        // Check if target changed during animation (new content added)
        const currentTarget = element.scrollHeight - element.clientHeight
        if (Math.abs(currentTarget - targetScrollTop) > 50) {
          // Target changed significantly, update and continue
          targetScrollRef.current = currentTarget
          element.scrollTop = currentTarget
          isAnimatingRef.current = false
          scrollAnimationRef.current = null
          return
        }

        element.scrollTop = newScrollTop

        // Track velocity for momentum
        velocityRef.current = (distance / duration) * (1 - progress)

        if (progress < 1) {
          scrollAnimationRef.current = requestAnimationFrame(animateScroll)
        } else {
          // Ensure we end exactly at target
          element.scrollTop = targetScrollTop
          isAnimatingRef.current = false
          scrollAnimationRef.current = null
          velocityRef.current = 0
        }
      }

      scrollAnimationRef.current = requestAnimationFrame(animateScroll)
    }, [])

    useLayoutEffect(() => {
      scrollToBottom()
    }, [lines, scrollToBottom])

    const handleScroll = useCallback(() => {
      if (!terminalRef.current) return

      const element = terminalRef.current
      const isAtBottom = element.scrollHeight - element.scrollTop - element.clientHeight < 50

      setUserScrolledUp(!isAtBottom)
    }, [])

    // One path for typed commands and commands run through the controller.
    // processingRef blocks a second command while one runs, before the
    // isProcessing state has rendered.
    const processingRef = useRef(false)
    const runCommand = useCallback(
      async (command: string) => {
        const input = command.trim()
        if (!input) return
        if (processingRef.current) {
          throw new Error("The terminal is still running a command.")
        }
        processingRef.current = true

        setUserScrolledUp(false)
        setIsProcessing(true)

        addLine(`${prompt} ${input}`, "input")

        setCommandHistory((prev) => {
          const newHistory = [...prev, input]
          return newHistory.slice(-100)
        })
        setHistoryIndex(-1)

        try {
          await processCommand(input)
        } catch (error) {
          addLine(`Error: ${error instanceof Error ? error.message : "Unknown error"}`, "error")
        } finally {
          processingRef.current = false
          setIsProcessing(false)
        }
      },
      [prompt, addLine, processCommand],
    )

    const runCommandRef = useRef(runCommand)
    runCommandRef.current = runCommand

    React.useImperativeHandle(
      controllerRef,
      () => ({
        run: (command: string) => runCommandRef.current(command),
        clear: clearLines,
        print: addLine,
        getLines: () => linesRef.current,
        isBusy: () => processingRef.current,
      }),
      [clearLines, addLine],
    )

    useEffect(() => {
      return () => {
        if (scrollAnimationRef.current) {
          cancelAnimationFrame(scrollAnimationRef.current)
        }
        if (pendingScrollRef.current) {
          clearTimeout(pendingScrollRef.current)
        }
      }
    }, [])

    return (
      <OpenTUIContext.Provider value={opentuiContext}>
        <div
          ref={ref}
          className={cn(
            "bg-terminal-bg text-terminal-text font-mono rounded-lg border border-border overflow-hidden relative",
            getVariantStyles(),
            className,
          )}
          style={
            {
              fontFamily: "var(--terminal-font-family, var(--font-mono))",
              ...combinedTheme,
              ...style,
            } as React.CSSProperties
          }
          onClick={(e) => {
            const target = e.target as HTMLElement
            const isFormInput =
              target.tagName === "INPUT" ||
              target.tagName === "TEXTAREA" ||
              target.tagName === "SELECT" ||
              target.closest("input, textarea, select")

            if (isFormInput) {
              return
            }

            if (inputRef.current && !isProcessing && opentuiState[0].mode === "command") {
              inputRef.current.focus()
            }
          }}
          {...props}
        >
          {variant !== "minimal" && (
            <div className="mb-2 flex flex-col gap-1 border-b border-terminal-border pb-2 sm:flex-row sm:items-center sm:justify-between">
              <div className="text-terminal-primary text-xs font-semibold">
                OpenTUI Terminal {opentuiState[0].mode !== "command" && `- ${opentuiState[0].mode.toUpperCase()} MODE`}
              </div>
              <div className="text-terminal-muted text-xs">Ctrl+L to clear</div>
            </div>
          )}

          <div
            ref={terminalRef}
            className={cn("overflow-y-auto terminal-scrollbar", getHeightClass())}
            onScroll={handleScroll}
            onClick={(e) => {
              const target = e.target as HTMLElement
              const isFormInput =
                target.tagName === "INPUT" ||
                target.tagName === "TEXTAREA" ||
                target.tagName === "SELECT" ||
                target.closest("input, textarea, select")

              if (isFormInput) {
                e.stopPropagation()
                return
              }

              e.stopPropagation()
              if (inputRef.current && !isProcessing && opentuiState[0].mode === "command") {
                inputRef.current.focus()
              }
            }}
          >
            {lines.map((line) => {
              const isProgressLine = line.content.includes("Progress:") && line.content.includes("[")
              return (
                <div
                  key={line.id}
                  data-contains-progress={isProgressLine}
                  className={cn(
                    "terminal-line mb-1 break-words leading-relaxed",
                    isProgressLine && "font-variant-numeric-tabular",
                    line.type === "input" && "text-terminal-text font-semibold",
                    line.type === "error" && "text-terminal-error",
                    line.type === "success" && "text-terminal-success",
                    line.type === "output" && "text-terminal-text",
                  )}
                >
                  {line.content}
                </div>
              )
            })}

            {renderUIComponent()}

            <div className="relative mt-1 flex items-start text-terminal-text">
              <span className="text-terminal-primary mr-2 font-bold shrink-0">{prompt}</span>
              <div className="relative min-w-0 flex-1">
                <div
                  ref={inputOverlayRef}
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 overflow-hidden whitespace-pre font-mono text-sm sm:text-base"
                >
                  {renderHighlightedInput()}
                </div>
                <Input
                  ref={inputRef}
                  type="text"
                  value={currentInput}
                  onValueChange={(value) => {
                    setCurrentInput(value)
                    const input = inputRef.current
                    setCursorPosition(input && input.value === value ? (input.selectionStart ?? value.length) : value.length)
                  }}
                  onKeyDown={handleKeyDown}
                  onKeyUp={syncInputOverlay}
                  onClick={syncInputOverlay}
                  onScroll={syncInputOverlay}
                  onFocus={() => setInputFocused(true)}
                  onBlur={() => setInputFocused(false)}
                  disabled={isProcessing || themeSelectorOpen}
                  className="w-full bg-transparent border-none pr-[1ch] font-mono text-sm text-transparent caret-transparent outline-none placeholder:text-transparent sm:text-base"
                  aria-label="Terminal command"
                  autoComplete="off"
                  autoCapitalize="off"
                  autoCorrect="off"
                  spellCheck={false}
                  placeholder={currentPlaceholder}
                />

                {completionSuggestions.length > 0 && (
                  <div className="absolute left-0 right-0 top-full z-20 mt-2 overflow-hidden rounded border border-terminal-border bg-terminal-bg shadow-lg">
                    <div className="max-h-40 overflow-y-auto terminal-scrollbar">
                      {completionSuggestions.map((suggestion, index) => (
                        <button
                          key={suggestion.name}
                          type="button"
                          className={cn(
                            "w-full border-b border-terminal-border px-3 py-2 text-left text-xs last:border-b-0 sm:text-sm",
                            index === activeCompletionIndex
                              ? "bg-terminal-highlight-bg text-terminal-primary"
                              : "text-terminal-primary hover:bg-terminal-highlight-bg",
                          )}
                          onMouseDown={(event) => {
                            event.preventDefault()
                            setActiveCompletionIndex(index)
                            applyCompletion(suggestion.name)
                          }}
                        >
                          <div className="flex items-center justify-between gap-3">
                            <span className="font-semibold">{suggestion.name}</span>
                            {suggestion.category && (
                              <span className="text-[10px] uppercase tracking-wide text-terminal-muted">{suggestion.category}</span>
                            )}
                          </div>
                          <div className="truncate text-[11px] text-terminal-primary/70">{suggestion.description}</div>
                        </button>
                      ))}
                    </div>
                    <div className="border-t border-terminal-border px-3 py-1.5 text-[10px] text-terminal-muted">
                      Tab to complete, arrows to navigate
                    </div>
                  </div>
                )}
              </div>
              {isProcessing && <span className="ml-2 text-terminal-warning animate-pulse">⚡</span>}
            </div>
          </div>
          {themeCtx && (
            <TerminalThemeSelector
              open={themeSelectorOpen}
              themes={themeCtx.themes}
              currentThemeName={themeCtx.theme.name}
              onPreview={(name) => themeCtx.setTheme(name)}
              onSelect={(name) => {
                themeCtx.setTheme(name)
                setThemeSelectorOpen(false)
                addLine(`Theme saved: ${name}`, "success")
              }}
              onCancel={() => {
                if (originalThemeRef.current) {
                  themeCtx.setTheme(originalThemeRef.current)
                }
                setThemeSelectorOpen(false)
                addLine("Theme preview cancelled", "error")
              }}
            />
          )}
        </div>
      </OpenTUIContext.Provider>
    )
  },
)

Terminal.displayName = "Terminal"

export { Terminal }
export type { TerminalController, TerminalProps, TerminalLine, TerminalCommand, OpenTUIContext }
