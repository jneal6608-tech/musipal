import { useState } from 'react'
import { GLOSSARY } from './glossary'

export function GlossaryPage() {
  const [q, setQ] = useState('')
  const list = [...GLOSSARY]
    .sort((a, b) => a.term.localeCompare(b.term))
    .filter((g) => (g.term + ' ' + g.plain).toLowerCase().includes(q.trim().toLowerCase()))

  return (
    <div>
      <div className="page-head">
        <h1>📖 Glossary</h1>
        <p>Every technical word in MusicPal, in plain English. You can also tap any underlined word anywhere in the app.</p>
      </div>
      <input type="search" placeholder="Find a word…" value={q} onChange={(e) => setQ(e.target.value)} style={{ width: '100%', maxWidth: '24rem', marginBottom: '1rem' }} />
      <div className="stack">
        {list.map((g) => (
          <div key={g.id} className="card" style={{ margin: 0 }}>
            <h3>{g.term}</h3>
            <p>{g.plain}</p>
            <p className="muted small-text" style={{ margin: 0 }}>
              <strong>Example:</strong> {g.example}
            </p>
          </div>
        ))}
      </div>
    </div>
  )
}
