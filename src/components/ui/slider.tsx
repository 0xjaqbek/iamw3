"use client"

import * as React from "react"
import { Slider as SliderPrimitive } from "@base-ui/react/slider"

import { cn } from "@/lib/utils"

interface SliderProps {
  min?: number
  max?: number
  step?: number
  value?: number[]
  defaultValue?: number[]
  onValueChange?: (value: number[]) => void
  onValueCommitted?: (value: number[]) => void
  disabled?: boolean
  className?: string
  name?: string
}

function Slider({
  min = 0,
  max = 100,
  step = 1,
  value,
  defaultValue,
  onValueChange,
  onValueCommitted,
  disabled,
  className,
  name,
}: SliderProps) {
  // base-ui Slider accepts a single number or array; we always use array API
  const controlledValue =
    value !== undefined ? (value.length === 1 ? value[0] : value) : undefined
  const defaultVal =
    defaultValue !== undefined
      ? defaultValue.length === 1
        ? defaultValue[0]
        : defaultValue
      : min

  return (
    <SliderPrimitive.Root
      min={min}
      max={max}
      step={step}
      value={controlledValue}
      defaultValue={defaultVal}
      disabled={disabled}
      name={name}
      onValueChange={(v) => {
        if (onValueChange) {
          onValueChange(Array.isArray(v) ? v : [v])
        }
      }}
      onValueCommitted={(v) => {
        if (onValueCommitted) {
          onValueCommitted(Array.isArray(v) ? v : [v])
        }
      }}
      className={cn("group/slider flex w-full touch-none items-center", className)}
    >
      <SliderPrimitive.Control className="relative flex w-full cursor-pointer items-center">
        <SliderPrimitive.Track className="relative h-1.5 w-full grow overflow-hidden rounded-full bg-muted">
          <SliderPrimitive.Indicator className="absolute h-full bg-primary" />
        </SliderPrimitive.Track>
        <SliderPrimitive.Thumb className="block size-4 rounded-full border border-primary/50 bg-background shadow transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50" />
      </SliderPrimitive.Control>
    </SliderPrimitive.Root>
  )
}

export { Slider }
