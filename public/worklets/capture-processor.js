// Runs on Chrome's audio thread. Collects raw microphone samples together
// with the exact frame number they arrived on, so recorded sound can be
// lined up precisely with clicks the app scheduled.
const CHUNK = 4096

class CaptureProcessor extends AudioWorkletProcessor {
  constructor() {
    super()
    this.active = true
    this.buf = new Float32Array(CHUNK)
    this.fill = 0
    this.startFrame = 0
    this.port.onmessage = (e) => {
      if (e.data === 'stop') {
        this.flush()
        this.active = false
        this.port.postMessage({ done: true })
      }
    }
  }

  flush() {
    if (this.fill > 0) {
      this.port.postMessage({ frame: this.startFrame, data: this.buf.slice(0, this.fill) })
      this.fill = 0
    }
  }

  process(inputs) {
    if (!this.active) return false
    const ch = inputs[0] && inputs[0][0]
    const n = ch ? ch.length : 128
    if (this.fill === 0) this.startFrame = currentFrame
    for (let i = 0; i < n; i++) {
      this.buf[this.fill++] = ch ? ch[i] : 0
      if (this.fill === CHUNK) {
        this.flush()
        this.startFrame = currentFrame + i + 1
      }
    }
    return true
  }
}

registerProcessor('capture-processor', CaptureProcessor)
