// Compressor and noise gate, running on Chrome's audio thread. They react to
// the sound as it passes and never look ahead, so they add no delay at all.
const param = (name, defaultValue, minValue, maxValue) => ({ name, defaultValue, minValue, maxValue, automationRate: 'k-rate' })

class DynamicsProcessor extends AudioWorkletProcessor {
  static get parameterDescriptors() {
    return [param('threshold', 0, -100, 0), param('ratio', 1, 1, 100), param('attack', 0.01, 0.0001, 1), param('release', 0.15, 0.005, 2), param('makeup', 0, 0, 40)]
  }
  constructor(options) {
    super()
    this.gate = options.processorOptions.gate
    this.gr = 0
    this.open = this.gate ? 0 : 1
    this.hold = 0
  }
  process(inputs, outputs, p) {
    const input = inputs[0]
    const out = outputs[0]
    if (!input.length) return true
    const n = input[0].length
    const thr = p.threshold[0]
    const rise = 1 - Math.exp(-1 / (p.attack[0] * sampleRate))
    const fall = 1 - Math.exp(-1 / (p.release[0] * sampleRate))
    if (this.gate) {
      const limit = thr <= -80 ? 0 : 10 ** (thr / 20)
      for (let i = 0; i < n; i++) {
        let x = 0
        for (let c = 0; c < input.length; c++) x = Math.max(x, Math.abs(input[c][i]))
        // Stay open for 60 ms after the last loud moment, so words don't stutter.
        if (x >= limit) this.hold = 0.06 * sampleRate
        else if (this.hold > 0) this.hold--
        this.open += this.hold > 0 || limit === 0 ? (1 - this.open) * rise : -this.open * fall
        if (limit === 0) this.open = 1
        for (let c = 0; c < out.length; c++) out[c][i] = (input[c] || input[0])[i] * this.open
      }
      return true
    }
    const slope = 1 - 1 / p.ratio[0]
    const makeup = p.makeup[0]
    const floor = 10 ** (thr / 20)
    for (let i = 0; i < n; i++) {
      let x = 0
      for (let c = 0; c < input.length; c++) x = Math.max(x, Math.abs(input[c][i]))
      const want = x > floor ? (20 * Math.log10(x) - thr) * slope : 0
      this.gr += (want - this.gr) * (want > this.gr ? rise : fall)
      const g = this.gr > 0.0005 || makeup ? 10 ** ((makeup - this.gr) / 20) : 1
      for (let c = 0; c < out.length; c++) out[c][i] = (input[c] || input[0])[i] * g
    }
    return true
  }
}

registerProcessor('dynamics-processor', DynamicsProcessor)
