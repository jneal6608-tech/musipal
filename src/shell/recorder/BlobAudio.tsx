import { useEffect, useState } from 'react'
import { getBlob } from '../../db/db'

/** An audio player for a Blob already in memory. */
export function BlobAudio({ blob }: { blob: Blob }) {
  const [url, setUrl] = useState<string | null>(null)
  useEffect(() => {
    const u = URL.createObjectURL(blob)
    setUrl(u)
    return () => URL.revokeObjectURL(u)
  }, [blob])
  return url ? <audio controls src={url} /> : null
}

/** An audio player that only loads the audio from the database when needed. */
export function StoredAudio({ audioId }: { audioId: number }) {
  const [blob, setBlob] = useState<Blob | null>(null)
  const [missing, setMissing] = useState(false)
  useEffect(() => {
    let alive = true
    getBlob(audioId).then((b) => {
      if (!alive) return
      if (b) setBlob(b)
      else setMissing(true)
    })
    return () => {
      alive = false
    }
  }, [audioId])
  if (missing) return <span className="bad small-text">Audio missing</span>
  return blob ? <BlobAudio blob={blob} /> : <span className="muted small-text">Loading…</span>
}
