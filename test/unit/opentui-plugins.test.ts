import { describe, expect, it, vi } from 'vitest'

import { createProgressPlugin } from '@/lib/opentui/plugins/progress-plugin'
import { createTablePlugin } from '@/lib/opentui/plugins/table-plugin'
import type { OpenTUIRuntimeContext, TerminalLine } from '@/lib/opentui/types'

function createContext() {
  const lines: Array<{ content: string; type?: TerminalLine['type'] }> = []
  const context = {
    state: {
      mode: { type: 'command' },
      lines: [],
      commandHistory: [],
      historyIndex: -1,
      isProcessing: false,
      formData: {},
      menuSelection: 0,
      theme: {
        prompt: '$',
        colors: {
          background: '',
          foreground: '',
          input: '',
          output: '',
          error: '',
          success: '',
          system: '',
          accent: '',
        },
        font: { family: '', size: '' },
      },
    },
    addLine: (content: string, type?: TerminalLine['type']) => lines.push({ content, type }),
    clearLines: vi.fn(),
    updateLastLine: vi.fn(),
    showUI: vi.fn(),
    hideUI: vi.fn(),
    setMode: vi.fn(),
    updateFormData: vi.fn(),
    getFormData: vi.fn(() => ({})),
    clearFormData: vi.fn(),
    registerCommand: vi.fn(),
    unregisterCommand: vi.fn(),
    getCommands: vi.fn(() => []),
  } satisfies OpenTUIRuntimeContext

  return { context, lines }
}

const command = (plugin: ReturnType<typeof createTablePlugin>, name: string) => {
  const found = plugin.commands?.find((candidate) => candidate.name === name)
  if (!found) throw new Error(`no ${name} command`)
  return found
}

const dataRows = (lines: Array<{ content: string }>) =>
  lines.map((line) => line.content).filter((content) => /^│\s*[\d,]+ │/.test(content))

describe('table plugin', () => {
  it('sorts numbers numerically and honours --desc', async () => {
    const { context, lines } = createContext()
    await command(createTablePlugin(), 'table').handler(['--sort=pid', '--desc'], context)
    const pids = dataRows(lines).map((row) => Number(row.split('│')[1].replace(/[\s,]/g, '')))
    expect(pids).toEqual([9012, 5678, 3456, 1234])
  })

  it('sorts text cells by their text', async () => {
    const { context, lines } = createContext()
    await command(createTablePlugin(), 'table').handler(['--sort=name'], context)
    const names = dataRows(lines).map((row) => row.split('│')[2].trim())
    expect(names).toEqual(['nginx', 'node', 'postgres', 'redis'])
  })
})

describe('spinner command', () => {
  it('falls back to the dots style for an unknown --style instead of throwing', async () => {
    const { context, lines } = createContext()
    await command(createProgressPlugin(), 'spinner').handler(['--style=nope', '--duration=0', 'Working'], context)
    expect(lines[0].content).toBe('⠋ Working')
  })

  it('uses a known style', async () => {
    const { context, lines } = createContext()
    await command(createProgressPlugin(), 'spinner').handler(['--style=line', '--duration=0', 'Working'], context)
    expect(lines[0].content).toBe('- Working')
  })
})
