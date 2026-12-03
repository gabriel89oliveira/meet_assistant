// Recebe áudio a 16 kHz (o AudioContext já converte), junta em blocos de 0,5 s,
// converte para PCM 16 bits e envia para a página junto com o nível (RMS).
const CHUNK = 8000

class PcmRecorder extends AudioWorkletProcessor {
  constructor() {
    super()
    this.buf = new Int16Array(CHUNK)
    this.n = 0
    this.sum = 0
  }

  process(inputs) {
    const channel = inputs[0] && inputs[0][0]
    // Sem entrada (ex.: trilha parada), grava silêncio para manter o relógio alinhado.
    const frames = channel ? channel.length : 128
    for (let i = 0; i < frames; i++) {
      const s = channel ? Math.max(-1, Math.min(1, channel[i])) : 0
      this.sum += s * s
      this.buf[this.n++] = s < 0 ? s * 0x8000 : s * 0x7fff
      if (this.n === CHUNK) {
        const pcm = this.buf.buffer
        this.port.postMessage({ pcm, rms: Math.sqrt(this.sum / CHUNK) }, [pcm])
        this.buf = new Int16Array(CHUNK)
        this.n = 0
        this.sum = 0
      }
    }
    return true
  }
}

registerProcessor('pcm-recorder', PcmRecorder)
