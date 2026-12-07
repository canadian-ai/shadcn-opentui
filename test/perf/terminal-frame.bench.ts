import { bench, describe } from 'vitest'
import { createElement } from 'react'
import { renderToString } from 'react-dom/server'

import { TerminalFrame } from '@/components/ui/terminal-frame'
import { frameToRows, serializeCapturedFrame, type SerializedFrame } from '@/lib/opentui/captured-frame'

const COLS = 200
const ROWS = 60

// Worst case: every cell a different colour, so nothing merges.
function noisyFrame(): SerializedFrame {
  return serializeCapturedFrame({
    cols: COLS,
    rows: ROWS,
    cursor: [0, 0],
    lines: Array.from({ length: ROWS }, (_, row) => ({
      spans: Array.from({ length: COLS }, (_, col) => ({
        text: String.fromCharCode(33 + ((row + col) % 90)),
        width: 1,
        fg: { kind: 'rgb', r: (col * 7) % 256, g: (row * 13) % 256, b: (col + row) % 256, a: 255 },
        bg: { kind: 'rgb', r: 0, g: 0, b: 0, a: 0 },
        attributes: col % 3 === 0 ? 1 : 0,
      })),
    })),
  })
}

// Typical: a few styled runs per row, like an agent log.
function typicalFrame(): SerializedFrame {
  const run = (text: string, r: number, attributes = 0) => ({
    text,
    width: text.length,
    fg: { kind: 'rgb', r, g: 200, b: 120, a: 255 },
    bg: { kind: 'rgb', r: 0, g: 0, b: 0, a: 0 },
    attributes,
  })
  return serializeCapturedFrame({
    cols: COLS,
    rows: ROWS,
    cursor: [0, 0],
    lines: Array.from({ length: ROWS }, (_, row) => ({
      spans: [run(`[${row}] `, 120), run('step ', 255, 1), run('done ', 40), run(' '.repeat(COLS - 16), 255)],
    })),
  })
}

const noisy = noisyFrame()
const typical = typicalFrame()

describe('terminal-frame benchmarks (200x60)', () => {
  bench('frameToRows / typical', () => {
    frameToRows(typical)
  })

  bench('frameToRows / every cell styled', () => {
    frameToRows(noisy)
  })

  bench('server render / typical', () => {
    renderToString(createElement(TerminalFrame, { frame: typical, label: 'log' }))
  })

  bench('server render / every cell styled', () => {
    renderToString(createElement(TerminalFrame, { frame: noisy, label: 'noise' }))
  })
})
