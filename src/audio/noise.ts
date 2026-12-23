const cache = new Map<number, AudioBuffer>()

/** Four seconds of pink noise: equal energy on every "floor", so boosts are easy to hear. */
export function noiseBuffer(rate: number): AudioBuffer {
  let b = cache.get(rate)
  if (!b) {
    b = new AudioBuffer({ length: rate * 4, numberOfChannels: 1, sampleRate: rate })
    const d = b.getChannelData(0)
    let [b0, b1, b2, b3, b4, b5] = [0, 0, 0, 0, 0, 0]
    for (let i = 0; i < d.length; i++) {
      const w = Math.random() * 2 - 1
      b0 = 0.99886 * b0 + w * 0.0555179
      b1 = 0.99332 * b1 + w * 0.0750759
      b2 = 0.969 * b2 + w * 0.153852
      b3 = 0.8665 * b3 + w * 0.3104856
      b4 = 0.55 * b4 + w * 0.5329522
      b5 = -0.7616 * b5 - w * 0.016898
      d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + w * 0.5362) * 0.08
    }
    cache.set(rate, b)
  }
  return b
}
