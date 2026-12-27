import { Term } from '../../../shell/lessons/Term'

export function Knob({ label, term, value, min, max, step, show, onChange, reset, off }: { label: string; term?: string; value: number; min: number; max: number; step: number; show: string; onChange: (v: number) => void; reset: number; off?: boolean }) {
  return (
    <div className="knob" title="Double-click to reset">
      <span>{term ? <Term id={term}>{label}</Term> : label}</span>
      <input type="range" min={min} max={max} step={step} value={value} disabled={off} aria-label={label} onChange={(e) => onChange(Number(e.target.value))} onDoubleClick={() => onChange(reset)} />
      <span className="muted">{show}</span>
    </div>
  )
}
export const db = (v: number) => `${v > 0 ? '+' : ''}${v} dB`
export const pct = (v: number) => `${Math.round(v * 100)}%`
