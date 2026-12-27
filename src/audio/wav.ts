/** Lower the sample rate, averaging the samples that fold into one (a simple anti-alias filter). */
export function resample(samples: Float32Array, fromRate: number, toRate: number): Float32Array {
  const ratio = fromRate / Math.min(toRate, fromRate)
  if (ratio === 1) return samples
  const out = new Float32Array(Math.floor(samples.length / ratio))
  for (let i = 0; i < out.length; i++) {
    const a = Math.floor(i * ratio)
    const b = Math.max(a + 1, Math.floor((i + 1) * ratio))
    let sum = 0
    for (let k = a; k < b; k++) sum += samples[k]
    out[i] = sum / (b - a)
  }
  return out
}

/** Turn raw samples into a small WAV file (mono, 16-bit, resampled down to save space). */
export function encodeWav(samples: Float32Array, fromRate: number, toRate = 16000): Blob {
  const rate = Math.min(toRate, fromRate)
  const x = resample(samples, fromRate, rate)
  const out = new Int16Array(x.length)
  for (let i = 0; i < x.length; i++) out[i] = Math.max(-1, Math.min(1, x[i])) * 32767
  return new Blob([wavHeader(out.length * 2, 1, rate), out], { type: 'audio/wav' })
}

/** Stereo/mono full-quality WAV from an AudioBuffer (used for exports). */
export function audioBufferToWav(buf: AudioBuffer): Blob {
  const ch = Math.min(2, buf.numberOfChannels)
  const n = buf.length
  const data = Array.from({ length: ch }, (_, i) => buf.getChannelData(i))
  const out = new Int16Array(n * ch)
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) out[i * ch + c] = Math.max(-1, Math.min(1, data[c][i])) * 32767
  return new Blob([wavHeader(out.byteLength, ch, buf.sampleRate), out], { type: 'audio/wav' })
}

/** Samples as 24-bit numbers, the standard for music recording. */
export function toInt24(samples: Float32Array, gain = 1): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(samples.length * 3)
  for (let i = 0, o = 0; i < samples.length; i++) {
    const v = Math.round(Math.max(-1, Math.min(1, samples[i] * gain)) * 8388607)
    out[o++] = v
    out[o++] = v >> 8
    out[o++] = v >> 16
  }
  return out
}
/** Wrap 24-bit samples (one blob or many pieces) as a WAV file. */
export function wav24(data: BlobPart[], channels: number, rate: number): Blob {
  const size = new Blob(data).size
  return new Blob([wavHeader(size, channels, rate, 24), ...data], { type: 'audio/wav' })
}
/** A WAV that also keeps sound louder than full volume, for audio that is turned down later. */
export const wavFloat = (samples: Float32Array<ArrayBuffer>, channels: number, rate: number): Blob => new Blob([wavHeader(samples.byteLength, channels, rate, 32), samples], { type: 'audio/wav' })
/** Left and right samples side by side, the way a WAV stores them. */
export function interleave(buf: AudioBuffer): Float32Array<ArrayBuffer> {
  const n = buf.numberOfChannels
  const out = new Float32Array(buf.length * n)
  for (let c = 0; c < n; c++) buf.getChannelData(c).forEach((v, i) => (out[i * n + c] = v))
  return out
}

function wavHeader(dataBytes: number, channels: number, rate: number, bits = 16): ArrayBuffer {
  const b = new ArrayBuffer(44)
  const v = new DataView(b)
  const str = (o: number, s: string) => [...s].forEach((ch, i) => v.setUint8(o + i, ch.charCodeAt(0)))
  str(0, 'RIFF')
  v.setUint32(4, 36 + dataBytes, true)
  str(8, 'WAVEfmt ')
  v.setUint32(16, 16, true)
  v.setUint16(20, bits === 32 ? 3 : 1, true)
  v.setUint16(22, channels, true)
  v.setUint32(24, rate, true)
  v.setUint32(28, (rate * channels * bits) / 8, true)
  v.setUint16(32, (channels * bits) / 8, true)
  v.setUint16(34, bits, true)
  str(36, 'data')
  v.setUint32(40, dataBytes, true)
  return b
}
