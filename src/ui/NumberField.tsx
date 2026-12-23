import { useEffect, useState } from 'react'

/**
 * A number box that lets you type freely and only applies (and clamps) the
 * value when you press Enter or click away.
 */
export function NumberField({
  value,
  min,
  max,
  onCommit,
  width = '6rem',
  decimals = false,
}: {
  value: number
  min: number
  max: number
  onCommit: (n: number) => void
  width?: string
  /** Allow one decimal place (whole numbers otherwise). */
  decimals?: boolean
}) {
  const [draft, setDraft] = useState(String(value))
  useEffect(() => {
    setDraft(String(value))
  }, [value])

  const commit = () => {
    const n = Number(draft)
    if (!draft.trim() || !Number.isFinite(n)) {
      setDraft(String(value))
      return
    }
    const k = decimals ? 10 : 1
    const clamped = Math.round(Math.max(min, Math.min(max, n)) * k) / k
    setDraft(String(clamped))
    if (clamped !== value) onCommit(clamped)
  }

  return (
    <input
      type="number"
      step={decimals ? 0.1 : 1}
      min={min}
      max={max}
      value={draft}
      style={{ width }}
      onChange={(e) => setDraft(e.target.value)}
      onBlur={commit}
      onKeyDown={(e) => e.key === 'Enter' && commit()}
    />
  )
}
