// Compressor and noise gate, running on Chrome's audio thread. They react to
// the sound as it passes and never look ahead, so they add no delay at all.
const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' })

const STEP = 8

class DynamicsProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param('threshold', 0, -100, 0), param('ratio', 1, 1, 100), param('attack', 0.01, 0.0001, 1), param('release', 0.15, 0.005, 2), param('makeup', 0, 0, 40)]
  }
  constructor(options) {
    super()
    this.gate = options.processorOptions.gate
    this.gr = 0
    this.gain = 1
    this.hold = 0
    this.closed = false
    this.port.onmessage = () => (this.closed = true)
  }
  process(inputs, outputs, p) {
    if (this.closed) return false
    const input = inputs[0]
    const out = outputs[0]
    if (!input.length) return true
    const n = input[0].length
    const thr = p.threshold[0]
    // The volume is worked out once every 8 samples (a fifth of a millisecond) and
    // slides smoothly in between, which sounds the same and is far less work.
    const rise = 1 - Math.exp(-STEP / (p.attack[0] * sampleRate))
    const fall = 1 - Math.exp(-STEP / (p.release[0] * sampleRate))
    const limit = 10 ** (thr / 20)
    const slope = 1 - 1 / p.ratio[0]
    for (let s = 0; s < n; s += STEP) {
      const end = Math.min(n, s + STEP)
      let x = 0
      for (let c = 0; c < input.length; c++) {
        const d = input[c]
        for (let i = s; i < end; i++) {
          const v = d[i] < 0 ? -d[i] : d[i]
          if (v > x) x = v
        }
      }
      let to
      if (this.gate) {
        if (thr <= -80) to = 1
        else {
          // Stay open for 60 ms after the last loud moment, so words don't stutter.
          if (x >= limit) this.hold = 0.06 * sampleRate
          else this.hold -= STEP
          to = this.gain + (this.hold > 0 ? (1 - this.gain) * rise : -this.gain * fall)
        }
      } else {
        const want = x > limit ? (20 * Math.log10(x) - thr) * slope : 0
        this.gr += (want - this.gr) * (want > this.gr ? rise : fall)
        to = this.gr > 0.0005 || p.makeup[0] ? 10 ** ((p.makeup[0] - this.gr) / 20) : 1
      }
      const from = this.gain
      const inc = (to - from) / (end - s)
      for (let c = 0; c < out.length; c++) {
        const src = input[c] || input[0]
        const dst = out[c]
        for (let i = s; i < end; i++) dst[i] = src[i] * (from + inc * (i - s + 1))
      }
      this.gain = to
    }
    return true
  }
}

registerProcessor('dynamics-processor', DynamicsProcessor)
