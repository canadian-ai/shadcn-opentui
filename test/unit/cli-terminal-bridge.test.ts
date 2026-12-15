import { describe, expect, it, vi } from 'vitest'

import {
  createCLITerminalBridge,
  type ExtendedCLITerminalBridge,
} from '@/lib/opentui/plugins/cli/cli-terminal-bridge'
import type { OpenTUIRuntimeContext } from '@/lib/opentui/types'

function runtime() {
  const lines: string[] = []
  return {
    lines,
    context: { addLine: (content: string) => lines.push(content), updateLastLine: vi.fn(), clearLines: vi.fn() } as unknown as OpenTUIRuntimeContext,
  }
}

describe('createCLITerminalBridge', () => {
  it('resolves requestInput from dispatched key presses', async () => {
    const { context } = runtime()
    // The basic bridge used to keep its key handling private, so input never resolved.
    const bridge = createCLITerminalBridge(context) as ExtendedCLITerminalBridge
    const answer = bridge.requestInput('Name? ')
    expect(bridge.isWaitingForInput()).toBe(true)
    for (const key of ['a', 'd', 'x', 'Backspace', 'a', 'Enter']) bridge.dispatchKeyPress(key, { ctrl: false, alt: false, shift: false, meta: false })
    await expect(answer).resolves.toBe('ada')
    expect(bridge.isWaitingForInput()).toBe(false)
  })

  it('tells key listeners about each key', () => {
    const { context } = runtime()
    const bridge = createCLITerminalBridge(context) as ExtendedCLITerminalBridge
    const seen: string[] = []
    const stop = bridge.onKeyPress((key) => seen.push(key))
    bridge.dispatchKeyPress('q', { ctrl: false, alt: false, shift: false, meta: false })
    stop()
    bridge.dispatchKeyPress('w', { ctrl: false, alt: false, shift: false, meta: false })
    expect(seen).toEqual(['q'])
  })
})
