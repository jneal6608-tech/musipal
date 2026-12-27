import type { ReactNode } from 'react'
import { useSave } from '../../ui/useSave'
import { LevelMeter } from '../mic/LevelMeter'
import { MicGate } from '../mic/MicGate'
import { BlobAudio } from './BlobAudio'
import { formatDuration, useRecorder, type Recording } from './useRecorder'
import './recorder.css'

/**
 * Record → listen back → keep or discard. What "keep" does is up to the
 * caller (save as a take, save to the Keeper vault, …).
 */
export function RecordControl({
  onKeep,
  keepLabel = 'Save',
  extra,
}: {
  onKeep: (r: Recording) => Promise<void> | void
  keepLabel?: string
  /** Extra controls shown next to the record button (e.g. room/drill tags). */
  extra?: ReactNode
}) {
  return (
    <MicGate>
      <Inner onKeep={onKeep} keepLabel={keepLabel} extra={extra} />
    </MicGate>
  )
}

function Inner({ onKeep, keepLabel, extra }: { onKeep: (r: Recording) => Promise<void> | void; keepLabel: string; extra?: ReactNode }) {
  const r = useRecorder()
  const { save, saving, problem } = useSave()

  if (r.recording) {
    return (
      <div className="stack">
        <div className="row">
          <BlobAudio blob={r.recording.blob} />
          <span className="muted small-text">{formatDuration(r.recording.durationMs)}</span>
        </div>
        <div className="row">
          <button
            type="button"
            className="primary"
            disabled={saving}
            onClick={() =>
              save(async () => {
                await onKeep(r.recording!)
                r.discard()
              })
            }
          >
            {keepLabel}
          </button>
          <button type="button" onClick={r.discard}>
            Discard
          </button>
        </div>
        {problem}
      </div>
    )
  }

  return (
    <div className="stack">
      {extra && !r.isRecording && <div className="row">{extra}</div>}
      <div className="row">
        {r.isRecording ? (
          <button type="button" className="rec-btn on" onClick={r.stop}>
            ■ Stop
          </button>
        ) : (
          <button type="button" className="rec-btn" onClick={r.start}>
            ● Record
          </button>
        )}
        {r.isRecording && <span className="rec-time">{formatDuration(r.elapsedMs)}</span>}
      </div>
      {r.isRecording && <LevelMeter stream={r.stream} />}
      {r.error && <p className="bad">Couldn't record: {r.error}</p>}
    </div>
  )
}
