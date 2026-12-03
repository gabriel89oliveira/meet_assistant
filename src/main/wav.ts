import { createWriteStream, promises as fs, type WriteStream } from 'node:fs'

export const SAMPLE_RATE = 16000
const HEADER_BYTES = 44

function header(dataBytes: number): Buffer {
  const h = Buffer.alloc(HEADER_BYTES)
  h.write('RIFF', 0)
  h.writeUInt32LE(36 + dataBytes, 4)
  h.write('WAVE', 8)
  h.write('fmt ', 12)
  h.writeUInt32LE(16, 16) // tamanho do bloco fmt
  h.writeUInt16LE(1, 20) // PCM
  h.writeUInt16LE(1, 22) // mono
  h.writeUInt32LE(SAMPLE_RATE, 24)
  h.writeUInt32LE(SAMPLE_RATE * 2, 28) // bytes por segundo
  h.writeUInt16LE(2, 32) // bytes por amostra
  h.writeUInt16LE(16, 34) // bits por amostra
  h.write('data', 36)
  h.writeUInt32LE(dataBytes, 40)
  return h
}

/**
 * Grava PCM 16 bits mono 16 kHz em disco conforme chega. O cabeçalho é
 * corrigido no final; se o app fechar antes, `repairWav` corrige depois.
 */
export class WavWriter {
  private stream: WriteStream
  private bytes = 0

  constructor(readonly path: string) {
    this.stream = createWriteStream(path)
    this.stream.write(header(0))
  }

  write(pcm: Buffer): void {
    // Garante número par de bytes (amostras de 16 bits inteiras).
    const data = pcm.length % 2 === 0 ? pcm : pcm.subarray(0, pcm.length - 1)
    this.bytes += data.length
    this.stream.write(data)
  }

  get durationMs(): number {
    return (this.bytes / 2 / SAMPLE_RATE) * 1000
  }

  async close(): Promise<void> {
    await new Promise<void>((resolve, reject) => {
      this.stream.end((err?: Error | null) => (err ? reject(err) : resolve()))
    })
    await repairWav(this.path)
  }
}

/** Reescreve o cabeçalho de acordo com o tamanho real do arquivo. */
export async function repairWav(path: string): Promise<void> {
  const { size } = await fs.stat(path)
  const dataBytes = Math.max(0, size - HEADER_BYTES)
  const fh = await fs.open(path, 'r+')
  try {
    await fh.write(header(dataBytes - (dataBytes % 2)), 0, HEADER_BYTES, 0)
  } finally {
    await fh.close()
  }
}

/** Lê as amostras de um WAV gravado por `WavWriter` (PCM 16 bits mono). */
export async function readSamples(path: string): Promise<Int16Array> {
  const buf = await fs.readFile(path)
  const data = buf.subarray(HEADER_BYTES)
  const copy = new Int16Array(Math.floor(data.length / 2))
  for (let i = 0; i < copy.length; i++) copy[i] = data.readInt16LE(i * 2)
  return copy
}

/** Converte Float32 (-1..1) em PCM 16 bits. */
export function floatTo16(samples: Float32Array): Buffer {
  const out = Buffer.alloc(samples.length * 2)
  for (let i = 0; i < samples.length; i++) {
    const s = Math.max(-1, Math.min(1, samples[i]))
    out.writeInt16LE(Math.round(s < 0 ? s * 0x8000 : s * 0x7fff), i * 2)
  }
  return out
}
