import { interleave, toInt24, wav24, wavFloat } from '../../../audio/wav'
import { db } from '../../../db/db'
import { safeName } from '../../../files/pack'
import { zip } from '../../../files/zip'
import { freezeKey, renderProject } from './engine'
import { audible, clipOf, type Project, type Track } from './project'

/**
 * Turn a track into finished audio, so the Chromebook doesn't have to work it out live.
 * It is taken before the volume slider, where it can be louder than a normal WAV can hold.
 */
export async function freezeTrack(p: Project, id: string): Promise<{ audioId: number; key: string }> {
  const buf = await renderProject(p, 'song', { freeze: id })
  const audioId = (await db.blobs.add({ blob: wavFloat(interleave(buf), buf.numberOfChannels, buf.sampleRate) })) as number
  return { audioId, key: freezeKey(p, id) }
}

const used = (p: Project, t: Track) => (t.kind === 'vocal' ? p.regions.some((r) => r.track === t.id && !r.mute) : p.song.some((b) => !b.muted.includes(t.id) && p.patterns.some((x) => x.id === b.pattern && (clipOf(x, t.id).hits.length || clipOf(x, t.id).notes.length))))
/** Tracks that can be heard and have something in them. */
export const stemTracks = (p: Project): Track[] => p.tracks.filter((t) => audible(p, t) && used(p, t))

/**
 * Every track as its own WAV, all the same length and starting together. The limiter is
 * skipped, and if any file would clip, they are all turned down by the same amount.
 */
export async function exportStems(p: Project, onProgress?: (share: number) => void): Promise<{ zip: Blob; turnedDown: number; names: string[] }> {
  const tracks = stemTracks(p)
  const parts = new Map<string, AudioBuffer>()
  const names = new Set<string>()
  const done: { name: string; data: Blob; rate: number }[] = []
  let peak = 0
  for (const [i, t] of tracks.entries()) {
    const buf = await renderProject(p, 'song', { only: [t.id], parts, onProgress: (s) => onProgress?.(((i + s) / tracks.length) * 0.9) })
    for (const k of parts.keys()) if (k.endsWith(`/${t.id}`)) parts.delete(k)
    const all = interleave(buf)
    for (const v of all) peak = Math.max(peak, Math.abs(v))
    const plain = safeName(t.name, 'Track')
    let name = plain
    for (let n = 2; names.has(name.toLowerCase()); n++) name = `${plain} ${n}`
    names.add(name.toLowerCase())
    // Kept as a blob so Chrome can move it out of memory while the others are made.
    done.push({ name: `${safeName(p.name, 'Beat')} - ${name} - ${p.bpm} BPM.wav`, data: new Blob([all]), rate: buf.sampleRate })
  }
  const gain = peak > 1 ? 0.99 / peak : 1
  const files = []
  for (const [i, d] of done.entries()) {
    files.push({ name: d.name, data: wav24([toInt24(new Float32Array(await d.data.arrayBuffer()), gain)], 2, d.rate) })
    onProgress?.(0.9 + (0.1 * (i + 1)) / done.length)
  }
  return { zip: new Blob([await zip(files)], { type: 'application/zip' }), turnedDown: gain < 1 ? -20 * Math.log10(gain) : 0, names: files.map((f) => f.name) }
}
