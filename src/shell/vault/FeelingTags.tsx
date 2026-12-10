import { useId, useState } from 'react'
import './vault.css'

/** Add/remove feeling tags. Type a feeling and press Enter (or a comma). */
export function FeelingTags({
  value,
  onChange,
  suggestions = [],
}: {
  value: string[]
  onChange: (v: string[]) => void
  suggestions?: string[]
}) {
  const [draft, setDraft] = useState('')
  const listId = useId()

  const add = (raw: string) => {
    const parts = raw
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean)
    if (parts.length) onChange([...new Set([...value, ...parts])])
    setDraft('')
  }

  return (
    <div className="tag-input">
      {value.map((f) => (
        <span key={f} className="chip">
          {f}
          <button type="button" aria-label={`Remove ${f}`} onClick={() => onChange(value.filter((x) => x !== f))}>
            ×
          </button>
        </span>
      ))}
      <input
        type="text"
        list={listId}
        placeholder="add a feeling…"
        value={draft}
        onChange={(e) => (e.target.value.endsWith(',') ? add(e.target.value) : setDraft(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault()
            add(draft)
          }
        }}
        onBlur={() => draft && add(draft)}
      />
      <datalist id={listId}>
        {suggestions
          .filter((s) => !value.includes(s))
          .map((s) => (
            <option key={s} value={s} />
          ))}
      </datalist>
    </div>
  )
}
