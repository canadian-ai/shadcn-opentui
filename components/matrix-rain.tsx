"use client"

import { useEffect, useRef } from "react"

const CHARS = "01アイウエオカキクケコサシスセソタチツテトナニヌネノハヒフヘホマミムメモヤユヨラリルレロワヲン".split("")
const FONT_SIZE = 14
const FRAME_MS = 50 // 20 steps a second, the same pace as before
const BACKGROUND = "rgb(7, 7, 15)"
// A few fixed shades instead of a new colour string per character, drawn
// bucket by bucket, so each frame switches fill colour four times, not once
// per column.
const SHADES = [0.25, 0.4, 0.55, 0.7].map((alpha) => `rgba(74, 222, 128, ${alpha})`)

/**
 * Background rain. Runs on animation frames (so it stops in hidden tabs and
 * never piles up behind slow frames), keeps its columns in step with the
 * window size and draws one still frame for people who prefer less motion.
 */
export function MatrixRain() {
  const canvasRef = useRef<HTMLCanvasElement>(null)

  useEffect(() => {
    const canvas = canvasRef.current
    if (!canvas) return
    const ctx = canvas.getContext("2d", { alpha: false })
    if (!ctx) return

    let drops: number[] = []
    const buckets: Array<Array<[string, number, number]>> = SHADES.map(() => [])

    const resize = () => {
      canvas.width = window.innerWidth
      canvas.height = window.innerHeight
      const columns = Math.ceil(canvas.width / FONT_SIZE)
      // Keep existing columns where they are; new ones start at the top.
      drops = Array.from({ length: columns }, (_, index) => drops[index] ?? Math.floor(Math.random() * -20))
      ctx.fillStyle = BACKGROUND
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      ctx.font = `${FONT_SIZE}px monospace`
    }

    const step = () => {
      ctx.fillStyle = "rgba(7, 7, 15, 0.05)"
      ctx.fillRect(0, 0, canvas.width, canvas.height)
      for (const bucket of buckets) bucket.length = 0
      for (let index = 0; index < drops.length; index++) {
        const y = drops[index] * FONT_SIZE
        const char = CHARS[(Math.random() * CHARS.length) | 0]
        buckets[(Math.random() * SHADES.length) | 0].push([char, index * FONT_SIZE, y])
        if (y > canvas.height && Math.random() > 0.975) drops[index] = 0
        drops[index]++
      }
      for (let shade = 0; shade < SHADES.length; shade++) {
        ctx.fillStyle = SHADES[shade]
        for (const [char, x, y] of buckets[shade]) ctx.fillText(char, x, y)
      }
    }

    resize()
    window.addEventListener("resize", resize)

    const media = window.matchMedia?.("(prefers-reduced-motion: reduce)")
    let frame = 0
    let last = 0

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop)
      // Catch up at most one step after a pause, never a burst.
      if (now - last < FRAME_MS) return
      last = now - ((now - last) % FRAME_MS)
      step()
    }

    const start = () => {
      cancelAnimationFrame(frame)
      if (media?.matches) {
        // One settled still frame.
        for (let index = 0; index < 60; index++) step()
        return
      }
      frame = requestAnimationFrame(loop)
    }

    start()
    media?.addEventListener("change", start)

    return () => {
      cancelAnimationFrame(frame)
      media?.removeEventListener("change", start)
      window.removeEventListener("resize", resize)
    }
  }, [])

  return (
    <canvas
      ref={canvasRef}
      aria-hidden="true"
      className="fixed inset-0 z-0 pointer-events-none"
      style={{ background: "oklch(0.07 0.01 260)" }}
    />
  )
}
