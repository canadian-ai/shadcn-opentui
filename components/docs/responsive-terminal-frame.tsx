import { TerminalFrame } from "@/components/ui/terminal-frame"
import type { SerializedFrame } from "@/lib/opentui/captured-frame"

/**
 * A captured frame is a still picture: it can't reflow in the browser. A real
 * terminal does reflow, so this takes the same interface captured at several
 * widths and lets a container query show the widest one that fits. No script:
 * the narrowest frame shows by default and each wider one takes over at its
 * own width, measured in the frame's own character cells.
 */
export function ResponsiveTerminalFrame({ frames, label, id }: { frames: SerializedFrame[]; label: string; id: string }) {
  const ordered = [...frames].sort((a, b) => a.cols - b.cols)
  const rules = ordered
    .slice(1)
    .map(
      (frame, index) =>
        `@container ${id} (min-width:${frame.cols}ch){#${id}>[data-step="${index + 1}"]{display:block}#${id}>[data-step="${index}"]{display:none}}`,
    )
    .join("")
  return (
    <div id={id} className="font-mono text-xs" style={{ containerType: "inline-size", containerName: id }}>
      <style>{`#${id}>[data-step]{display:none}#${id}>[data-step="0"]{display:block}${rules}`}</style>
      {ordered.map((frame, index) => (
        <div key={frame.cols} data-step={index} data-frame-cols={frame.cols}>
          <TerminalFrame frame={frame} label={label} className="max-w-full overflow-x-auto text-xs" />
        </div>
      ))}
    </div>
  )
}
