import { createWriteStream, promises as fs } from 'node:fs'
import { dirname } from 'node:path'
import { Readable, Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'
import type { ReadableStream as WebReadableStream } from 'node:stream/web'
import type { ModelId } from '@shared/types'

const HF = 'https://huggingface.co'

export interface ModelFile {
  file: string
  url: string
  /** Tamanho aproximado em MB, só para exibição. */
  sizeMb: number
}

/** Modelos do whisper.cpp em versão quantizada (menores, quase sem perda de qualidade). */
export const MODELS: Record<ModelId, ModelFile> = {
  'large-v3-turbo': {
    file: 'ggml-large-v3-turbo-q5_0.bin',
    url: `${HF}/ggerganov/whisper.cpp/resolve/main/ggml-large-v3-turbo-q5_0.bin`,
    sizeMb: 574
  },
  small: {
    file: 'ggml-small-q5_1.bin',
    url: `${HF}/ggerganov/whisper.cpp/resolve/main/ggml-small-q5_1.bin`,
    sizeMb: 190
  }
}

/** Detector de voz (Silero) usado pelo whisper.cpp para pular silêncios. */
export const VAD_MODEL: ModelFile = {
  file: 'ggml-silero-v5.1.2.bin',
  url: `${HF}/ggml-org/whisper-vad/resolve/main/ggml-silero-v5.1.2.bin`,
  sizeMb: 1
}

export type FetchLike = (url: string) => Promise<Response>

export async function fileExists(path: string): Promise<boolean> {
  try {
    return (await fs.stat(path)).size > 0
  } catch {
    return false
  }
}

/**
 * Baixa `url` para `dest` se ainda não existir. Grava em `.part` e só renomeia
 * no fim, para um download interrompido nunca virar um modelo corrompido.
 */
export async function ensureFile(
  dest: string,
  url: string,
  fetchImpl: FetchLike,
  onProgress?: (received: number, total: number) => void
): Promise<void> {
  if (await fileExists(dest)) return
  await fs.mkdir(dirname(dest), { recursive: true })
  const res = await fetchImpl(url)
  if (!res.ok || !res.body) {
    throw new Error(`Não foi possível baixar o modelo (HTTP ${res.status}). Verifique a internet.`)
  }
  const total = Number(res.headers.get('content-length') ?? 0)
  const part = `${dest}.part`
  let received = 0
  let lastReport = 0
  const counter = new Transform({
    transform(chunk: Buffer, _enc, cb) {
      received += chunk.length
      const now = Date.now()
      if (onProgress && now - lastReport > 250) {
        lastReport = now
        onProgress(received, total)
      }
      cb(null, chunk)
    }
  })
  try {
    await pipeline(Readable.fromWeb(res.body as unknown as WebReadableStream), counter, createWriteStream(part))
    if (total > 0 && received !== total) {
      throw new Error('O download do modelo foi interrompido. Tente de novo.')
    }
    await fs.rename(part, dest)
    onProgress?.(received, total || received)
  } catch (e) {
    await fs.rm(part, { force: true })
    throw e
  }
}
