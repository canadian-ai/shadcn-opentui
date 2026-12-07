"use client"

import * as React from "react"
import { flushSync } from "react-dom"
import { Slider, SliderControl, SliderIndicator, SliderThumb, SliderTrack } from "@ui-sdk/react/slider"
import { cn } from "@/lib/utils"

interface TerminalSliderProps
  extends Omit<React.HTMLAttributes<HTMLDivElement>, "defaultValue" | "onChange" | "dir"> {
  label?: string
  showValue?: boolean
  unit?: string
  ascii?: boolean
  width?: number
  /** One number per thumb, like `[50]`. */
  value?: number[]
  defaultValue?: number[]
  onValueChange?: (value: number[]) => void
  /** Runs once a drag or key press that changed the value ends, or when an agent sets it. */
  onValueCommit?: (value: number[]) => void
  min?: number
  max?: number
  step?: number
  disabled?: boolean
  name?: string
}

const asArray = (value: number | number[]) => (Array.isArray(value) ? value : [value])

function createAsciiBar(value: number, min: number, max: number, barWidth: number) {
  const total = max - min
  if (total <= 0) return "░".repeat(barWidth)
  const filled = Math.max(0, Math.min(barWidth, Math.round(((value - min) / total) * barWidth)))
  return "█".repeat(filled) + "░".repeat(barWidth - filled)
}

/**
 * A terminal-styled slider built on the UI SDK Slider, so it has keyboard
 * and screen reader support, and an agent connected through `createAgent`
 * from `@ui-sdk/react/agent` can read and set it by its label.
 */
function TerminalSlider({
  className,
  label,
  showValue = true,
  unit = "",
  ascii = false,
  width = 20,
  value,
  defaultValue,
  onValueChange,
  onValueCommit,
  min = 0,
  max = 100,
  step,
  disabled,
  name,
  "aria-label": ariaLabel,
  ...props
}: TerminalSliderProps) {
  // Uncontrolled unless `value` is passed, so the UI SDK slider owns its
  // value and a change from an agent applies at once. internalValue only
  // drives the label and the ASCII bar.
  const [internalValue, setInternalValue] = React.useState<number[]>(value ?? defaultValue ?? [min])
  const currentValue = value ?? internalValue
  const displayValue = currentValue[0] ?? min
  const accessibleName = ariaLabel ?? label

  const slider = (
    <Slider
      value={value}
      defaultValue={defaultValue ?? [min]}
      min={min}
      max={max}
      step={step}
      disabled={disabled}
      name={name}
      aria-label={accessibleName}
      onValueChange={(next) => {
        const values = asArray(next)
        setInternalValue(values)
        if (value !== undefined && onValueChange) {
          // When the app controls the value, commit its update now. The UI SDK
          // agent bridge reads the value right after setting it, so a deferred
          // render would look like the change didn't take.
          flushSync(() => onValueChange(values))
        } else {
          onValueChange?.(values)
        }
      }}
      onValueCommit={(next) => onValueCommit?.(asArray(next))}
      className={cn("w-full", ascii && "absolute inset-0 opacity-0")}
    >
      <SliderControl className="relative flex h-4 w-full touch-none items-center select-none data-[disabled]:opacity-50">
        <SliderTrack
          className={cn(
            "relative h-2 w-full grow overflow-hidden rounded-none",
            ascii ? "bg-transparent" : "bg-muted/30 border border-terminal-border",
          )}
        >
          <SliderIndicator className={cn("absolute h-full", ascii ? "bg-transparent" : "bg-terminal-cursor")} />
          {currentValue.map((_, index) => (
            <SliderThumb
              key={index}
              index={index}
              aria-label={currentValue.length > 1 ? `${accessibleName ?? "Value"} ${index + 1}` : accessibleName}
              className={cn(
                "block size-3 shrink-0 rounded-none",
                ascii
                  ? "bg-transparent border-transparent"
                  : "border border-terminal-border bg-terminal-cursor shadow-sm ring-terminal-cursor/50 transition-[color,box-shadow] hover:ring-2 has-[:focus-visible]:ring-2",
              )}
            />
          ))}
        </SliderTrack>
      </SliderControl>
    </Slider>
  )

  return (
    <div className={cn("space-y-2 font-mono", className)} {...props}>
      {label && (
        <div className="flex items-center justify-between text-sm">
          <span className="text-terminal-primary">{label}</span>
          {showValue && (
            <span className="text-muted-foreground">
              {displayValue}
              {unit}
            </span>
          )}
        </div>
      )}

      {ascii ? (
        <div className="relative space-y-1">
          <div className="text-xs text-terminal-primary font-mono" aria-hidden="true">
            [{createAsciiBar(displayValue, min, max, width)}] {displayValue}
            {unit}
          </div>
          {slider}
        </div>
      ) : (
        slider
      )}

      <div className="flex justify-between text-xs text-muted-foreground font-mono">
        <span>
          {min}
          {unit}
        </span>
        <span>
          {max}
          {unit}
        </span>
      </div>
    </div>
  )
}

export { TerminalSlider }
export type { TerminalSliderProps }
